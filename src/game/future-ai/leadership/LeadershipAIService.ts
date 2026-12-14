import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { aiProviderManager } from '../manager/AIProviderManager';
import { ProviderRequestError } from '../providers/AIProviderAdapter';
import { CharacterConfigRepository } from '../storage/characterConfigRepository';
import { CharacterMemoryRepository } from '../storage/characterMemoryRepository';
import { ConversationRepository } from '../storage/conversationRepository';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { AIChatMessageInput } from '../types/AIProviderTypes';
import {
  CharacterAIConfig,
  CharacterMemoryCategory,
  CharacterMemoryEntry,
  CharacterReadiness,
  LEADERSHIP_PROFILES,
  LeadershipCharacterId,
  LeadershipReplyResult,
} from '../types/LeadershipAITypes';
import { buildLeadershipSystemPrompt, buildLeadershipTurnPrompt } from './LeadershipPrompts';

const MAX_RECENT_TURNS = 10;

function makeMessageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function classifyMemoryCategory(
  characterId: LeadershipCharacterId,
  userText: string
): CharacterMemoryCategory | null {
  const lower = userText.toLowerCase();
  if (
    /\b(order|command|instruct|direct|assign|patrol|build|expand|prepare|protect|guard|plan|priority|remember|note)\b/.test(
      lower
    )
  ) {
    return 'owner_order';
  }
  if (characterId === 'mayor' && /\b(village|market|food|crop|house|tax|trade|villager)\b/.test(lower)) {
    return 'village_plan';
  }
  if (
    characterId === 'commander' &&
    /\b(defense|gate|wall|watch|danger|forest|dungeon|storm|night|security)\b/.test(lower)
  ) {
    return 'defense_report';
  }
  return null;
}

/**
 * Coordinates independent AI conversations, local configurations, private persistent memories,
 * and strictly bounded optional Mayor<->Commander briefings (OFF by default).
 * Never shares AETHER's conversation history and never fabricates AI responses.
 */
export class LeadershipAIService {
  private configRepo = new CharacterConfigRepository();
  private memoryRepo = new CharacterMemoryRepository();
  private conversationRepo = new ConversationRepository();

  async getConfig(characterId: LeadershipCharacterId): Promise<CharacterAIConfig> {
    return this.configRepo.getConfig(characterId);
  }

  async getAllConfigs(): Promise<Record<LeadershipCharacterId, CharacterAIConfig>> {
    return this.configRepo.getAllConfigs();
  }

  async saveConfig(config: CharacterAIConfig): Promise<CharacterAIConfig> {
    return this.configRepo.saveConfig(config);
  }

  async getHistory(characterId: LeadershipCharacterId): Promise<AIConversationMessage[]> {
    const rec = await this.conversationRepo.getConversation(characterId);
    return rec.messages;
  }

  async clearHistory(characterId: LeadershipCharacterId): Promise<void> {
    await this.conversationRepo.clearConversation(characterId);
  }

  async getMemories(characterId: LeadershipCharacterId): Promise<CharacterMemoryEntry[]> {
    const rec = await this.memoryRepo.getMemory(characterId);
    return rec.entries;
  }

  async clearMemories(characterId: LeadershipCharacterId): Promise<void> {
    await this.memoryRepo.clearMemory(characterId);
  }

  /**
   * Persists a confirmed and executed World Owner directive into the character's private memory
   * and appends a factual execution confirmation entry to that character's chat history.
   */
  async recordConfirmedOrderExecution(params: {
    characterId: LeadershipCharacterId;
    title: string;
    summary: string;
    day: number;
    time: string;
  }): Promise<void> {
    const confirmMsg: AIConversationMessage = {
      id: makeMessageId('ord'),
      role: 'assistant',
      content: `Order confirmed and executed: ${params.summary}`,
      timestamp: Date.now(),
      notice: `World Owner Directive · ${params.title}`,
    };
    await Promise.all([
      this.conversationRepo.appendMessages(params.characterId, [confirmMsg]),
      this.memoryRepo.appendMemory(params.characterId, {
        category: 'owner_order',
        summary: `Executed order (${params.title}): ${params.summary}`,
        day: params.day,
        time: params.time,
      }),
    ]);
  }

