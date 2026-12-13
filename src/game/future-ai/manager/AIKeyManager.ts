import { KeyRepository } from '../storage/keyRepository';
import { APIKeyHealthStatus, APIKeyRecord } from '../types/AIProviderTypes';

/**
 * Manages ordered key selection, cooldown expiry reset, and failure marking per provider.
 * Ensures invalid or zero-balance keys are not endlessly retried.
 */
export class AIKeyManager {
  constructor(private keyRepo: KeyRepository) {}

  /**
   * Returns eligible enabled keys in priority order (Primary first, then Fallbacks).
   * Automatically resets expired temporary cooldowns.
   */
  async getEligibleKeys(providerId: string): Promise<APIKeyRecord[]> {
    const allKeys = await this.keyRepo.listKeysForProvider(providerId);
    const now = Date.now();
    const eligible: APIKeyRecord[] = [];

    for (const key of allKeys) {
      if (!key.enabled) continue;

      // Reset expired temporary cooldowns automatically
      if (
        (key.status === 'rate_limited' || key.status === 'temporary_error') &&
        key.cooldownUntil !== null &&
        now >= key.cooldownUntil
      ) {
        await this.keyRepo.updateKey(key.id, {
          status: 'active',
          cooldownUntil: null,
          lastError: null,
        });
        eligible.push({ ...key, status: 'active', cooldownUntil: null, lastError: null });
        continue;
      }

      // Never endlessly retry invalid or zero-balance keys
      if (key.status === 'invalid' || key.status === 'insufficient_balance') {
        continue;
      }

      // Skip keys currently resting in temporary cooldown
      if (key.cooldownUntil !== null && now < key.cooldownUntil) {
        continue;
      }

      eligible.push(key);
    }

    return eligible;
  }

  async markKeyHealthy(keyId: string): Promise<void> {
    await this.keyRepo.updateKey(keyId, {
      status: 'active',
      cooldownUntil: null,
      lastError: null,
    });
  }

  async markKeyFailure(
    keyId: string,
    status: APIKeyHealthStatus,
    errorMessage: string,
    cooldownMs?: number
  ): Promise<void> {
    const cooldownUntil = cooldownMs ? Date.now() + cooldownMs : null;
    await this.keyRepo.updateKey(keyId, {
      status,
      cooldownUntil,
      lastError: errorMessage,
    });
  }

  async resetKeyStatus(keyId: string): Promise<void> {
    await this.keyRepo.updateKey(keyId, {
      status: 'active',
      cooldownUntil: null,
      lastError: null,
    });
  }
}
