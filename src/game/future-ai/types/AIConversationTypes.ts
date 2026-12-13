export interface AIConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  providerName?: string;
  modelUsed?: string;
  notice?: string;
  isError?: boolean;
}

export interface AIConversationRecord {
  id: string;
  companionId: string;
  messages: AIConversationMessage[];
  updatedAt: number;
}