  async getReadiness(characterId: LeadershipCharacterId): Promise<CharacterReadiness> {
    await aiProviderManager.initialize();
    const cfg = await this.configRepo.getConfig(characterId);
    return aiProviderManager.isCharacterReady(cfg);
  }

  async testConnection(
    characterId: LeadershipCharacterId,
    overrideConfig?: CharacterAIConfig,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; message: string; updatedConfig: CharacterAIConfig }> {
    const cfg = overrideConfig ?? (await this.configRepo.getConfig(characterId));
    const result = await aiProviderManager.testCharacterConnection(cfg, signal);
    const updatedConfig = await this.configRepo.saveConfig({
      ...cfg,
      connectionStatus: result.ok ? 'connected' : 'error',
      lastError: result.ok ? null : result.message,
    });
    return { ...result, updatedConfig };
  }

  async sendMessage(params: {
    characterId: LeadershipCharacterId;
    userText: string;
    hud: EngineHudSnapshot;
    signal?: AbortSignal;
    onStatusUpdate?: (status: string) => void;
  }): Promise<LeadershipReplyResult> {
    const cleaned = params.userText.trim();
    if (!cleaned) {
      throw new ProviderRequestError('Enter a message first.', 'configuration');
    }

    await aiProviderManager.initialize();
    const config = await this.configRepo.getConfig(params.characterId);
    const readiness = aiProviderManager.isCharacterReady(config);
    if (!readiness.ready) {
      throw new ProviderRequestError(
        readiness.reason || `${LEADERSHIP_PROFILES[params.characterId].name} AI is not configured.`,
        'configuration'
      );
    }

    const [historyRec, memoryRec] = await Promise.all([
      this.conversationRepo.getConversation(params.characterId),
      this.memoryRepo.getMemory(params.characterId),
    ]);

    const recentMessages: AIChatMessageInput[] = historyRec.messages
      .slice(-MAX_RECENT_TURNS)
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: m.content }));

    const systemPrompt = buildLeadershipSystemPrompt(params.characterId, memoryRec.entries);
    const groundedUserPrompt = buildLeadershipTurnPrompt(cleaned, params.hud);

    const payload: AIChatMessageInput[] = [
      { role: 'system', content: systemPrompt },
      ...recentMessages,
      { role: 'user', content: groundedUserPrompt },
    ];

    const completion = await aiProviderManager.sendCharacterChatRequest({
      characterConfig: config,
      messages: payload,
      signal: params.signal,
      onStatusUpdate: params.onStatusUpdate,
    });

    await this.configRepo.saveConfig({
      ...config,
      connectionStatus: 'connected',
      lastError: null,
    });

    const userMsg: AIConversationMessage = {
      id: makeMessageId('usr'),
      role: 'user',
      content: cleaned,
      timestamp: Date.now(),
    };
    const assistantMsg: AIConversationMessage = {
      id: makeMessageId(params.characterId),
      role: 'assistant',
      content: completion.content,
      timestamp: Date.now(),
      modelUsed: completion.modelUsed,
      providerName: completion.providerName,
      notice: completion.switchedFromModel
        ? `Fallback used: switched from ${completion.switchedFromModel} to ${completion.modelUsed}`
        : undefined,
    };

    await this.conversationRepo.appendMessages(params.characterId, [userMsg, assistantMsg]);

    // Persist private character memory when the World Owner discusses plans, orders, or reports
    const memCategory = classifyMemoryCategory(params.characterId, cleaned);
    if (memCategory) {
      const summary = `World Owner: "${cleaned.slice(0, 82)}" -> Noted: ${completion.content.slice(0, 82)}`;
      await this.memoryRepo.appendMemory(params.characterId, {
        category: memCategory,
        summary,
        day: params.hud.clock?.dayCount ?? 1,
        time: params.hud.clock?.formattedTime ?? '09:30',
      });
    }

    return {
      assistantMessage: assistantMsg,
      notices: completion.notices,
      modelUsed: completion.modelUsed,
      switchedFromModel: completion.switchedFromModel,
    };
  }

  /**
   * Strictly bounded single-exchange Mayor <-> Commander leadership briefing.
   * Guarded by:
   * - Mayor's autoTalkEnabled toggle (OFF by default)
   * - Daily per-in-game-day limit (dailyAutoTalkLimit)
   * - Hard 2-message cap (1 brief from Mayor + 1 response from Commander = zero loop risk)
   */
  async runBoundedLeadershipBriefing(params: {
    topic: string;
    hud: EngineHudSnapshot;
    signal?: AbortSignal;
  }): Promise<{ ok: boolean; reason?: string; mayorNote?: string; commanderReply?: string }> {
    const mayorCfg = await this.configRepo.getConfig('mayor');
    const commanderCfg = await this.configRepo.getConfig('commander');
    const currentDay = params.hud.clock?.dayCount ?? 1;

    if (!mayorCfg.autoTalkEnabled) {
      return {
        ok: false,
        reason: 'Autonomous Mayor-Commander briefings are OFF in Settings -> AI Citizens.',
      };
    }

    const usedToday = mayorCfg.autoTalkDayKey === currentDay ? mayorCfg.autoTalkUsedToday : 0;
    if (usedToday >= mayorCfg.dailyAutoTalkLimit) {
      return {
        ok: false,
        reason: `Daily briefing limit reached (${usedToday}/${mayorCfg.dailyAutoTalkLimit}) for Day ${currentDay}.`,
      };
    }

    await aiProviderManager.initialize();
    const mayorReady = aiProviderManager.isCharacterReady(mayorCfg);
    const cmdReady = aiProviderManager.isCharacterReady(commanderCfg);
    if (!mayorReady.ready || !cmdReady.ready) {
      return {
        ok: false,
        reason: 'Both Mayor Aldric and Commander Lyra must have active AI configurations.',
      };
    }

    const [mayorMem, cmdMem] = await Promise.all([
      this.memoryRepo.getMemory('mayor'),
      this.memoryRepo.getMemory('commander'),
    ]);

    const mayorCompletion = await aiProviderManager.sendCharacterChatRequest({
      characterConfig: mayorCfg,
      messages: [
        { role: 'system', content: buildLeadershipSystemPrompt('mayor', mayorMem.entries) },
        {
          role: 'user',
          content: buildLeadershipTurnPrompt(
            `Send a brief 1-2 sentence civic coordination note to Commander Lyra about: ${params.topic}`,
            params.hud
          ),
        },
      ],
      signal: params.signal,
    });

    const cmdCompletion = await aiProviderManager.sendCharacterChatRequest({
      characterConfig: commanderCfg,
      messages: [
        { role: 'system', content: buildLeadershipSystemPrompt('commander', cmdMem.entries) },
        {
          role: 'user',
          content: buildLeadershipTurnPrompt(
            `Mayor Aldric briefed you: "${mayorCompletion.content}". Reply concisely in 1-2 sentences (no follow-up loop).`,
            params.hud
          ),
        },
      ],
      signal: params.signal,
    });

    await this.configRepo.saveConfig({
      ...mayorCfg,
      autoTalkDayKey: currentDay,
      autoTalkUsedToday: usedToday + 1,
    });

    const day = currentDay;
    const time = params.hud.clock?.formattedTime ?? '09:30';
    await Promise.all([
      this.memoryRepo.appendMemory('mayor', {
        category: 'leadership_briefing',
        summary: `Briefed Commander Lyra (${params.topic}): she replied "${cmdCompletion.content.slice(0, 90)}"`,
        day,
        time,
      }),
      this.memoryRepo.appendMemory('commander', {
        category: 'leadership_briefing',
        summary: `Mayor Aldric noted: "${mayorCompletion.content.slice(0, 90)}"`,
        day,
        time,
      }),
    ]);

    return {
      ok: true,
      mayorNote: mayorCompletion.content,
      commanderReply: cmdCompletion.content,
    };
  }

  /**
   * Explicit, on-demand World Owner Joint Leadership Council (Phase 8/9 real AI cooperation).
   * Triggered ONLY when the World Owner presses the council button — zero continuous polling.
   * Uses Mayor Aldric's own configured AI provider/model/key, then passes Mayor's real response
   * to Commander Lyra's own configured AI provider/model/key while keeping private memories separate.
   * Never returns fake AI replies if either leader's AI provider is not configured.
   */
  async runJointLeadershipCouncil(params: {
    topic: string;
    hud: EngineHudSnapshot;
    signal?: AbortSignal;
  }): Promise<{
    ok: boolean;
    reason?: string;
    mayorNote?: string;
    mayorProvider?: string;
    commanderReply?: string;
    commanderProvider?: string;
  }> {
    await aiProviderManager.initialize();
    const mayorCfg = await this.configRepo.getConfig('mayor');
    const commanderCfg = await this.configRepo.getConfig('commander');

    const mayorReady = aiProviderManager.isCharacterReady(mayorCfg);
    const cmdReady = aiProviderManager.isCharacterReady(commanderCfg);
    if (!mayorReady.ready || !cmdReady.ready) {
      const missing: string[] = [];
      if (!mayorReady.ready) missing.push(`Mayor Aldric (${mayorReady.reason || 'not configured'})`);
      if (!cmdReady.ready) missing.push(`Commander Lyra (${cmdReady.reason || 'not configured'})`);
      return {
        ok: false,
        reason: `Configure real AI providers for both leaders first in AETHER -> Settings -> AI Citizens: ${missing.join(' & ')}.`,
      };
    }

    const [mayorMem, cmdMem] = await Promise.all([
      this.memoryRepo.getMemory('mayor'),
      this.memoryRepo.getMemory('commander'),
    ]);

    const mayorCompletion = await aiProviderManager.sendCharacterChatRequest({
      characterConfig: mayorCfg,
      messages: [
        { role: 'system', content: buildLeadershipSystemPrompt('mayor', mayorMem.entries) },
        {
          role: 'user',
          content: buildLeadershipTurnPrompt(
            `The World Owner convened a Joint Leadership Council on "${params.topic}". In 2 concise sentences grounded strictly in live economy, research, and spaceship data, propose the next priority for Oakridge and note what security support you need from Commander Lyra.`,
            params.hud
          ),
        },
      ],
      signal: params.signal,
    });

    const cmdCompletion = await aiProviderManager.sendCharacterChatRequest({
      characterConfig: commanderCfg,
      messages: [
        { role: 'system', content: buildLeadershipSystemPrompt('commander', cmdMem.entries) },
        {
          role: 'user',
          content: buildLeadershipTurnPrompt(
            `Joint Leadership Council convened by the World Owner on "${params.topic}". Mayor Aldric stated: "${mayorCompletion.content}". Respond in 2 concise sentences with your tactical security assessment (Research Centre & Launch Site readiness) and await the World Owner's decision.`,
            params.hud
          ),
        },
      ],
      signal: params.signal,
    });

    const day = params.hud.clock?.dayCount ?? 1;
    const time = params.hud.clock?.formattedTime ?? '09:30';
    await Promise.all([
      this.memoryRepo.appendMemory('mayor', {
        category: 'leadership_briefing',
        summary: `Joint Council (${params.topic}): Coordinated with Commander Lyra; she advised "${cmdCompletion.content.slice(0, 88)}"`,
        day,
        time,
      }),
      this.memoryRepo.appendMemory('commander', {
        category: 'leadership_briefing',
        summary: `Joint Council (${params.topic}): Reviewed Mayor Aldric's plan "${mayorCompletion.content.slice(0, 88)}"`,
        day,
        time,
      }),
    ]);

    return {
      ok: true,
      mayorNote: mayorCompletion.content,
      mayorProvider: `${mayorCompletion.providerName} (${mayorCompletion.modelUsed})`,
      commanderReply: cmdCompletion.content,
      commanderProvider: `${cmdCompletion.providerName} (${cmdCompletion.modelUsed})`,
    };
  }
}

export const leadershipAIService = new LeadershipAIService();
