import { WorldRegionId } from '../game/core/GameStateTypes';
import {
  DEFAULT_VILLAGE_RESOURCES,
  SavedCivilizationState,
} from '../game/future-civilization/VillageCivilizationTypes';
import {
  DEFAULT_VILLAGE_DYNAMIC_STATE,
  VILLAGE_EXPANSION_PLOTS,
  VillageDynamicState,
  VillageGuardPost,
} from '../game/world/regions/VillageMapData';
import { ALL_WEATHER_TYPES, WeatherType } from '../game/world/weather/WeatherTypes';

export interface SavedWorldProgress {
  version: 3;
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
  villageState: VillageDynamicState;
  civilizationState?: SavedCivilizationState;
  savedAt: number;
}

const WORLD_SAVE_KEY_V3 = 'ai-living-world:world-save:v3';
const WORLD_SAVE_KEY_V2 = 'ai-living-world:world-save:v2';
const WORLD_SAVE_KEY_V1 = 'ai-living-world:world-save:v1';

const VALID_WEATHERS: WeatherType[] = ALL_WEATHER_TYPES;

const VALID_GUARD_POSTS: VillageGuardPost[] = [
  'standard',
  'north_gate',
  'south_gate',
  'town_square',
];

function sanitizeVillageState(raw: unknown): VillageDynamicState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_VILLAGE_DYNAMIC_STATE };
  }
  const obj = raw as Record<string, unknown>;
  const maxHouses = VILLAGE_EXPANSION_PLOTS.length;
  const builtHouses =
    typeof obj.builtHouses === 'number' && Number.isFinite(obj.builtHouses)
      ? Math.max(0, Math.min(maxHouses, Math.floor(obj.builtHouses)))
      : 0;
  const guardPost: VillageGuardPost =
    typeof obj.guardPost === 'string' && VALID_GUARD_POSTS.includes(obj.guardPost as VillageGuardPost)
      ? (obj.guardPost as VillageGuardPost)
      : 'standard';
  return {
    builtHouses,
    marketplaceUpgraded: Boolean(obj.marketplaceUpgraded),
    guardPost,
    stormWatchActive: Boolean(obj.stormWatchActive),
  };
}

function clampMetric(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(0, Math.min(100, Math.round(val)));
  }
  return fallback;
}

function sanitizeCivilizationState(raw: unknown): SavedCivilizationState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const resRaw =
    obj.resources && typeof obj.resources === 'object'
      ? (obj.resources as Record<string, unknown>)
      : {};

  return {
    resources: {
      foodStores: clampMetric(resRaw.foodStores, DEFAULT_VILLAGE_RESOURCES.foodStores),
      timberStock: clampMetric(resRaw.timberStock, DEFAULT_VILLAGE_RESOURCES.timberStock),
      tradeProsperity: clampMetric(
        resRaw.tradeProsperity,
        DEFAULT_VILLAGE_RESOURCES.tradeProsperity
      ),
      securityRating: clampMetric(resRaw.securityRating, DEFAULT_VILLAGE_RESOURCES.securityRating),
      morale: clampMetric(resRaw.morale, DEFAULT_VILLAGE_RESOURCES.morale),
    },
    harvestBoostActive: Boolean(obj.harvestBoostActive),
    tradeEventActive: Boolean(obj.tradeEventActive),
    tasks: Array.isArray(obj.tasks) ? obj.tasks.slice(-24) : [],
    decisions: Array.isArray(obj.decisions) ? obj.decisions.slice(-24) : [],
    villagers: Array.isArray(obj.villagers) ? obj.villagers.slice(0, 20) : [],
  };
}

/**
 * Pure parser for world progress JSON (v1, v2, and v3) — easily unit-tested without browser storage.
 * Gracefully upgrades v1/v2 saves without erasing any existing player or village data.
 * Never touches IndexedDB AI API-key storage.
 */
export function parseWorldProgressJson(raw: string | null): SavedWorldProgress | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Omit<Partial<SavedWorldProgress>, 'version'> & {
      version?: number;
    };
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== 3)) {
      return null;
    }

    const regionId: WorldRegionId =
      parsed.regionId === 'forest'
        ? 'forest'
        : parsed.regionId === 'village'
          ? 'village'
          : 'dungeon';

    const weatherType: WeatherType =
      parsed.weatherType && VALID_WEATHERS.includes(parsed.weatherType)
        ? parsed.weatherType
        : 'sunny';

    return {
      version: 3,
      regionId,
      playerX: typeof parsed.playerX === 'number' && Number.isFinite(parsed.playerX) ? parsed.playerX : 0,
      playerZ: typeof parsed.playerZ === 'number' && Number.isFinite(parsed.playerZ) ? parsed.playerZ : 15,
      playerYaw:
        typeof parsed.playerYaw === 'number' && Number.isFinite(parsed.playerYaw)
          ? parsed.playerYaw
          : Math.PI,
      health:
        typeof parsed.health === 'number' && Number.isFinite(parsed.health)
          ? Math.max(10, Math.min(100, parsed.health))
          : 100,
      discoveredRelicIds: Array.isArray(parsed.discoveredRelicIds)
        ? parsed.discoveredRelicIds.filter((id): id is string => typeof id === 'string')
        : [],
      activatedInteractableIds: Array.isArray(parsed.activatedInteractableIds)
        ? parsed.activatedInteractableIds.filter((id): id is string => typeof id === 'string')
        : [],
      dungeonExitOpen: Boolean(parsed.dungeonExitOpen),
      worldTimeMinutes:
        typeof parsed.worldTimeMinutes === 'number' && Number.isFinite(parsed.worldTimeMinutes)
          ? ((parsed.worldTimeMinutes % 1440) + 1440) % 1440
          : 18.75 * 60,
      worldDayCount:
        typeof parsed.worldDayCount === 'number' && Number.isFinite(parsed.worldDayCount)
          ? Math.max(1, Math.floor(parsed.worldDayCount))
          : 1,
      weatherType,
      weatherAutoCycle:
        typeof parsed.weatherAutoCycle === 'boolean' ? parsed.weatherAutoCycle : true,
      villageState: sanitizeVillageState(parsed.villageState),
      civilizationState: sanitizeCivilizationState(parsed.civilizationState),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadWorldProgress(): SavedWorldProgress | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const rawV3 = window.localStorage.getItem(WORLD_SAVE_KEY_V3);
    if (rawV3) return parseWorldProgressJson(rawV3);
    const rawV2 = window.localStorage.getItem(WORLD_SAVE_KEY_V2);
    if (rawV2) return parseWorldProgressJson(rawV2);
    const rawV1 = window.localStorage.getItem(WORLD_SAVE_KEY_V1);
    return parseWorldProgressJson(rawV1);
  } catch {
    return null;
  }
}

export function saveWorldProgress(data: Omit<SavedWorldProgress, 'version' | 'savedAt'>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: SavedWorldProgress = {
      version: 3,
      ...data,
      villageState: sanitizeVillageState(data.villageState),
      civilizationState: sanitizeCivilizationState(data.civilizationState),
      savedAt: Date.now(),
    };
    window.localStorage.setItem(WORLD_SAVE_KEY_V3, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function clearWorldProgress(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(WORLD_SAVE_KEY_V3);
    window.localStorage.removeItem(WORLD_SAVE_KEY_V2);
    window.localStorage.removeItem(WORLD_SAVE_KEY_V1);
  } catch {
    // Ignore
  }
}
