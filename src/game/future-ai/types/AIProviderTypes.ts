export type ProviderAdapterType = 'openrouter' | 'openai-compatible';

export type ProviderConnectionStatus = 'untested' | 'testing' | 'connected' | 'error';

export type APIKeyHealthStatus =
  | 'active'
  | 'rate_limited'
  | 'invalid'
  | 'insufficient_balance'
  | 'temporary_error';

export interface AIProviderConfig {
  id: string;
  adapterType: ProviderAdapterType;
  displayName: string;
  baseUrl: string;
  modelId: string;
  /** Ordered fallback model IDs used when the primary model is rate-limited or unavailable */
  fallbackModels: string[];
  enabled: boolean;
  connectionStatus: ProviderConnectionStatus;
  lastError: string | null;
  timeoutMs: number;
  maxRetries: number;
  maxTokens: number;
  optionalReferer?: string;
  optionalTitle?: string;
  createdAt: number;
  updatedAt: number;
}

export interface APIKeyRecord {
  id: string;
  providerId: string;
  label: string;
  /** Raw secret stored strictly in local IndexedDB — never logged or displayed after save */
  apiKey: string;
  maskedKey: string;
  isPrimary: boolean;
  enabled: boolean;
  status: APIKeyHealthStatus;
  cooldownUntil: number | null;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
}

/** Safe view of a key record with raw secret omitted for React UI rendering */
export type SafeAPIKeyView = Omit<APIKeyRecord, 'apiKey'>;

export interface AIPreferencesRecord {
  id: 'default';
  aiEnabled: boolean;
  activeProviderId: string | null;
  companionName: string;
  companionPersonality: string;
  maxReplyTokens: number;
  maxContextMessages: number;
  updatedAt: number;
}

export type ProviderErrorCategory =
  | 'rate_limit'
  | 'invalid_key'
  | 'insufficient_balance'
  | 'model_unavailable'
  | 'timeout'
  | 'network_or_cors'
  | 'aborted'
  | 'configuration'
  | 'unknown';

export interface ProviderExecutionNotice {
  kind: 'rate_limit_wait' | 'model_switched' | 'key_fallback';
  message: string;
  fromModel?: string;
  toModel?: string;
}

export interface AIChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AICompletionResult {
  content: string;
  providerId: string;
  providerName: string;
  modelUsed: string;
  switchedFromModel?: string;
  keyIdUsed: string;
  notices: ProviderExecutionNotice[];
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}
