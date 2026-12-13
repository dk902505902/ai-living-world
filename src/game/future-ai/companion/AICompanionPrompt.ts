import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { buildCompactGameContextText } from '../context/GameContextBuilder';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { AIChatMessageInput, AIPreferencesRecord } from '../types/AIProviderTypes';

const DEFAULT_COMPANION_NAME = 'AETHER';
const DEFAULT_PERSONALITY =
  'You are AETHER, a calm, observant, friendly fantasy guide accompanying an adventurer.';

/**
 * Builds the system prompt and bounded recent message window sent to the configured AI provider.
 * Attaches the live world state directly to the newest request so AETHER always trusts the
 * player's current room/region over stale locations mentioned in older chat messages, and
 * enforces 1-3 plain sentences with zero roleplay actions.
 */
export function buildCompanionChatMessages(params: {
  preferences: AIPreferencesRecord;
  hud: EngineHudSnapshot;
  history: AIConversationMessage[];
  userText: string;
}): AIChatMessageInput[] {
  const name = params.preferences.companionName?.trim() || DEFAULT_COMPANION_NAME;
  const personality =
    params.preferences.companionPersonality?.trim() || DEFAULT_PERSONALITY;
  const maxContext = Math.max(2, Math.min(20, params.preferences.maxContextMessages || 10));
  const liveContextBlock = buildCompactGameContextText(params.hud);

  const systemPrompt = [
    `Identity: ${name}. ${personality}`,
    'Strict Rules:',
    '- Reply in 1 to 3 plain sentences only.',
    '- Do NOT use roleplay actions, stage directions, asterisks, or narration (no *nods*, *looks around*, etc.).',
    '- ALWAYS trust the LIVE WORLD STATE attached to the newest player message over any room, location, or progress mentioned in earlier chat history, because the player moves as they explore.',
    '- Base every fact strictly on LIVE WORLD STATE. Never invent rooms, weather, time of day, enemies, items, or lore not present in LIVE WORLD STATE.',
    '- Plain text only (no markdown headings, bullet lists, or code blocks).',
  ].join('\n');

  const recentHistory = params.history
    .filter((m) => !m.isError && (m.role === 'user' || m.role === 'assistant'))
    .slice(-maxContext)
    .map<AIChatMessageInput>((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

  const groundedNewestUserMessage = [
    `[${liveContextBlock}]`,
    '',
    `Player says: ${params.userText.trim()}`,
  ].join('\n');

  return [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: groundedNewestUserMessage },
  ];
}
