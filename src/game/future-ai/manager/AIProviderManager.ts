import { ProviderRequestError } from '../providers/AIProviderAdapter';
import { providerRegistry } from '../providers/ProviderRegistry';
import { clearAllAIData, isIndexedDBAvailable } from '../storage/aiDatabase';
import { KeyRepository } from '../storage/keyRepository';
import {
  createDefaultOpenRouterTemplate,
  createDefaultPreferences,
  ProviderRepository,
} from '../storage/providerRepository';
import {
  AIChatMessageInput,
  AICompletionResult,
  AIPreferencesRecord,
  AIProviderConfig,
  ProviderAdapterType,
  SafeAPIKeyView,
} from '../types/AIProviderTypes';
import { AIFallbackManager } from './AIFallbackManager';
import { AIKeyManager } from './AIKeyManager';

export interface AIProviderSnapshot {
  initialized: boolean;
  storageAvailable: boolean;
  storageError: string | null;
  preferences: AIPreferencesRecord;
  providers: AIProviderConfig[];
  safeKeys: SafeAPIKeyView[];
}

type SnapshotListener = (snapshot: AIProviderSnapshot) => void;

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Central AI Provider & Key Manager backed strictly by local browser IndexedDB.
 * Coordinates providers, masked keys, connection tests, fallback execution, and UI subscriptions.
 */
export class AIProviderManager {
  private providerRepo = new ProviderRepository();
  private keyRepo = new KeyRepository();
  private keyManager = new AIKeyManager(this.keyRepo);
  private fallbackManager = new AIFallbackManager(this.keyManager);

  private listeners = new Set<SnapshotListener>();
  private snapshot: AIProviderSnapshot = {
    initialized: false,
    storageAvailable: isIndexedDBAvailable(),
    storageError: null,
    preferences: createDefaultPreferences(),
    providers: [],
    safeKeys: [],
  };

  private initPromise: Promise<AIProviderSnapshot> | null = null;

  getSnapshot(): AIProviderSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: AIProviderSnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  async initialize(): Promise<AIProviderSnapshot> {
    if (this.snapshot.initialized) return this.snapshot;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.reloadFromStorage();
    const res = await this.initPromise;
    this.initPromise = null;
    return res;
  }

  async reloadFromStorage(): Promise<AIProviderSnapshot> {
    if (!isIndexedDBAvailable()) {
      const next: AIProviderSnapshot = {
        ...this.snapshot,
        initialized: true,
        storageAvailable: false,
        storageError: 'IndexedDB is unavailable in this browser. Local AI configuration cannot be persisted.',
      };
      this.emit(next);
      return next;
    }

    try {
      let providers = await this.providerRepo.listProviders();
      let preferences = await this.providerRepo.getPreferences();

      // Seed one empty, unconfigured OpenRouter provider entry on first launch (no hardcoded URL/model/keys)
      if (providers.length === 0) {
        const initial = createDefaultOpenRouterTemplate();
        await this.providerRepo.saveProvider(initial);
        providers = [initial];
        if (!preferences.activeProviderId) {
          preferences = await this.providerRepo.savePreferences({
            ...preferences,
            activeProviderId: initial.id,
          });
        }
      } else if (
        preferences.activeProviderId &&
        !providers.some((p) => p.id === preferences.activeProviderId)
      ) {
        preferences = await this.providerRepo.savePreferences({
          ...preferences,
          activeProviderId: providers[0]?.id ?? null,
        });
      }

      const safeKeys = await this.keyRepo.listAllSafeKeys();

      const next: AIProviderSnapshot = {
        initialized: true,
        storageAvailable: true,
        storageError: null,
        preferences,
        providers,
        safeKeys,
      };
      this.emit(next);
      return next;
    } catch (err) {
      const next: AIProviderSnapshot = {
        ...this.snapshot,
        initialized: true,
        storageAvailable: false,
        storageError:
          err instanceof Error ? err.message : 'Unable to read local IndexedDB AI storage.',
      };
      this.emit(next);
      return next;
    }
  }

