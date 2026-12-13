import { AIProviderAdapter, ProviderRequestError } from '../providers/AIProviderAdapter';
import {
  AIChatMessageInput,
  AICompletionResult,
  AIProviderConfig,
  ProviderExecutionNotice,
} from '../types/AIProviderTypes';
import { AIKeyManager } from './AIKeyManager';

export interface FallbackExecutionOptions {
  provider: AIProviderConfig;
  adapter: AIProviderAdapter;
  messages: AIChatMessageInput[];
  maxTokens: number;
  temperature?: number;
  signal?: AbortSignal;
  onStatusUpdate?: (statusText: string) => void;
  /** Optional per-character overrides (Phase 4 independent AI citizens) */
  preferredKeyId?: string | null;
  modelIdOverride?: string;
  fallbackModelsOverride?: string[];
  fallbackEnabled?: boolean;
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ProviderRequestError('Request cancelled.', 'aborted'));
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new ProviderRequestError('Request cancelled.', 'aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Intelligent request orchestrator handling:
 * - HTTP 429 rate limits: waits respecting Retry-After (does NOT spam extra OpenRouter keys)
 *   and falls back to user-configured fallback models with explicit player notification.
 * - HTTP 401/403 invalid keys & 402 insufficient balance: marks key failed without infinite retry
 *   and advances to the next enabled fallback key if configured.
 * - Bounded retries for temporary network/timeout failures.
 */
export class AIFallbackManager {
  constructor(private keyManager: AIKeyManager) {}

  async executeChat(options: FallbackExecutionOptions): Promise<AICompletionResult> {
    const {
      provider,
      adapter,
      messages,
      maxTokens,
      temperature,
      signal,
      onStatusUpdate,
      preferredKeyId,
      modelIdOverride,
      fallbackModelsOverride,
      fallbackEnabled = true,
    } = options;

    const primaryModel = (modelIdOverride?.trim() || provider.modelId).trim();
    if (!primaryModel) {
      throw new ProviderRequestError(
        'No Model ID is configured for the selected provider/character. Set a Model ID in Settings.',
        'configuration'
      );
    }

    const rawFallbacks =
      fallbackModelsOverride && fallbackModelsOverride.length > 0
        ? fallbackModelsOverride
        : provider.fallbackModels;

    const modelQueue = fallbackEnabled
      ? [
          primaryModel,
          ...rawFallbacks.map((m) => m.trim()).filter((m) => m && m !== primaryModel),
        ]
      : [primaryModel];

    let keys = await this.keyManager.getEligibleKeys(provider.id);
    if (preferredKeyId) {
      const preferred = keys.find((k) => k.id === preferredKeyId);
      if (preferred) {
        keys = fallbackEnabled
          ? [preferred, ...keys.filter((k) => k.id !== preferredKeyId)]
          : [preferred];
      }
    }
    if (keys.length === 0) {
      throw new ProviderRequestError(
        'No active API keys are available for this provider. Add or re-enable a valid key in AI Settings.',
        'configuration'
      );
    }

    const maxRetries = Math.min(3, Math.max(0, provider.maxRetries ?? 2));
    const notices: ProviderExecutionNotice[] = [];
    let keyIndex = 0;
    let lastError: ProviderRequestError | null = null;

    for (let modelIndex = 0; modelIndex < modelQueue.length; modelIndex++) {
      const currentModel = modelQueue[modelIndex];

      if (modelIndex > 0) {
        const switchMsg = `Switched from ${primaryModel} to fallback model ${currentModel}.`;
        notices.push({
          kind: 'model_switched',
          message: switchMsg,
          fromModel: primaryModel,
          toModel: currentModel,
        });
        onStatusUpdate?.(`Trying fallback model ${currentModel}...`);
      }

      let retriesOnCurrentModel = 0;

      while (keyIndex < keys.length) {
        const activeKey = keys[keyIndex];

        try {
          const response = await adapter.sendChatCompletion({
            provider,
            apiKey: activeKey.apiKey,
            modelId: currentModel,
            messages,
            maxTokens,
            temperature,
            signal,
          });

          await this.keyManager.markKeyHealthy(activeKey.id);

          return {
            content: response.content,
            providerId: provider.id,
            providerName: provider.displayName,
            modelUsed: response.modelUsed || currentModel,
            switchedFromModel: modelIndex > 0 ? primaryModel : undefined,
            keyIdUsed: activeKey.id,
            notices,
            usage: response.usage,
          };
        } catch (rawErr) {
          const err =
            rawErr instanceof ProviderRequestError
              ? rawErr
              : new ProviderRequestError(
                  rawErr instanceof Error ? rawErr.message : 'Unexpected provider error.',
                  'unknown'
                );
          lastError = err;

          if (err.category === 'aborted' || err.category === 'configuration') {
            throw err;
          }

          // Invalid key or zero balance: mark key permanently failed, try next key (if available)
          if (err.category === 'invalid_key' || err.category === 'insufficient_balance') {
            await this.keyManager.markKeyFailure(
              activeKey.id,
              err.category === 'invalid_key' ? 'invalid' : 'insufficient_balance',
              err.message
            );
            keyIndex++;
            if (keyIndex < keys.length) {
              const reason =
                err.category === 'invalid_key' ? 'invalid key' : 'insufficient balance';
              notices.push({
                kind: 'key_fallback',
                message: `Previous key failed (${reason}); switched to ${keys[keyIndex].label}.`,
              });
              onStatusUpdate?.(`Switching to ${keys[keyIndex].label}...`);
              continue;
            }
            throw err;
          }

          // HTTP 429 Rate Limit:
          // Respect Retry-After rather than hammering OpenRouter with extra keys;
          // if still limited after waiting, fall back to the next configured fallback model.
          if (err.category === 'rate_limit') {
            const waitMs = Math.min(12000, Math.max(1500, err.retryAfterMs ?? 3000));
            if (retriesOnCurrentModel < Math.min(1, maxRetries)) {
              retriesOnCurrentModel++;
              const sec = Math.ceil(waitMs / 1000);
              onStatusUpdate?.(`Rate limited on ${currentModel} — waiting ${sec}s...`);
              notices.push({
                kind: 'rate_limit_wait',
                message: `Waited ${sec}s for rate limit on ${currentModel}.`,
              });
              await sleepAbortable(waitMs, signal);
              continue;
            }
            // Move on to next fallback model if configured
            if (modelIndex + 1 < modelQueue.length) {
              break;
            }
            throw new ProviderRequestError(
              `Rate limit reached on ${currentModel}. Wait a moment or add a fallback model in AI Settings.`,
              'rate_limit',
              { statusCode: 429, retryAfterMs: err.retryAfterMs }
            );
          }

          // Model unavailable (404/503): do not blame the key, advance to fallback model
          if (err.category === 'model_unavailable') {
            if (modelIndex + 1 < modelQueue.length) {
              break;
            }
            throw err;
          }

          // Temporary network or timeout failure: bounded retries with short backoff
          if (err.category === 'timeout' || err.category === 'network_or_cors') {
            if (retriesOnCurrentModel < maxRetries) {
              retriesOnCurrentModel++;
              const backoffMs = 800 * retriesOnCurrentModel;
              onStatusUpdate?.(
                `Connection interrupted — retry ${retriesOnCurrentModel}/${maxRetries}...`
              );
              await sleepAbortable(backoffMs, signal);
              continue;
            }
            await this.keyManager.markKeyFailure(
              activeKey.id,
              'temporary_error',
              err.message,
              15000
            );
            throw err;
          }

          // Unknown error: do not loop endlessly
          throw err;
        }
      }
    }

    throw (
      lastError ??
      new ProviderRequestError(
        'All configured AI models and keys failed to respond.',
        'unknown'
      )
    );
  }
}
