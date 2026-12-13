import { AIConversationMessage, AIConversationRecord } from '../types/AIConversationTypes';
import { AI_STORES, runStoreTransaction } from './aiDatabase';

const MAX_STORED_MESSAGES = 60;

export class ConversationRepository {
  async getConversation(companionId = 'aether'): Promise<AIConversationRecord> {
    const id = `conv-${companionId}`;
    const existing = await runStoreTransaction<AIConversationRecord | undefined>(
      AI_STORES.CONVERSATIONS,
      'readonly',
      (store) => store.get(id)
    );
    if (existing) return existing;
    return {
      id,
      companionId,
      messages: [],
      updatedAt: Date.now(),
    };
  }

  async appendMessages(
    companionId: string,
    newMessages: AIConversationMessage[]
  ): Promise<AIConversationRecord> {
    const current = await this.getConversation(companionId);
    const merged = [...current.messages, ...newMessages].slice(-MAX_STORED_MESSAGES);
    const updated: AIConversationRecord = {
      id: current.id,
      companionId,
      messages: merged,
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.CONVERSATIONS, 'readwrite', (store) => store.put(updated));
    return updated;
  }

  async clearConversation(companionId = 'aether'): Promise<AIConversationRecord> {
    const id = `conv-${companionId}`;
    const empty: AIConversationRecord = {
      id,
      companionId,
      messages: [],
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.CONVERSATIONS, 'readwrite', (store) => store.put(empty));
    return empty;
  }
}