  async updatePreferences(patch: Partial<AIPreferencesRecord>): Promise<void> {
    await this.initialize();
    const updated = await this.providerRepo.savePreferences({
      ...this.snapshot.preferences,
      ...patch,
      id: 'default',
    });
    this.emit({
      ...this.snapshot,
      preferences: updated,
    });
  }

  async addProvider(input: {
    displayName: string;
    adapterType: ProviderAdapterType;
    baseUrl: string;
    modelId: string;
    fallbackModels?: string[];
  }): Promise<AIProviderConfig> {
    await this.initialize();
    const now = Date.now();
    const record: AIProviderConfig = {
      id: makeId('provider'),
      adapterType: input.adapterType,
      displayName: input.displayName.trim() || 'Custom Provider',
      baseUrl: input.baseUrl.trim(),
      modelId: input.modelId.trim(),
      fallbackModels: input.fallbackModels ?? [],
      enabled: true,
      connectionStatus: 'untested',
      lastError: null,
      timeoutMs: 25000,
      maxRetries: 2,
      maxTokens: this.snapshot.preferences.maxReplyTokens || 180,
      optionalTitle: 'AI Living World',
      createdAt: now,
      updatedAt: now,
    };

    const saved = await this.providerRepo.saveProvider(record);
    const nextPrefs = !this.snapshot.preferences.activeProviderId
      ? await this.providerRepo.savePreferences({
          ...this.snapshot.preferences,
          activeProviderId: saved.id,
        })
      : this.snapshot.preferences;

    const providers = await this.providerRepo.listProviders();
    this.emit({
      ...this.snapshot,
      preferences: nextPrefs,
      providers,
    });
    return saved;
  }

  async saveProvider(provider: AIProviderConfig): Promise<AIProviderConfig> {
    await this.initialize();
    const saved = await this.providerRepo.saveProvider(provider);
    const providers = await this.providerRepo.listProviders();
    this.emit({
      ...this.snapshot,
      providers,
    });
    return saved;
  }

  async deleteProvider(providerId: string): Promise<void> {
    await this.initialize();
    await this.keyRepo.deleteKeysForProvider(providerId);
    await this.providerRepo.deleteProvider(providerId);

    const providers = await this.providerRepo.listProviders();
    const safeKeys = await this.keyRepo.listAllSafeKeys();

    let preferences = this.snapshot.preferences;
    if (preferences.activeProviderId === providerId) {
      preferences = await this.providerRepo.savePreferences({
        ...preferences,
        activeProviderId: providers[0]?.id ?? null,
      });
    }

    this.emit({
      ...this.snapshot,
      preferences,
      providers,
      safeKeys,
    });
  }

  async addApiKey(input: {
    providerId: string;
    label: string;
    apiKey: string;
    isPrimary: boolean;
  }): Promise<SafeAPIKeyView> {
    await this.initialize();
    const saved = await this.keyRepo.addKey({
      id: makeId('key'),
      providerId: input.providerId,
      label: input.label,
      apiKey: input.apiKey,
      isPrimary: input.isPrimary,
      enabled: true,
    });
    const safeKeys = await this.keyRepo.listAllSafeKeys();
    this.emit({ ...this.snapshot, safeKeys });
    return saved;
  }

  async updateApiKey(
    keyId: string,
    patch: {
      label?: string;
      newApiKey?: string;
      enabled?: boolean;
      isPrimary?: boolean;
    }
  ): Promise<void> {
    await this.initialize();
    await this.keyRepo.updateKey(keyId, patch);
    const safeKeys = await this.keyRepo.listAllSafeKeys();
    this.emit({ ...this.snapshot, safeKeys });
  }

  async resetApiKeyStatus(keyId: string): Promise<void> {
    await this.initialize();
    await this.keyManager.resetKeyStatus(keyId);
    const safeKeys = await this.keyRepo.listAllSafeKeys();
    this.emit({ ...this.snapshot, safeKeys });
  }

  async deleteApiKey(keyId: string): Promise<void> {
    await this.initialize();
    await this.keyRepo.deleteKey(keyId);
    const safeKeys = await this.keyRepo.listAllSafeKeys();
    this.emit({ ...this.snapshot, safeKeys });
  }

