import {
  AIChatMessageInput,
  AIProviderConfig,
  ProviderErrorCategory,
} from '../types/AIProviderTypes';

export class ProviderRequestError extends Error {
  readonly category: ProviderErrorCategory;
  readonly statusCode?: number;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    category: ProviderErrorCategory,
    options?: { statusCode?: number; retryAfterMs?: number }
  ) {
    super(message);
    this.name = 'ProviderRequestError';
    this.category = category;
    this.statusCode = options?.statusCode;
    this.retryAfterMs = options?.retryAfterMs;
  }
}

export interface AdapterChatParams {
  provider: AIProviderConfig;
  apiKey: string;
  modelId: string;
  messages: AIChatMessageInput[];
  maxTokens: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface AdapterChatResponse {
  content: string;
  modelUsed: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface AIProviderAdapter {
  readonly adapterType: AIProviderConfig['adapterType'];
  validateBaseUrl(baseUrl: string): string;
  sendChatCompletion(params: AdapterChatParams): Promise<AdapterChatResponse>;
  testConnection(params: {
    provider: AIProviderConfig;
    apiKey: string;
    modelId: string;
    signal?: AbortSignal;
  }): Promise<{ ok: boolean; modelUsed: string }>;
}

/**
 * Removes any accidental occurrence of an API secret from an error message string.
 */
export function sanitizeErrorText(text: string, secretKey?: string): string {
  let clean = text || 'Unknown provider error.';
  if (secretKey && secretKey.trim().length > 4) {
    clean = clean.split(secretKey.trim()).join('[redacted-key]');
  }
  // Redact Bearer tokens if echoed back by an upstream server
  clean = clean.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]');
  return clean.slice(0, 320);
}

/**
 * Validates that a user-configured provider endpoint is a safe HTTPS URL without embedded credentials.
 */
export function validateHttpsBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new ProviderRequestError(
      'API Base URL is required. Configure an HTTPS endpoint in AI Settings.',
      'configuration'
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ProviderRequestError(
      'API Base URL is not a valid URL. Use a full HTTPS address such as https://openrouter.ai/api/v1.',
      'configuration'
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new ProviderRequestError(
      'Provider API Base URL must use HTTPS for secure direct browser requests.',
      'configuration'
    );
  }

  if (parsed.username || parsed.password || parsed.search) {
    throw new ProviderRequestError(
      'Do not include credentials or query parameters in the API Base URL.',
      'configuration'
    );
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

/**
 * Parses Retry-After HTTP headers (either integer seconds or HTTP date string).
 */
export function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  const seconds = Number(trimmed);
  if (!Number.isNaN(seconds) && Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(15000, Math.max(1000, Math.round(seconds * 1000)));
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) {
      return Math.min(15000, Math.max(1000, diff));
    }
  }
  return undefined;
}
