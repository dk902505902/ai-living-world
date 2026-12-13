/**
 * AI Provider Extension Contracts — AI Living World (Phase 2+)
 *
 * Phase 2 stores user-configured provider definitions and API keys locally in browser
 * IndexedDB (`ai-living-world-ai`) and sends HTTPS requests directly from the browser
 * to the configured AI provider endpoint (starting with OpenRouter).
 *
 * API keys are NEVER committed to source code, stored in localStorage, or routed through Render.
 * Future NPC civilization phases will reuse this same provider & fallback architecture
 * while validating any proposed world actions through deterministic simulation rules.
 */

export type SupportedAIProviderId =
  | 'openrouter'
  | 'openai-compatible'
  | 'google-gemini'
  | 'groq';

export interface AIProviderRoutingPolicy {
  primaryProvider: SupportedAIProviderId;
  primaryModelId: string;
  fallbackModelIds: string[];
  maxTokensPerRequest: number;
  timeoutMs: number;
  maxRetries: number;
}

export interface AIInferenceRequest {
  actorId: string;
  contextSummary: string;
  prompt: string;
  allowedActionTypes: string[];
  temperature?: number;
}

export interface AIInferenceResponse {
  providerUsed: string;
  modelUsed: string;
  replyText: string;
  proposedActions: Array<{
    actionType: string;
    parameters: Record<string, unknown>;
  }>;
  tokensUsed?: number;
}

/**
 * Extensible client interface for Phase 2 direct browser adapters and future NPC systems.
 */
export interface AIProviderClientContract {
  requestDecision(request: AIInferenceRequest): Promise<AIInferenceResponse>;
}