  async testProviderConnection(
    providerId: string,
    signal?: AbortSignal
  ): Promise<{ ok: boolean; message: string }> {
    await this.initialize();
    const provider = this.snapshot.providers.find((p) => p.id === providerId);
    if (!provider) {
      return { ok: false, message: 'Provider not found.' };
    }

    const adapter = providerRegistry.getAdapter(provider.adapterType);
    try {
      adapter.validateBaseUrl(provider.baseUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid Base URL.';
      await this.saveProvider({ ...provider, connectionStatus: 'error', lastError: msg });
      return { ok: false, message: msg };
    }

    if (!provider.modelId.trim()) {
      const msg = 'Enter a Model ID before testing the connection.';
      await this.saveProvider({ ...provider, connectionStatus: 'error', lastError: msg });
      return { ok: false, message: msg };
    }

    const eligibleKeys = await this.keyManager.getEligibleKeys(provider.id);
    if (eligibleKeys.length === 0) {
      const msg = 'Add at least one enabled API key for this provider first.';
      await this.saveProvider({ ...provider, connectionStatus: 'error', lastError: msg });
      return { ok: false, message: msg };
    }

    await this.saveProvider({ ...provider, connectionStatus: 'testing', lastError: null });

    try {
      const result = await adapter.testConnection({
        provider,
        apiKey: eligibleKeys[0].apiKey,
        modelId: provider.modelId.trim(),
        signal,
      });

      await this.keyManager.markKeyHealthy(eligibleKeys[0].id);
      const safeKeys = await this.keyRepo.listAllSafeKeys();
      const updated = await this.providerRepo.saveProvider({
        ...provider,
        connectionStatus: 'connected',
        lastError: null,
      });
      const providers = await this.providerRepo.listProviders();
      this.emit({ ...this.snapshot, providers, safeKeys });

      return {
        ok: true,
        message: `Connected to ${updated.displayName} (${result.modelUsed}).`,
      };
    } catch (err) {
      const reqErr =
        err instanceof ProviderRequestError
          ? err
          : new ProviderRequestError(
              err instanceof Error ? err.message : 'Connection test failed.',
              'unknown'
            );

      if (reqErr.category === 'invalid_key' || reqErr.category === 'insufficient_balance') {
        await this.keyManager.markKeyFailure(
          eligibleKeys[0].id,
          reqErr.category === 'invalid_key' ? 'invalid' : 'insufficient_balance',
          reqErr.message
        );
      }

      const safeKeys = await this.keyRepo.listAllSafeKeys();
      await this.providerRepo.saveProvider({
        ...provider,
        connectionStatus: 'error',
        lastError: reqErr.message,
      });
      const providers = await this.providerRepo.listProviders();
      this.emit({ ...this.snapshot, providers, safeKeys });

      return { ok: false, message: reqErr.message };
    }
  }

  getActiveProvider(): AIProviderConfig | null {
    const id = this.snapshot.preferences.activeProviderId;
    if (!id) return null;
    return this.snapshot.providers.find((p) => p.id === id) ?? null;
  }

  isReadyForChat(): { ready: boolean; reason?: string; provider?: AIProviderConfig } {
    if (!this.snapshot.preferences.aiEnabled) {
      return { ready: false, reason: 'AI Companion is disabled in AI Settings.' };
    }
    const provider = this.getActiveProvider();
    if (!provider) {
      return { ready: false, reason: 'No active AI provider selected.' };
    }
    if (!provider.enabled) {
      return { ready: false, reason: `${provider.displayName} is currently disabled.` };
    }
    if (!provider.baseUrl.trim()) {
      return { ready: false, reason: `Configure the HTTPS API Base URL for ${provider.displayName}.` };
    }
    if (!provider.modelId.trim()) {
      return { ready: false, reason: `Enter a Model ID for ${provider.displayName} in AI Settings.` };
    }
    const providerKeys = this.snapshot.safeKeys.filter(
      (k) =>
        k.providerId === provider.id &&
        k.enabled &&
        k.status !== 'invalid' &&
        k.status !== 'insufficient_balance'
    );
    if (providerKeys.length === 0) {
      return {
        ready: false,
        reason: `Add an active API key for ${provider.displayName} in AI Settings.`,
      };
    }
    return { ready: true, provider };
  }

  async sendChatRequest(params: {
    messages: AIChatMessageInput[];
    temperature?: number;
    signal?: AbortSignal;
    onStatusUpdate?: (status: string) => void;
  }): Promise<AICompletionResult> {
    await this.initialize();
    const readiness = this.isReadyForChat();
    if (!readiness.ready || !readiness.provider) {
      throw new ProviderRequestError(
        readiness.reason || 'AI provider is not configured.',
        'configuration'
      );
    }

    const provider = readiness.provider;
    const adapter = providerRegistry.getAdapter(provider.adapterType);
    const maxTokens = Math.min(
      provider.maxTokens || 180,
      this.snapshot.preferences.maxReplyTokens || 180
    );

    try {
      const result = await this.fallbackManager.executeChat({
        provider,
        adapter,
        messages: params.messages,
        maxTokens,
        temperature: params.temperature,
        signal: params.signal,
        onStatusUpdate: params.onStatusUpdate,
      });

      const safeKeys = await this.keyRepo.listAllSafeKeys();
      const updatedProvider = await this.providerRepo.saveProvider({
        ...provider,
        connectionStatus: 'connected',
        lastError: null,
      });
      const providers = await this.providerRepo.listProviders();
      this.emit({
        ...this.snapshot,
        providers: providers.map((p) => (p.id === updatedProvider.id ? updatedProvider : p)),
        safeKeys,
      });

      return result;
    } catch (err) {
      const safeKeys = await this.keyRepo.listAllSafeKeys();
      const errMsg = err instanceof Error ? err.message : 'AI request failed.';
      if (!(err instanceof ProviderRequestError && err.category === 'aborted')) {
        await this.providerRepo.saveProvider({
          ...provider,
          connectionStatus: 'error',
          lastError: errMsg,
        });
      }
      const providers = await this.providerRepo.listProviders();
      this.emit({ ...this.snapshot, providers, safeKeys });
      throw err;
    }
  }

  resolveProviderForCharacter(providerId: string | null): AIProviderConfig | null {
    if (providerId) {
      const explicit = this.snapshot.providers.find((p) => p.id === providerId);
      if (explicit) return explicit;
    }
    return this.getActiveProvider();
  }

  isCharacterReady(config: {
    enabled: boolean;
    providerId: string | null;
    preferredKeyId: string | null;
    modelId: string;
  }): {
    ready: boolean;
    reason?: string;
    provider?: AIProviderConfig;
    effectiveModelId?: string;
  } {
    if (!config.enabled) {
      return { ready: false, reason: 'This AI citizen is disabled in AI Citizens Settings.' };
    }
    const provider = this.resolveProviderForCharacter(config.providerId);
    if (!provider) {
      return { ready: false, reason: 'Select an AI Provider in Settings -> AI Citizens.' };
    }
    if (!provider.enabled) {
      return { ready: false, reason: `${provider.displayName} is currently disabled.` };
    }
    if (!provider.baseUrl.trim()) {
      return {
        ready: false,
        reason: `Configure the HTTPS API Base URL for ${provider.displayName} in AI Settings.`,
      };
    }
    const effectiveModelId = (config.modelId.trim() || provider.modelId).trim();
    if (!effectiveModelId) {
      return {
        ready: false,
        reason: `Enter a Model ID for this character (or ${provider.displayName}) in Settings.`,
      };
    }
    const eligibleSafeKeys = this.snapshot.safeKeys.filter(
      (k) =>
        k.providerId === provider.id &&
        k.enabled &&
        k.status !== 'invalid' &&
        k.status !== 'insufficient_balance'
    );
    if (eligibleSafeKeys.length === 0) {
      return {
        ready: false,
        reason: `Add an active API key for ${provider.displayName} in AI Settings.`,
      };
    }
    return { ready: true, provider, effectiveModelId };
  }

  async testCharacterConnection(
    config: {
      providerId: string | null;
      preferredKeyId: string | null;
      modelId: string;
    },
    signal?: AbortSignal
  ): Promise<{ ok: boolean; message: string }> {
    await this.initialize();
    const provider = this.resolveProviderForCharacter(config.providerId);
    if (!provider) {
      return { ok: false, message: 'Select a valid AI Provider first.' };
    }
    const adapter = providerRegistry.getAdapter(provider.adapterType);
    try {
      adapter.validateBaseUrl(provider.baseUrl);
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Invalid Base URL.' };
    }
    const effectiveModelId = (config.modelId.trim() || provider.modelId).trim();
    if (!effectiveModelId) {
      return { ok: false, message: 'Enter a Model ID before testing.' };
    }

    let eligibleKeys = await this.keyManager.getEligibleKeys(provider.id);
    if (config.preferredKeyId) {
      const preferred = eligibleKeys.find((k) => k.id === config.preferredKeyId);
      if (preferred) eligibleKeys = [preferred];
    }
    if (eligibleKeys.length === 0) {
      return { ok: false, message: `Add an enabled API key for ${provider.displayName} first.` };
    }

    try {
      const result = await adapter.testConnection({
        provider,
        apiKey: eligibleKeys[0].apiKey,
        modelId: effectiveModelId,
        signal,
      });
      await this.keyManager.markKeyHealthy(eligibleKeys[0].id);
      const safeKeys = await this.keyRepo.listAllSafeKeys();
      this.emit({ ...this.snapshot, safeKeys });
      return {
        ok: true,
        message: `Connected via ${provider.displayName} (${result.modelUsed || effectiveModelId}).`,
      };
    } catch (err) {
      const reqErr =
        err instanceof ProviderRequestError
          ? err
          : new ProviderRequestError(
              err instanceof Error ? err.message : 'Connection test failed.',
              'unknown'
            );
      if (reqErr.category === 'invalid_key' || reqErr.category === 'insufficient_balance') {
        await this.keyManager.markKeyFailure(
          eligibleKeys[0].id,
          reqErr.category === 'invalid_key' ? 'invalid' : 'insufficient_balance',
          reqErr.message
        );
      }
      const safeKeys = await this.keyRepo.listAllSafeKeys();
      this.emit({ ...this.snapshot, safeKeys });
      return { ok: false, message: reqErr.message };
    }
  }

  async sendCharacterChatRequest(params: {
    characterConfig: {
      enabled: boolean;
      providerId: string | null;
      preferredKeyId: string | null;
      modelId: string;
      fallbackModels: string[];
      fallbackEnabled: boolean;
      maxTokens: number;
      temperature: number;
    };
    messages: AIChatMessageInput[];
    signal?: AbortSignal;
    onStatusUpdate?: (status: string) => void;
  }): Promise<AICompletionResult> {
    await this.initialize();
    const readiness = this.isCharacterReady(params.characterConfig);
    if (!readiness.ready || !readiness.provider) {
      throw new ProviderRequestError(
        readiness.reason || 'Character AI configuration is incomplete.',
        'configuration'
      );
    }

    const provider = readiness.provider;
    const adapter = providerRegistry.getAdapter(provider.adapterType);
    const result = await this.fallbackManager.executeChat({
      provider,
      adapter,
      messages: params.messages,
      maxTokens: params.characterConfig.maxTokens || 180,
      temperature: params.characterConfig.temperature,
      signal: params.signal,
      onStatusUpdate: params.onStatusUpdate,
      preferredKeyId: params.characterConfig.preferredKeyId,
      modelIdOverride: params.characterConfig.modelId,
      fallbackModelsOverride: params.characterConfig.fallbackModels,
      fallbackEnabled: params.characterConfig.fallbackEnabled,
    });

    const safeKeys = await this.keyRepo.listAllSafeKeys();
    this.emit({ ...this.snapshot, safeKeys });
    return result;
  }

  async deleteAllLocalAIData(): Promise<void> {
    await clearAllAIData();
    this.emit({
      initialized: false,
      storageAvailable: isIndexedDBAvailable(),
      storageError: null,
      preferences: createDefaultPreferences(),
      providers: [],
      safeKeys: [],
    });
    await this.reloadFromStorage();
  }
}

export const aiProviderManager = new AIProviderManager();
