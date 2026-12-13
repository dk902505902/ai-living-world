import { APIKeyHealthStatus, APIKeyRecord, SafeAPIKeyView } from '../types/AIProviderTypes';
import { AI_STORES, openAIDatabase, runStoreTransaction } from './aiDatabase';

/**
 * Produces a permanently masked display string for an API key.
 * Never returns the full secret.
 */
export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  const prefix = trimmed.slice(0, Math.min(6, Math.max(3, trimmed.indexOf('-') + 1 || 4)));
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••${suffix}`;
}

export function toSafeKeyView(record: APIKeyRecord): SafeAPIKeyView {
  const { apiKey: _omitted, ...safe } = record;
  void _omitted;
  return safe;
}

export class KeyRepository {
  async listKeysForProvider(providerId: string): Promise<APIKeyRecord[]> {
    const db = await openAIDatabase();
    return new Promise<APIKeyRecord[]>((resolve, reject) => {
      try {
        const tx = db.transaction(AI_STORES.API_KEYS, 'readonly');
        const index = tx.objectStore(AI_STORES.API_KEYS).index('by_providerId');
        const req = index.getAll(providerId);
        req.onsuccess = () => {
          const rows = (req.result as APIKeyRecord[]) || [];
          rows.sort((a, b) => {
            if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
            return a.createdAt - b.createdAt;
          });
          resolve(rows);
        };
        req.onerror = () => reject(new Error('Failed to load API keys for provider.'));
      } catch {
        reject(new Error('Failed to query local API keys store.'));
      }
    });
  }

  async listAllSafeKeys(): Promise<SafeAPIKeyView[]> {
    const all = await runStoreTransaction<APIKeyRecord[]>(
      AI_STORES.API_KEYS,
      'readonly',
      (store) => store.getAll()
    );
    return (all || [])
      .sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        return a.createdAt - b.createdAt;
      })
      .map(toSafeKeyView);
  }

  async addKey(input: {
    id: string;
    providerId: string;
    label: string;
    apiKey: string;
    isPrimary: boolean;
    enabled: boolean;
  }): Promise<SafeAPIKeyView> {
    const cleanKey = input.apiKey.trim();
    if (!cleanKey) {
      throw new Error('API key cannot be empty.');
    }

    const existing = await this.listKeysForProvider(input.providerId);
    const shouldBePrimary = input.isPrimary || existing.length === 0;

    if (shouldBePrimary) {
      for (const item of existing) {
        if (item.isPrimary) {
          await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) =>
            store.put({ ...item, isPrimary: false, updatedAt: Date.now() })
          );
        }
      }
    }

    const now = Date.now();
    const record: APIKeyRecord = {
      id: input.id,
      providerId: input.providerId,
      label: input.label.trim() || (shouldBePrimary ? 'Primary Key' : `Fallback Key ${existing.length + 1}`),
      apiKey: cleanKey,
      maskedKey: maskApiKey(cleanKey),
      isPrimary: shouldBePrimary,
      enabled: input.enabled,
      status: 'active',
      cooldownUntil: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) => store.put(record));
    return toSafeKeyView(record);
  }

  async updateKey(
    keyId: string,
    patch: {
      label?: string;
      newApiKey?: string;
      enabled?: boolean;
      isPrimary?: boolean;
      status?: APIKeyHealthStatus;
      cooldownUntil?: number | null;
      lastError?: string | null;
    }
  ): Promise<SafeAPIKeyView | null> {
    const existing = await runStoreTransaction<APIKeyRecord | undefined>(
      AI_STORES.API_KEYS,
      'readonly',
      (store) => store.get(keyId)
    );
    if (!existing) return null;

    if (patch.isPrimary) {
      const siblings = await this.listKeysForProvider(existing.providerId);
      for (const sib of siblings) {
        if (sib.id !== keyId && sib.isPrimary) {
          await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) =>
            store.put({ ...sib, isPrimary: false, updatedAt: Date.now() })
          );
        }
      }
    }

    const updatedSecret = patch.newApiKey?.trim() ? patch.newApiKey.trim() : existing.apiKey;
    const keyChanged = Boolean(patch.newApiKey?.trim());

    const updated: APIKeyRecord = {
      ...existing,
      label: patch.label !== undefined ? patch.label.trim() || existing.label : existing.label,
      apiKey: updatedSecret,
      maskedKey: maskApiKey(updatedSecret),
      enabled: patch.enabled !== undefined ? patch.enabled : existing.enabled,
      isPrimary: patch.isPrimary !== undefined ? patch.isPrimary : existing.isPrimary,
      status: keyChanged ? 'active' : patch.status !== undefined ? patch.status : existing.status,
      cooldownUntil: keyChanged
        ? null
        : patch.cooldownUntil !== undefined
        ? patch.cooldownUntil
        : existing.cooldownUntil,
      lastError: keyChanged
        ? null
        : patch.lastError !== undefined
        ? patch.lastError
        : existing.lastError,
      updatedAt: Date.now(),
    };

    await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) => store.put(updated));
    return toSafeKeyView(updated);
  }

  async deleteKey(keyId: string): Promise<void> {
    const existing = await runStoreTransaction<APIKeyRecord | undefined>(
      AI_STORES.API_KEYS,
      'readonly',
      (store) => store.get(keyId)
    );
    await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) => store.delete(keyId));

    // Promote first remaining key to primary if the deleted key was primary
    if (existing?.isPrimary) {
      const remaining = await this.listKeysForProvider(existing.providerId);
      if (remaining.length > 0 && !remaining.some((k) => k.isPrimary)) {
        await this.updateKey(remaining[0].id, { isPrimary: true });
      }
    }
  }

  async deleteKeysForProvider(providerId: string): Promise<void> {
    const keys = await this.listKeysForProvider(providerId);
    for (const k of keys) {
      await runStoreTransaction(AI_STORES.API_KEYS, 'readwrite', (store) => store.delete(k.id));
    }
  }
}
