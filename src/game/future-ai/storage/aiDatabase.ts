export const AI_DB_NAME = 'ai-living-world-ai';
export const AI_DB_VERSION = 2;

export const AI_STORES = {
  PROVIDERS: 'providers',
  API_KEYS: 'apiKeys',
  CONVERSATIONS: 'conversations',
  PREFERENCES: 'aiPreferences',
  CHARACTER_CONFIGS: 'characterConfigs',
  CHARACTER_MEMORIES: 'characterMemories',
} as const;

export type AIStoreName = (typeof AI_STORES)[keyof typeof AI_STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

export function isIndexedDBAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

export function openAIDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDBAvailable()) {
    return Promise.reject(
      new Error('IndexedDB is unavailable in this browser context. Local AI storage requires IndexedDB.')
    );
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const request = window.indexedDB.open(AI_DB_NAME, AI_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        // Preserve all Phase 2 v1 stores untouched
        if (!db.objectStoreNames.contains(AI_STORES.PROVIDERS)) {
          db.createObjectStore(AI_STORES.PROVIDERS, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(AI_STORES.API_KEYS)) {
          const keyStore = db.createObjectStore(AI_STORES.API_KEYS, { keyPath: 'id' });
          keyStore.createIndex('by_providerId', 'providerId', { unique: false });
        }

        if (!db.objectStoreNames.contains(AI_STORES.CONVERSATIONS)) {
          db.createObjectStore(AI_STORES.CONVERSATIONS, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(AI_STORES.PREFERENCES)) {
          db.createObjectStore(AI_STORES.PREFERENCES, { keyPath: 'id' });
        }

        // Phase 4 v2 stores: independent character AI configs & private memories
        if (!db.objectStoreNames.contains(AI_STORES.CHARACTER_CONFIGS)) {
          db.createObjectStore(AI_STORES.CHARACTER_CONFIGS, { keyPath: 'characterId' });
        }

        if (!db.objectStoreNames.contains(AI_STORES.CHARACTER_MEMORIES)) {
          db.createObjectStore(AI_STORES.CHARACTER_MEMORIES, { keyPath: 'characterId' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(new Error('Failed to open local IndexedDB storage for AI settings.'));
      };

      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('Local AI database upgrade was blocked by another open tab.'));
      };
    } catch {
      dbPromise = null;
      reject(new Error('IndexedDB initialization failed in this browser environment.'));
    }
  });

  return dbPromise;
}

export function runStoreTransaction<T>(
  storeName: AIStoreName,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openAIDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const req = operation(store);

          let resultValue: T;
          req.onsuccess = () => {
            resultValue = req.result;
          };
          req.onerror = () => {
            reject(new Error(`IndexedDB operation failed on store "${storeName}".`));
          };
          tx.oncomplete = () => resolve(resultValue);
          tx.onerror = () => reject(new Error(`IndexedDB transaction failed on "${storeName}".`));
          tx.onabort = () => reject(new Error(`IndexedDB transaction aborted on "${storeName}".`));
        } catch {
          reject(new Error(`Unable to access IndexedDB store "${storeName}".`));
        }
      })
  );
}

/**
 * Deletes all AI providers, API keys, conversations, AI preferences, and character
 * configs/memories from IndexedDB. Leaves game settings and world saves untouched.
 */
export async function clearAllAIData(): Promise<void> {
  const db = await openAIDatabase();
  const stores: AIStoreName[] = [
    AI_STORES.PROVIDERS,
    AI_STORES.API_KEYS,
    AI_STORES.CONVERSATIONS,
    AI_STORES.PREFERENCES,
    AI_STORES.CHARACTER_CONFIGS,
    AI_STORES.CHARACTER_MEMORIES,
  ];

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(stores, 'readwrite');
      for (const s of stores) {
        if (db.objectStoreNames.contains(s)) {
          tx.objectStore(s).clear();
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('Failed to clear local AI data from IndexedDB.'));
    } catch {
      reject(new Error('Failed to start IndexedDB cleanup transaction.'));
    }
  });
}
