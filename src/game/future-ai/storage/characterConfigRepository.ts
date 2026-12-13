import { CharacterAIConfig, LeadershipCharacterId } from '../types/LeadershipAITypes';
import { AI_STORES, runStoreTransaction } from './aiDatabase';

export function createDefaultCharacterConfig(
  characterId: LeadershipCharacterId
): CharacterAIConfig {
  return {
    characterId,
    enabled: true,
    providerId: null,
    preferredKeyId: null,
    modelId: '',
    fallbackModels: [],
    fallbackEnabled: true,
    maxTokens: 180,
    temperature: characterId === 'commander' ? 0.55 : 0.7,
    connectionStatus: 'untested',
    lastError: null,
    autoTalkEnabled: false, // Extra Rule #2: strictly OFF by default
    dailyAutoTalkLimit: 2,
    autoTalkUsedToday: 0,
    autoTalkDayKey: 1,
    updatedAt: Date.now(),
  };
}

export class CharacterConfigRepository {
  async getConfig(characterId: LeadershipCharacterId): Promise<CharacterAIConfig> {
    const existing = await runStoreTransaction<CharacterAIConfig | undefined>(
      AI_STORES.CHARACTER_CONFIGS,
      'readonly',
      (store) => store.get(characterId)
    );
    if (!existing) {
      return createDefaultCharacterConfig(characterId);
    }
    return {
      ...createDefaultCharacterConfig(characterId),
      ...existing,
      characterId,
    };
  }

  async getAllConfigs(): Promise<Record<LeadershipCharacterId, CharacterAIConfig>> {
    const [mayor, commander] = await Promise.all([
      this.getConfig('mayor'),
      this.getConfig('commander'),
    ]);
    return { mayor, commander };
  }

  async saveConfig(config: CharacterAIConfig): Promise<CharacterAIConfig> {
    const record: CharacterAIConfig = {
      ...config,
      modelId: config.modelId.trim(),
      fallbackModels: config.fallbackModels.map((m) => m.trim()).filter(Boolean),
      maxTokens: Math.max(60, Math.min(600, Math.round(config.maxTokens || 180))),
      temperature: Math.max(0, Math.min(1.5, Number(config.temperature ?? 0.65))),
      dailyAutoTalkLimit: Math.max(1, Math.min(10, Math.round(config.dailyAutoTalkLimit || 2))),
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.CHARACTER_CONFIGS, 'readwrite', (store) =>
      store.put(record)
    );
    return record;
  }

  async resetConfig(characterId: LeadershipCharacterId): Promise<CharacterAIConfig> {
    const fresh = createDefaultCharacterConfig(characterId);
    return this.saveConfig(fresh);
  }
}
