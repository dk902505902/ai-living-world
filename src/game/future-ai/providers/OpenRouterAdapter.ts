import {
  AdapterChatParams,
  AdapterChatResponse,
  AIProviderAdapter,
  parseRetryAfterMs,
  ProviderRequestError,
  sanitizeErrorText,
  validateHttpsBaseUrl,
} from './AIProviderAdapter';

interface OpenAICompatibleChoice {
  message?: {
    content?: string | Array<{ type?: string; text?: string }>;
  };
}

interface OpenAICompatibleResponse {
  model?: string;
  choices?: OpenAICompatibleChoice[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: {
    message?: string;
    code?: string | number;
  };
}

/**
 * Direct browser HTTPS adapter for OpenRouter and OpenAI-compatible chat completion APIs.
 * Sends API keys strictly via the Authorization header (never query params, never backend proxies).
 */
export class OpenRouterAdapter implements AIProviderAdapter {
  readonly adapterType: 'openrouter' | 'openai-compatible';

  constructor(adapterType: 'openrouter' | 'openai-compatible' = 'openrouter') {
    this.adapterType = adapterType;
  }

  validateBaseUrl(baseUrl: string): string {
    return validateHttpsBaseUrl(baseUrl);
  }

  private buildHeaders(
    provider: AdapterChatParams['provider'],
    apiKey: string
  ): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey.trim()}`,
    };

    if (this.adapterType === 'openrouter') {
      const referer =
        provider.optionalReferer?.trim() ||
        (typeof window !== 'undefined' ? window.location.origin : '');
      if (referer) {
        headers['HTTP-Referer'] = referer;
      }
      headers['X-Title'] = provider.optionalTitle?.trim() || 'AI Living World';
    }

    return headers;
  }

  private resolveChatEndpoint(baseUrl: string): string {
    const clean = this.validateBaseUrl(baseUrl);
    if (clean.endsWith('/chat/completions')) {
      return clean;
    }
    return `${clean}/chat/completions`;
  }

  async sendChatCompletion(params: AdapterChatParams): Promise<AdapterChatResponse> {
    const endpoint = this.resolveChatEndpoint(params.provider.baseUrl);
    const model = params.modelId.trim();
    if (!model) {
      throw new ProviderRequestError(
        'Model ID is required. Set a model ID in AI Settings before sending messages.',
        'configuration'
      );
    }

    const timeoutMs = Math.max(5000, Math.min(60000, params.provider.timeoutMs || 25000));
    const maxTokens = Math.max(32, Math.min(512, params.maxTokens || params.provider.maxTokens || 180));

    const timeoutController = new AbortController();
    let timedOut = false;

    const timer = window.setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, timeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (params.signal) {
      if (params.signal.aborted) {
        window.clearTimeout(timer);
        throw new ProviderRequestError('Request cancelled by player.', 'aborted');
      }
      params.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: this.buildHeaders(params.provider, params.apiKey),
        signal: timeoutController.signal,
        body: JSON.stringify({
          model,
          messages: params.messages,
          max_tokens: maxTokens,
          temperature: params.temperature ?? 0.65,
        }),
      });

      const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
      let payload: OpenAICompatibleResponse | null = null;
      let rawText = '';

      try {
        rawText = await response.text();
        payload = rawText ? (JSON.parse(rawText) as OpenAICompatibleResponse) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const upstreamMsg = sanitizeErrorText(
          payload?.error?.message || rawText || `HTTP ${response.status}`,
          params.apiKey
        );
        throw this.classifyHttpError(response.status, upstreamMsg, retryAfterMs);
      }

      const rawContent = payload?.choices?.[0]?.message?.content;
      let text = '';
      if (typeof rawContent === 'string') {
        text = rawContent.trim();
      } else if (Array.isArray(rawContent)) {
        text = rawContent
          .map((part) => (typeof part?.text === 'string' ? part.text : ''))
          .join('')
          .trim();
      }

      if (!text) {
        throw new ProviderRequestError(
          'Provider returned an empty response for this model.',
          'unknown',
          { statusCode: response.status }
        );
      }

      return {
        content: text,
        modelUsed: payload?.model || model,
        usage: payload?.usage
          ? {
              promptTokens: payload.usage.prompt_tokens,
              completionTokens: payload.usage.completion_tokens,
              totalTokens: payload.usage.total_tokens,
            }
          : undefined,
      };
    } catch (err) {
      if (err instanceof ProviderRequestError) {
        throw err;
      }
      if (timedOut) {
        throw new ProviderRequestError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s.`,
          'timeout'
        );
      }
      if (params.signal?.aborted) {
        throw new ProviderRequestError('Response generation stopped.', 'aborted');
      }

      // Browser fetch TypeError usually indicates offline network or CORS refusal
      const detail = err instanceof Error ? sanitizeErrorText(err.message, params.apiKey) : '';
      throw new ProviderRequestError(
        `Could not reach the provider directly from the browser (${detail || 'network or CORS restriction'}). Check your internet connection and verify this endpoint allows browser CORS requests.`,
        'network_or_cors'
      );
    } finally {
      window.clearTimeout(timer);
      params.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  async testConnection(params: {
    provider: AdapterChatParams['provider'];
    apiKey: string;
    modelId: string;
    signal?: AbortSignal;
  }): Promise<{ ok: boolean; modelUsed: string }> {
    const result = await this.sendChatCompletion({
      provider: params.provider,
      apiKey: params.apiKey,
      modelId: params.modelId,
      messages: [
        { role: 'system', content: 'Reply with OK.' },
        { role: 'user', content: 'Connection check.' },
      ],
      maxTokens: 12,
      temperature: 0,
      signal: params.signal,
    });
    return { ok: true, modelUsed: result.modelUsed };
  }

  private classifyHttpError(
    status: number,
    message: string,
    retryAfterMs?: number
  ): ProviderRequestError {
    const lower = message.toLowerCase();

    if (status === 401 || status === 403) {
      return new ProviderRequestError(
        `Authentication failed (HTTP ${status}): Invalid or unauthorized API key. ${message}`,
        'invalid_key',
        { statusCode: status }
      );
    }

    if (
      status === 402 ||
      lower.includes('insufficient credits') ||
      lower.includes('insufficient balance') ||
      lower.includes('payment required')
    ) {
      return new ProviderRequestError(
        `Insufficient provider balance (HTTP ${status}): ${message}`,
        'insufficient_balance',
        { statusCode: status }
      );
    }

    if (status === 429) {
      return new ProviderRequestError(
        `Rate limit reached (HTTP 429): ${message}`,
        'rate_limit',
        { statusCode: status, retryAfterMs }
      );
    }

    if (
      status === 404 ||
      (status === 400 && (lower.includes('model') || lower.includes('not a valid'))) ||
      status === 503
    ) {
      return new ProviderRequestError(
        `Model unavailable (HTTP ${status}): ${message}`,
        'model_unavailable',
        { statusCode: status }
      );
    }

    if (status === 408 || status === 504) {
      return new ProviderRequestError(
        `Provider timed out (HTTP ${status}): ${message}`,
        'timeout',
        { statusCode: status }
      );
    }

    if (status >= 500) {
      return new ProviderRequestError(
        `Temporary provider server error (HTTP ${status}): ${message}`,
        'network_or_cors',
        { statusCode: status }
      );
    }

    return new ProviderRequestError(
      `Provider request rejected (HTTP ${status}): ${message}`,
      'unknown',
      { statusCode: status }
    );
  }
}
