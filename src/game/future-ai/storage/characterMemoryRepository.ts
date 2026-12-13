import {
  CharacterMemoryCategory,
  CharacterMemoryEntry,
  CharacterMemoryRecord,
  LeadershipCharacterId,
} from '../types/LeadershipAITypes';
import { AI_STORES, runStoreTransaction } from './aiDatabase';

const MAX_MEMORY_ENTRIES = 28;

function makeMemoryId(): string {
  return `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Stores strictly private, per-character memory records in IndexedDB.
 * Mayor Aldric's memory is isolated from Commander Lyra's memory and from AETHER's chat.
 */
export class CharacterMemoryRepository {
  async getMemory(characterId: LeadershipCharacterId): Promise<CharacterMemoryRecord> {
    const existing = await runStoreTransaction<CharacterMemoryRecord | undefined>(
      AI_STORES.CHARACTER_MEMORIES,
      'readonly',
      (store) => store.get(characterId)
    );
    if (existing && Array.isArray(existing.entries)) {
      return existing;
    }
    return {
      characterId,
      entries: [],
      updatedAt: Date.now(),
    };
  }

  async appendMemory(
    characterId: LeadershipCharacterId,
    input: {
      category: CharacterMemoryCategory;
      summary: string;
      day: number;
      time: string;
    }
  ): Promise<CharacterMemoryRecord> {
    const cleaned = input.summary.replace(/\s+/g, ' ').trim().slice(0, 180);
    const current = await this.getMemory(characterId);
    if (!cleaned) return current;

    const entry: CharacterMemoryEntry = {
      id: makeMemoryId(),
      category: input.category,
      summary: cleaned,
      day: input.day,
      time: input.time,
      timestamp: Date.now(),
    };

    const nextEntries = [...current.entries, entry].slice(-MAX_MEMORY_ENTRIES);
    const updated: CharacterMemoryRecord = {
      characterId,
      entries: nextEntries,
      updatedAt: Date.now(),
    };

    await runStoreTransaction(AI_STORES.CHARACTER_MEMORIES, 'readwrite', (store) =>
      store.put(updated)
    );
    return updated;
  }

  async clearMemory(characterId: LeadershipCharacterId): Promise<CharacterMemoryRecord> {
    const empty: CharacterMemoryRecord = {
      characterId,
      entries: [],
      updatedAt: Date.now(),
    };
    await runStoreTransaction(AI_STORES.CHARACTER_MEMORIES, 'readwrite', (store) =>
      store.put(empty)
    );
    return empty;
  }
}
