import { ProviderAdapterType } from '../types/AIProviderTypes';
import { AIProviderAdapter } from './AIProviderAdapter';
import { OpenRouterAdapter } from './OpenRouterAdapter';

/**
 * Registry of extensible provider adapters.
 * Future adapters (e.g., native Gemini, Groq, Anthropic) register here without altering the Companion UI.
 */
class ProviderRegistry {
  private adapters = new Map<ProviderAdapterType, AIProviderAdapter>();

  constructor() {
    this.register(new OpenRouterAdapter('openrouter'));
    this.register(new OpenRouterAdapter('openai-compatible'));
  }

  register(adapter: AIProviderAdapter): void {
    this.adapters.set(adapter.adapterType, adapter);
  }

  getAdapter(type: ProviderAdapterType): AIProviderAdapter {
    const found = this.adapters.get(type);
    if (!found) {
      throw new Error(`No adapter registered for provider type "${type}".`);
    }
    return found;
  }
}

export const providerRegistry = new ProviderRegistry();
