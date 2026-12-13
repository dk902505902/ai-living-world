import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { aiProviderManager, AIProviderManager } from '../manager/AIProviderManager';
import { ProviderRequestError } from '../providers/AIProviderAdapter';
import { ConversationRepository } from '../storage/conversationRepository';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { buildCompanionChatMessages } from './AICompanionPrompt';

export interface SendCompanionMessageResult {
  messages: AIConversationMessage[];
  aborted?: boolean;
  error?: string;
}

const COMPANION_ID = 'aether';

function makeMessageId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Coordinates real AI companion conversations backed by IndexedDB history
 * and direct HTTPS provider requests via AIProviderManager.
 * Never produces fake or mocked AI replies.
 */
export class AICompanionService {
  private inFlight = false;

  constructor(
    private providerManager: AIProviderManager = aiProviderManager,
    private conversationRepo: ConversationRepository = new ConversationRepository()
  ) {}

  async loadHistory(): Promise<AIConversationMessage[]> {
    try {
      const record = await this.conversationRepo.getConversation(COMPANION_ID);
      return record.messages;
    } catch {
      return [];
    }
  }

  async resetConversation(): Promise<AIConversationMessage[]> {
    const cleared = await this.conversationRepo.clearConversation(COMPANION_ID);
    return cleared.messages;
  }

  async sendMessage(params: {
    userText: string;
    hud: EngineHudSnapshot;
    signal?: AbortSignal;
    onUserMessageSaved?: (messages: AIConversationMessage[]) => void;
    onStatusUpdate?: (status: string) => void;
  }): Promise<SendCompanionMessageResult> {
    const trimmed = params.userText.trim();
    if (!trimmed) {
      return { messages: await this.loadHistory() };
    }

    if (this.inFlight) {
      return {
        messages: await this.loadHistory(),
        error: 'Wait for the current response to finish or tap Stop first.',
      };
    }

    await this.providerManager.initialize();
    const readiness = this.providerManager.isReadyForChat();
    if (!readiness.ready) {
      return {
        messages: await this.loadHistory(),
        error: readiness.reason || 'Configure an AI provider in AI Settings before chatting.',
      };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        messages: await this.loadHistory(),
        error: 'You are currently offline. Reconnect to reach your AI provider.',
      };
    }

    this.inFlight = true;
    try {
      const priorHistory = await this.loadHistory();
      const snapshot = this.providerManager.getSnapshot();

      const promptMessages = buildCompanionChatMessages({
        preferences: snapshot.preferences,
        hud: params.hud,
        history: priorHistory,
        userText: trimmed,
      });

      const userMessage: AIConversationMessage = {
        id: makeMessageId('user'),
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };

      const afterUser = await this.conversationRepo.appendMessages(COMPANION_ID, [userMessage]);
      params.onUserMessageSaved?.(afterUser.messages);

      const completion = await this.providerManager.sendChatRequest({
        messages: promptMessages,
        temperature: 0.65,
        signal: params.signal,
        onStatusUpdate: params.onStatusUpdate,
      });

      const noticeParts: string[] = [];
      if (completion.switchedFromModel) {
        noticeParts.push(
          `Fallback model used: switched from ${completion.switchedFromModel} to ${completion.modelUsed}.`
        );
      }
      for (const n of completion.notices) {
        if (n.kind === 'key_fallback') {
          noticeParts.push(n.message);
        }
      }

      const assistantMessage: AIConversationMessage = {
        id: makeMessageId('aether'),
        role: 'assistant',
        content: completion.content,
        timestamp: Date.now(),
        providerName: completion.providerName,
        modelUsed: completion.modelUsed,
        notice: noticeParts.length > 0 ? noticeParts.join(' ') : undefined,
      };

      const afterAssistant = await this.conversationRepo.appendMessages(COMPANION_ID, [
        assistantMessage,
      ]);

      return { messages: afterAssistant.messages };
    } catch (err) {
      const latestMessages = await this.loadHistory();
      if (err instanceof ProviderRequestError && err.category === 'aborted') {
        return { messages: latestMessages, aborted: true };
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach your configured AI provider.';
      return {
        messages: latestMessages,
        error: message,
      };
    } finally {
      this.inFlight = false;
    }
  }
}

export const aiCompanionService = new AICompanionService();
