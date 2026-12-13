import { AIPreferencesRecord, AIProviderConfig } from '../types/AIProviderTypes';
import { AI_STORES, runStoreTransaction } from './aiDatabase';

export const DEFAULT_COMPANION_PERSONALITY =
  'You are AETHER, a calm, friendly, curious, and observant fantasy-world guide accompanying the adventurer inside an ancient torch-lit dungeon. Speak naturally in 1 to 3 concise sentences. Only state facts supported by the provided game state—never invent rooms, enemies, items, or events that are not present.';

export function createDefaultPreferences(): AIPreferencesRecord {
  return {
    id: 'default',
    aiEnabled: false,
    activeProviderId: null,
    companionName: 'AETHER',
    companionPersonality: DEFAULT_COMPANION_PERSONALITY,
    maxReplyTokens: 180,
    maxContextMessages: 10,
    updatedAt: Date.now(),
  };
}

export function createDefaultOpenRouterTemplate(): AIProviderConfig {
  const now = Date.now();
  return {
    id: 'provider-openrouter-initial',
    adapterType: 'openrouter',
    displayName: 'OpenRouter',
    baseUrl: '',
    modelId: '',
    fallbackModels: [],
    enabled: true,
    connectionStatus: 'untested',
    lastError: null,
    timeoutMs: 25000,
    maxRetries: 2,
    maxTokens: 180,
    optionalTitle: 'AI Living World',
    createdAt: now,
    updatedAt: now,
  };
}

export class ProviderRepository {
  async listProviders(): Promise<AIProviderConfig[]> {
    const items = await runStoreTransaction<AIProviderConfig[]>(
      AI_STORES.PROVIDERS,
      'readonly',
      (store) => store.getAll()
    );
    return (items || []).sort((a, b) => a.createdAt - b.createdAt);
  }

  async getProvider(id: string): Promise<AIProviderConfig | undefined> {
    return runStoreTransaction<AIProviderConfig | undefined>(
      AI_STORES.PROVIDERS,
      'readonly',
      (store) => store.get(id)
    );
  }

  async saveProvider(provider: AIProviderConfig): Promise<AIProviderConfig> {
    const updated: AIProviderConfig = {
      ...provider,
      fallbackModels: Array.from(
        new Set(
          (provider.fallbackModels || [])
            .map((m) => m.trim())
            .filter((m) => m.length > 0 && m !== provider.modelId.trim())
        )
      ),
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.PROVIDERS, 'readwrite', (store) => store.put(updated));
    return updated;
  }

  async deleteProvider(id: string): Promise<void> {
    await runStoreTransaction(AI_STORES.PROVIDERS, 'readwrite', (store) => store.delete(id));
  }

  async getPreferences(): Promise<AIPreferencesRecord> {
    const existing = await runStoreTransaction<AIPreferencesRecord | undefined>(
      AI_STORES.PREFERENCES,
      'readonly',
      (store) => store.get('default')
    );
    if (existing) {
      return {
        ...createDefaultPreferences(),
        ...existing,
        id: 'default',
      };
    }
    const defaults = createDefaultPreferences();
    await this.savePreferences(defaults);
    return defaults;
  }

  async savePreferences(prefs: AIPreferencesRecord): Promise<AIPreferencesRecord> {
    const record: AIPreferencesRecord = {
      ...prefs,
      id: 'default',
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.PREFERENCES, 'readwrite', (store) => store.put(record));
    return record;
  }
}
