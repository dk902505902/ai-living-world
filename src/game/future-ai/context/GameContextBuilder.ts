import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { DUNGEON_INTERACTABLES, DUNGEON_ROOMS } from '../../world/DungeonMapData';

export interface GroundedGameContext {
  roomId: string;
  roomName: string;
  roomSubtitle: string;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  playerState: string;
  relicsFound: number;
  totalRelics: number;
  discoveredRelicTitles: string[];
  nearbyObject: {
    title: string;
    actionLabel: string;
    activated: boolean;
  } | null;
}

const DUNGEON_LAYOUT_SUMMARY =
  'Rooms: Entrance Vestibule (south), Grand Torch Corridor (center), Alchemist\'s Cellar (west), Runic Reliquary (east), Sanctum of Awakening (north).';

/**
 * Extracts a compact, strictly grounded snapshot of the active dungeon state
 * for the AI companion. Excludes Three.js objects, coordinates noise, and secrets.
 */
export function extractGroundedGameContext(hud: EngineHudSnapshot): GroundedGameContext {
  const room = DUNGEON_ROOMS.find((r) => r.id === hud.roomId);
  const discoveredRelicTitles = hud.discoveredRelics
    .map((id) => DUNGEON_INTERACTABLES.find((item) => item.id === id)?.title)
    .filter((title): title is string => Boolean(title));

  return {
    roomId: hud.roomId,
    roomName: room?.name ?? hud.roomName,
    roomSubtitle: room?.subtitle ?? hud.roomSubtitle,
    health: Math.round(hud.health),
    maxHealth: Math.round(hud.maxHealth),
    stamina: Math.round(hud.stamina),
    maxStamina: Math.round(hud.maxStamina),
    playerState: hud.playerState,
    relicsFound: hud.relicsFound,
    totalRelics: hud.totalRelics,
    discoveredRelicTitles,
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
 * Formats the grounded game context into a minimal token-efficient block for the system prompt.
 */
export function buildCompactGameContextText(hud: EngineHudSnapshot): string {
  const ctx = extractGroundedGameContext(hud);
  const relicsText =
    ctx.discoveredRelicTitles.length > 0
      ? ctx.discoveredRelicTitles.join(', ')
      : 'None yet';
  const remainingRelics = Math.max(0, ctx.totalRelics - ctx.relicsFound);

  const nearbyLine = ctx.nearbyObject
    ? `Nearby object: ${ctx.nearbyObject.title} (${
        ctx.nearbyObject.activated ? 'already activated' : `action: ${ctx.nearbyObject.actionLabel}`
      })`
    : 'Nearby object: None in immediate reach';

  return [
    'CURRENT DUNGEON STATE:',
    `Location: ${ctx.roomName} — ${ctx.roomSubtitle} (id: ${ctx.roomId})`,
    `Player: Health ${ctx.health}/${ctx.maxHealth}, Stamina ${ctx.stamina}/${ctx.maxStamina}, Activity: ${ctx.playerState}`,
    `Relics: ${ctx.relicsFound}/${ctx.totalRelics} found (${remainingRelics} remaining). Discovered: ${relicsText}`,
    nearbyLine,
    DUNGEON_LAYOUT_SUMMARY,
  ].join('\n');
}
