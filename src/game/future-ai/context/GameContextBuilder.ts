import { EngineHudSnapshot, WorldRegionId } from '../../core/GameStateTypes';
import { DUNGEON_INTERACTABLES, DUNGEON_ROOMS } from '../../world/DungeonMapData';
import { buildVillageActionsStateLine } from '../actions/VillageActionRegistry';

export interface GroundedGameContext {
  regionId: WorldRegionId;
  regionName: string;
  isOutdoor: boolean;
  locationId: string;
  locationName: string;
  locationSubtitle: string;
  nearbyLandmarks: string[];
  dungeonExitOpen: boolean;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  playerState: string;
  relicsFound: number;
  totalRelics: number;
  discoveredRelicTitles: string[];
  worldDay: number;
  worldTime: string;
  timePhase: string;
  weatherLabel: string;
  weatherDescription: string;
  weatherIntensity: number;
  villageSummaryText: string | null;
  nearbyObject: {
    title: string;
    actionLabel: string;
    activated: boolean;
  } | null;
}

const DUNGEON_LAYOUT_SUMMARY =
  'Dungeon layout: Entrance Vestibule (south), Grand Torch Corridor (center), Alchemist\'s Cellar (west), Runic Reliquary (east), Sanctum of Awakening (north, with the Ancient Exit Door to the Whispering Forest).';

const FOREST_LAYOUT_SUMMARY =
  'Forest layout: Ancient Vault Entrance (south, returning to dungeon), Whispering Crossroads (center-south), Timber Stream Bridge (center), Elder Tree Hollow (west), Sunlit Wayshrine (east), Starlight Ruin Arch (north), and Oakridge Village Road Gate (far north, leading to Oakridge Village).';

const VILLAGE_LAYOUT_SUMMARY =
  'Oakridge Village layout: South Forest Gate (south, returning to Whispering Forest), Oakridge Town Square (center fountain), Mayor\'s Town Hall (north, Mayor Aldric), Commander Headquarters (east, Commander Lyra), Oakridge Village Warehouse (east-central resource depot), Oakridge Marketplace (west), Ironhearth Blacksmith (southwest), North Watch Gate, and beyond it the Northern Science & Aerospace Plateau (Science & Research Centre northwest, Space Research Facility northeast, Spaceship Construction & Launch Site far north).';

const SPACE_LAYOUT_SUMMARY =
  'Space layout: Low Planetary Orbit above Oakridge Prime inside the constructed Oakridge Explorer spacecraft, with a visible home planet, moon, starfield, and return-to-village option.';

function resolveDiscoveredRelicTitles(entries: string[]): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const entry of entries) {
    const matched = DUNGEON_INTERACTABLES.find((item) => item.id === entry);
    const title = matched ? matched.title : entry;
    if (title && !seen.has(title)) {
      seen.add(title);
      titles.push(title);
    }
  }
  return titles;
}

/**
 * Extracts a compact, strictly grounded snapshot of the active dungeon, forest, or village
 * along with live Day/Night time, Weather, and Village population for AETHER and Leadership NPCs.
 */
export function extractGroundedGameContext(hud: EngineHudSnapshot): GroundedGameContext {
  const dungeonRoom =
    hud.regionId === 'dungeon'
      ? DUNGEON_ROOMS.find((r) => r.id === hud.roomId)
      : undefined;

  let villageSummaryText: string | null = null;
  if (hud.villageSummary) {
    const rc = hud.villageSummary.roleCounts;
    const techCount =
      (rc.scientist ?? 0) +
      (rc.researcher ?? 0) +
      (rc.engineer ?? 0) +
      (rc.inventor ?? 0) +
      (rc.technician ?? 0);
    const techSuffix = techCount > 0 ? `, ${techCount} scientific/aerospace specialists` : '';
    villageSummaryText = `Oakridge Population: ${hud.villageSummary.activeVillagers} active citizens (${rc.farmer} farmers, ${rc.merchant} merchants, ${rc.blacksmith} blacksmith, ${rc.guard} guards, ${rc.builder} builder, ${rc.villager} ordinary villagers${techSuffix}). Mayor Aldric at ${hud.villageSummary.mayorLocation}; Commander Lyra at ${hud.villageSummary.commanderLocation}. Current activity: ${hud.villageSummary.recentActivity}.`;
  }

  return {
    regionId: hud.regionId,
    regionName: hud.regionName,
    isOutdoor: hud.isOutdoor,
    locationId: hud.roomId,
    locationName: dungeonRoom?.name ?? hud.roomName,
    locationSubtitle: dungeonRoom?.subtitle ?? hud.roomSubtitle,
    nearbyLandmarks: hud.nearbyLandmarks.slice(0, 4),
    dungeonExitOpen: hud.dungeonExitOpen,
    health: Math.round(hud.health),
    maxHealth: Math.round(hud.maxHealth),
    stamina: Math.round(hud.stamina),
    maxStamina: Math.round(hud.maxStamina),
    playerState: hud.playerState,
    relicsFound: hud.relicsFound,
    totalRelics: hud.totalRelics,
    discoveredRelicTitles: resolveDiscoveredRelicTitles(hud.discoveredRelics),
    worldDay: hud.clock?.dayCount ?? 1,
    worldTime: hud.clock?.formattedTime ?? '09:30',
    timePhase: hud.clock?.phaseLabel ?? 'Morning',
    weatherLabel: hud.weather?.label ?? 'Sunny',
    weatherDescription: hud.weather?.description ?? 'Clear sky',
    weatherIntensity: hud.weather?.intensity ?? 0,
    villageSummaryText,
    nearbyObject: hud.activePrompt
      ? {
          title: hud.activePrompt.title,
          actionLabel: hud.activePrompt.actionLabel,
          activated: hud.activePrompt.activated,
        }
      : null,
  };
}

