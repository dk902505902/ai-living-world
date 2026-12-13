import { WorldRegionId } from '../game/core/GameStateTypes';
import { WeatherType } from '../game/world/weather/WeatherTypes';

const WORLD_SAVE_KEY_V2 = 'ai-living-world:world-save:v2';
const WORLD_SAVE_KEY_V1 = 'ai-living-world:world-save:v1';

const VALID_WEATHERS: ReadonlySet<string> = new Set([
  'sunny',
  'cloudy',
  'rain',
  'thunderstorm',
  'snow',
  'frozen',
]);

export interface SavedWorldProgress {
  version: 2;
  regionId: WorldRegionId;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  health: number;
  discoveredRelicIds: string[];
  activatedInteractableIds: string[];
  dungeonExitOpen: boolean;
  worldTimeMinutes: number;
  worldDayCount: number;
  weatherType: WeatherType;
  weatherAutoCycle: boolean;
  updatedAt: number;
}

function isValidNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function parseRegionId(val: unknown): WorldRegionId {
  if (val === 'forest' || val === 'village' || val === 'dungeon') return val;
  return 'dungeon';
}

function clampPositionForRegion(regionId: WorldRegionId, x: number, z: number): { x: number; z: number } {
  if (regionId === 'forest') {
    return {
      x: Math.max(-52, Math.min(52, x)),
      z: Math.max(-55, Math.min(26.5, z)),
    };
  }
  if (regionId === 'village') {
    return {
      x: Math.max(-42, Math.min(42, x)),
      z: Math.max(-36, Math.min(41.2, z)),
    };
  }
  return {
    x: Math.max(-15.5, Math.min(15.5, x)),
    z: Math.max(-20.2, Math.min(18.5, z)),
  };
}

/**
 * Pure parser exposed for automated tests as well as runtime loading.
 * Seamlessly upgrades Phase 3 v1 saves into v2 without data loss.
 */
export function parseWorldProgressJson(raw: string | null): SavedWorldProgress | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version !== 1 && parsed.version !== 2) return null;

    const regionId = parseRegionId(parsed.regionId);
    if (!isValidNumber(parsed.playerX) || !isValidNumber(parsed.playerZ)) {
      return null;
    }

    const clamped = clampPositionForRegion(regionId, parsed.playerX, parsed.playerZ);
    const weatherType: WeatherType =
      typeof parsed.weatherType === 'string' && VALID_WEATHERS.has(parsed.weatherType)
        ? (parsed.weatherType as WeatherType)
        : 'sunny';

    return {
      version: 2,
      regionId,
      playerX: clamped.x,
      playerZ: clamped.z,
      playerYaw: isValidNumber(parsed.playerYaw) ? parsed.playerYaw : Math.PI,
      health: isValidNumber(parsed.health) ? Math.max(1, Math.min(100, parsed.health)) : 100,
      discoveredRelicIds: Array.isArray(parsed.discoveredRelicIds)
        ? parsed.discoveredRelicIds.filter((id): id is string => typeof id === 'string')
        : [],
      activatedInteractableIds: Array.isArray(parsed.activatedInteractableIds)
        ? parsed.activatedInteractableIds.filter((id): id is string => typeof id === 'string')
        : [],
      dungeonExitOpen: Boolean(parsed.dungeonExitOpen || regionId !== 'dungeon'),
      worldTimeMinutes: isValidNumber(parsed.worldTimeMinutes)
        ? ((parsed.worldTimeMinutes % 1440) + 1440) % 1440
        : 9.5 * 60,
      worldDayCount: isValidNumber(parsed.worldDayCount)
        ? Math.max(1, Math.floor(parsed.worldDayCount))
        : 1,
      weatherType,
      weatherAutoCycle:
        typeof parsed.weatherAutoCycle === 'boolean' ? parsed.weatherAutoCycle : true,
      updatedAt: isValidNumber(parsed.updatedAt) ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Persists single-player exploration progress (current region, player position,
 * discovered relics, exit gate state, world clock, and weather) in localStorage.
 * Completely separate from IndexedDB API key storage (ai-living-world-ai).
 */
export function loadWorldProgress(): SavedWorldProgress | null {
  try {
    const rawV2 = window.localStorage.getItem(WORLD_SAVE_KEY_V2);
    if (rawV2) {
      const parsed = parseWorldProgressJson(rawV2);
      if (parsed) return parsed;
    }
    const rawV1 = window.localStorage.getItem(WORLD_SAVE_KEY_V1);
    return parseWorldProgressJson(rawV1);
  } catch {
    return null;
  }
}

export function saveWorldProgress(
  progress: Omit<SavedWorldProgress, 'version' | 'updatedAt'>
): void {
  try {
    const record: SavedWorldProgress = {
      version: 2,
      ...progress,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(WORLD_SAVE_KEY_V2, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function clearWorldProgress(): void {
  try {
    window.localStorage.removeItem(WORLD_SAVE_KEY_V2);
    window.localStorage.removeItem(WORLD_SAVE_KEY_V1);
  } catch {
    // Ignore
  }
}
