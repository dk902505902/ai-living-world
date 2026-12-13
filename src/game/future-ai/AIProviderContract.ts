/**
 * FUTURE PHASE EXTENSION CONTRACT — AI Provider Management (Not Active in Phase 1)
 *
 * All AI requests in future phases MUST route through a secure backend proxy.
 * API keys must NEVER be stored in frontend bundles, browser storage, or game assets.
 */

export type SupportedAIProviderId =
  | 'google-gemini'
  | 'openrouter'
  | 'groq'
  | 'openai-compatible'
  | 'custom-backend';

export interface AIProviderRoutingPolicy {
  primaryProvider: SupportedAIProviderId;
  primaryModelId: string;
  fallbackChain: Array<{
    provider: SupportedAIProviderId;
    modelId: string;
  }>;
  maxTokensPerRequest: number;
  dailyTokenBudget: number;
  timeoutMs: number;
}

export interface AIInferenceRequest {
  npcId: string;
  contextSummary: string;
  prompt: string;
  allowedActionTypes: string[];
  temperature?: number;
}

export interface AIInferenceResponse {
  providerUsed: SupportedAIProviderId;
  modelUsed: string;
  replyText: string;
  proposedActions: Array<{
    actionType: string;
    parameters: Record<string, unknown>;
  }>;
  tokensUsed: number;
}

/**
 * Future client adapter that talks exclusively to authenticated backend endpoints.
 */
export interface BackendAIProviderClient {
  requestNPCDecision(request: AIInferenceRequest): Promise<AIInferenceResponse>;
  getActivePolicy(): Promise<AIProviderRoutingPolicy>;
}