/**
 * Formats live world state into an authoritative context block attached to the newest user turn.
 */
export function buildCompactGameContextText(hud: EngineHudSnapshot): string {
  const ctx = extractGroundedGameContext(hud);
  const relicsText =
    ctx.discoveredRelicTitles.length > 0 ? ctx.discoveredRelicTitles.join(', ') : 'None yet';
  const remainingRelics = Math.max(0, ctx.totalRelics - ctx.relicsFound);

  const nearbyLine = ctx.nearbyObject
    ? `Nearby interactive object/person: ${ctx.nearbyObject.title} (${
        ctx.nearbyObject.activated
          ? `action: ${ctx.nearbyObject.actionLabel}`
          : `available action: ${ctx.nearbyObject.actionLabel}`
      })`
    : 'Nearby interactive object/person: None in immediate reach';

  const landmarksLine =
    ctx.nearbyLandmarks.length > 0
      ? `Nearby landmarks: ${ctx.nearbyLandmarks.join(', ')}`
      : 'Nearby landmarks: None listed';

  const regionConnectionLine =
    ctx.regionId === 'space'
      ? 'Orbital status: Low Orbit above Oakridge Prime. The World Owner may return to Oakridge Village Launch Site at any time.'
      : ctx.regionId === 'village'
        ? 'Connected roads: South Forest Gate leads back to Whispering Forest; North Watch Gate leads to the Science & Aerospace Launch Plateau.'
        : ctx.regionId === 'forest'
          ? 'Connected gates: South leads back to the Ancient Dungeon; far north leads through the Village Road Gate into Oakridge Village.'
          : `Dungeon exit door (north wall of Sanctum of Awakening): ${
              ctx.dungeonExitOpen
                ? 'Open (leads outside to Whispering Forest, and beyond it north to Oakridge Village)'
                : 'Closed (can be opened from the Sanctum)'
            }`;

  const layoutSummary =
    ctx.regionId === 'space'
      ? SPACE_LAYOUT_SUMMARY
      : ctx.regionId === 'village'
        ? VILLAGE_LAYOUT_SUMMARY
        : ctx.regionId === 'forest'
          ? FOREST_LAYOUT_SUMMARY
          : DUNGEON_LAYOUT_SUMMARY;

  const lines = [
    'LIVE WORLD STATE (AUTHORITATIVE — TRUST THIS OVER EARLIER CHAT MESSAGES):',
    `Current Region: ${ctx.regionName} (${
      ctx.regionId === 'space'
        ? 'Planetary Orbit'
        : ctx.isOutdoor
          ? 'Outdoors'
          : 'Underground Dungeon'
    })`,
    `Current Room / Area: ${ctx.locationName} — ${ctx.locationSubtitle}`,
    `World Clock: Day ${ctx.worldDay}, ${ctx.worldTime} (${ctx.timePhase})`,
    `Current Weather: ${ctx.weatherLabel} (${ctx.weatherDescription}, intensity ${Math.round(ctx.weatherIntensity * 100)}%)`,
    landmarksLine,
    regionConnectionLine,
    `Player Status: Health ${ctx.health}/${ctx.maxHealth}, Stamina ${ctx.stamina}/${ctx.maxStamina}, Activity: ${ctx.playerState}`,
    `Relics: ${ctx.relicsFound}/${ctx.totalRelics} found (${remainingRelics} remaining). Discovered: ${relicsText}`,
    nearbyLine,
    layoutSummary,
  ];

  if (ctx.villageSummaryText) {
    lines.push(ctx.villageSummaryText);
  }
  if (hud.villageState || hud.villageCivilization || hud.villageEconomy || hud.techSpace) {
    lines.push(
      buildVillageActionsStateLine(
        hud.villageState,
        hud.villageCivilization,
        hud.villageEconomy,
        hud.techSpace
      )
    );
  }

  return lines.join('\n');
}
