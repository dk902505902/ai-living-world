import { WorldBounds } from '../../physics/CollisionSystem';
import { InteractableDef } from '../DungeonMapData';

export interface VillageZoneInfo {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  kind:
    | 'square'
    | 'town_hall'
    | 'commander_hq'
    | 'marketplace'
    | 'blacksmith'
    | 'gathering'
    | 'west_gate'
    | 'north_gate'
    | 'residential';
}

export interface VillageBuildingDef {
  id: string;
  kind: 'town_hall' | 'commander_hq' | 'house' | 'blacksmith' | 'tavern_pavilion';
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  roofColor: number;
  wallColor: number;
}

export interface VillageWaypoint {
  id: string;
  label: string;
  zoneId: string;
  x: number;
  z: number;
}

export const VILLAGE_PLAYER_SPAWN = {
  x: -42.5,
  z: 0,
  yaw: Math.PI / 2, // Facing East (+X) down Main Street into Town Square
};

export const VILLAGE_FOREST_RETURN = {
  x: -47.4,
  z: 0,
  halfWidth: 3.4,
  triggerX: -46.3,
};

export const VILLAGE_WORLD_BOUNDS: WorldBounds = {
  minX: -47.8,
  maxX: 46.2,
  minZ: -39.2,
  maxZ: 39.2,
};

export const VILLAGE_CAMERA_BOUNDS = {
  minX: -41,
  maxX: 41,
  minZ: -34,
  maxZ: 34,
};

export const VILLAGE_ZONES: VillageZoneInfo[] = [
  {
    id: 'town_square',
    name: 'Central Town Square',
    subtitle: 'Heart of Oakhaven Village',
    x: 0,
    z: 0,
    radius: 13.5,
    kind: 'square',
  },
  {
    id: 'town_hall',
    name: "Mayor's Town Hall",
    subtitle: 'Civic Council & Administration',
    x: 0,
    z: -21,
    radius: 12.5,
    kind: 'town_hall',
  },
  {
    id: 'commander_hq',
    name: 'Commander Headquarters',
    subtitle: 'Village Watch & Garrison Yard',
    x: 24,
    z: -14,
    radius: 12.0,
    kind: 'commander_hq',
  },
  {
    id: 'marketplace',
    name: 'Oakhaven Marketplace',
    subtitle: 'Merchant Stalls & Trade Square',
    x: -18,
    z: 16,
    radius: 12.0,
    kind: 'marketplace',
  },
  {
    id: 'blacksmith',
    name: 'Blacksmith Forge',
    subtitle: 'Anvil, Hearth & Ironworks',
    x: 22,
    z: 16,
    radius: 11.5,
    kind: 'blacksmith',
  },
  {
    id: 'gathering_green',
    name: 'Village Gathering Green',
    subtitle: 'Hearth Circle & Commons',
    x: -23,
    z: -14,
    radius: 11.5,
    kind: 'gathering',
  },
  {
    id: 'west_gate',
    name: 'Western Forest Gate',
    subtitle: 'Road Back to Whispering Forest',
    x: -44,
    z: 0,
    radius: 9.0,
    kind: 'west_gate',
  },
  {
    id: 'north_gate',
    name: 'Northern Watch Gate',
    subtitle: 'Fortified Frontier Outlook',
    x: 0,
    z: -36,
    radius: 8.5,
    kind: 'north_gate',
  },
];

/** Named village navigation anchor points (used by landmarks now and NPCs/orders in Steps B-D). */
export const VILLAGE_WAYPOINTS: VillageWaypoint[] = [
  { id: 'wp_town_square', label: 'Central Town Square', zoneId: 'town_square', x: 0, z: 5.5 },
  { id: 'wp_town_hall', label: "Mayor's Town Hall", zoneId: 'town_hall', x: 0, z: -13.5 },
  { id: 'wp_commander_hq', label: 'Commander Headquarters', zoneId: 'commander_hq', x: 19, z: -6.5 },
  { id: 'wp_marketplace', label: 'Oakhaven Marketplace', zoneId: 'marketplace', x: -16, z: 12.5 },
  { id: 'wp_blacksmith', label: 'Blacksmith Forge', zoneId: 'blacksmith', x: 19, z: 12.5 },
  { id: 'wp_gathering', label: 'Village Gathering Green', zoneId: 'gathering_green', x: -20, z: -10.5 },
  { id: 'wp_west_gate', label: 'Western Forest Gate', zoneId: 'west_gate', x: -39, z: 0 },
  { id: 'wp_north_gate', label: 'Northern Watch Gate', zoneId: 'north_gate', x: 0, z: -34.5 },
];

export const VILLAGE_BUILDINGS: VillageBuildingDef[] = [
  // Grand Mayor's Town Hall (North-Center)
  {
    id: 'bldg_town_hall',
    kind: 'town_hall',
    x: 0,
    z: -23.5,
    width: 14.2,
    depth: 9.4,
    height: 6.4,
    rotationY: 0,
    roofColor: 0x7a2f2b,
    wallColor: 0xe6dcc8,
  },
  // Commander Headquarters & Watchtower (East-North)
  {
    id: 'bldg_commander_hq',
    kind: 'commander_hq',
    x: 26.5,
    z: -16.0,
    width: 11.4,
    depth: 8.6,
    height: 6.0,
    rotationY: -0.35,
    roofColor: 0x354663,
    wallColor: 0xb9c0cc,
  },
  // Blacksmith Forge Pavilion (South-East)
  {
    id: 'bldg_blacksmith',
    kind: 'blacksmith',
    x: 24.5,
    z: 18.5,
    width: 9.6,
    depth: 7.4,
    height: 4.3,
    rotationY: -0.22,
    roofColor: 0x4b423d,
    wallColor: 0xc2b6a3,
  },
  // Medieval Residential Cottages
  {
    id: 'house_nw_1',
    kind: 'house',
    x: -35.0,
    z: -21.5,
    width: 7.4,
    depth: 6.0,
    height: 4.2,
    rotationY: 0.25,
    roofColor: 0x6f432b,
    wallColor: 0xe3d7bf,
  },
  {
    id: 'house_nw_2',
    kind: 'house',
    x: -16.5,
    z: -28.5,
    width: 7.2,
    depth: 5.8,
    height: 4.1,
    rotationY: 0.08,
    roofColor: 0x5c3e30,
    wallColor: 0xdfd4bd,
  },
  {
    id: 'house_ne_1',
    kind: 'house',
    x: 17.5,
    z: -30.0,
    width: 7.2,
    depth: 5.8,
    height: 4.2,
    rotationY: -0.1,
    roofColor: 0x67412e,
    wallColor: 0xe2d9c6,
  },
  {
    id: 'house_east_1',
    kind: 'house',
    x: 37.0,
    z: -1.5,
    width: 6.8,
    depth: 6.4,
    height: 4.1,
    rotationY: -Math.PI / 2,
    roofColor: 0x744630,
    wallColor: 0xe6dac4,
  },
  {
    id: 'house_sw_1',
    kind: 'house',
    x: -35.5,
    z: 15.5,
    width: 7.4,
    depth: 6.0,
    height: 4.2,
    rotationY: 0.35,
    roofColor: 0x663f2c,
    wallColor: 0xe4d9c3,
  },
  {
    id: 'house_south_1',
    kind: 'house',
    x: -4.5,
    z: 28.5,
    width: 7.8,
    depth: 6.0,
    height: 4.3,
    rotationY: Math.PI,
    roofColor: 0x7a4830,
    wallColor: 0xe5dbc5,
  },
  {
    id: 'house_south_2',
    kind: 'house',
    x: 11.5,
    z: 28.5,
    width: 7.2,
    depth: 5.8,
    height: 4.1,
    rotationY: Math.PI - 0.12,
    roofColor: 0x593d2f,
    wallColor: 0xdfd5c1,
  },
  {
    id: 'house_se_1',
    kind: 'house',
    x: 36.5,
    z: 25.5,
    width: 7.0,
    depth: 5.8,
    height: 4.0,
    rotationY: -2.4,
    roofColor: 0x6b422d,
    wallColor: 0xe0d5bf,
  },
];

export const VILLAGE_INTERACTABLES: InteractableDef[] = [
  {
    id: 'village_west_gate_exit',
    type: 'door',
    title: 'Western Forest Gate',
    actionLabel: 'Return to Forest',
    discoveredText: 'Heading west along the road back into the Whispering Forest.',
    x: -45.8,
    z: 0,
    rotationY: Math.PI / 2,
    radius: 0.25,
    interactRange: 3.3,
    isRelic: false,
  },
  {
    id: 'village_town_hall_board',
    type: 'pedestal',
    title: 'Town Hall Charter Board',
    actionLabel: 'Read Charter',
    discoveredText:
      'Oakhaven Village Charter: Seat of the Mayor and Commander. Central Square, Marketplace, Blacksmith Forge, and Watch Garrison stand ready under the World Owner.',
    x: 0,
    z: -15.6,
    rotationY: 0,
    radius: 0.55,
    interactRange: 2.7,
    isRelic: false,
  },
  {
    id: 'village_commander_ledger',
    type: 'pedestal',
    title: 'Garrison Watch Ledger',
    actionLabel: 'Inspect Watch Log',
    discoveredText:
      'Garrison Watch Report: Western Forest Gate open for trade; Northern Watch Gate secured. Patrol stations marked at Square, West Gate, and North Gate.',
    x: 20.2,
    z: -9.8,
    rotationY: -0.35,
    radius: 0.52,
    interactRange: 2.7,
    isRelic: false,
  },
  {
    id: 'village_square_fountain',
    type: 'shrine',
    title: 'Oakhaven Founder Well',
    actionLabel: 'Inspect Monument',
    discoveredText:
      'Inscribed around the stone basin: "Raised beyond the Whispering Forest by the first settlers of AI Living World."',
    x: 0,
    z: 0,
    rotationY: 0,
    radius: 2.15,
    interactRange: 3.6,
    isRelic: false,
  },
  {
    id: 'village_smithy_anvil',
    type: 'pedestal',
    title: 'Blacksmith Forge Anvil',
    actionLabel: 'Inspect Forge',
    discoveredText:
      'The village hearth burns steady with hot coals, ready to forge tools, nails, and guard fittings for Oakhaven.',
    x: 21.8,
    z: 14.4,
    rotationY: -0.22,
    radius: 0.55,
    interactRange: 2.6,
    isRelic: false,
  },
];

/** Minimum distance from (x, z) to Oakhaven's main cobblestone roads & plaza. */
export function getDistanceToVillageRoad(x: number, z: number): number {
  const segDist = (ax: number, az: number, bx: number, bz: number): number => {
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq <= 0.0001) return Math.hypot(x - ax, z - az);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
    return Math.hypot(x - (ax + t * vx), z - (az + t * vz));
  };

  // Central circular square distance
  const squareDist = Math.max(0, Math.hypot(x, z) - 9.2);

  return Math.min(
    squareDist,
    // West Gate -> Central Square -> East Residential Lane
    segDist(-47.5, 0, 32, 0),
    // North Watch Gate -> Town Hall Courtyard -> Central Square -> South Residential Lane
    segDist(0, -39, 0, 24),
    // Branch to Commander HQ
    segDist(8, -2, 22, -10),
    // Branch to Village Gathering Green (NW)
    segDist(-8, -2, -22, -12),
    // Branch to Marketplace (SW)
    segDist(-6, 5, -18, 15),
    // Branch to Blacksmith Forge (SE)
    segDist(6, 5, 21, 15)
  );
}

/**
 * Smooth, gentle terrain elevation for Oakhaven Village (mostly level cobblestone settlement
 * with soft grassy perimeter slopes and hills outside the wooden palisade).
 */
export function getVillageTerrainHeight(x: number, z: number): number {
  // Keep entire village interior comfortably level for crisp building foundations & walking
  const radial = Math.max(Math.abs(x) - 43, Math.abs(z) - 36);
  if (radial <= 0) {
    return 0;
  }
  return Math.min(7.5, radial * radial * 0.075);
}

export function getVillageLocationInfo(x: number, z: number): {
  id: string;
  name: string;
  subtitle: string;
  nearbyLandmarks: string[];
} {
  let active = {
    id: 'oakhaven_lanes',
    name: 'Oakhaven Village Lanes',
    subtitle: 'Medieval Settlement Paths',
  };

  let bestDist = Infinity;
  const ranked: Array<{ name: string; dist: number }> = [];

  for (const zone of VILLAGE_ZONES) {
    const dist = Math.hypot(x - zone.x, z - zone.z);
    ranked.push({ name: zone.name, dist });
    if (dist <= zone.radius && dist < bestDist) {
      bestDist = dist;
      active = { id: zone.id, name: zone.name, subtitle: zone.subtitle };
    }
  }

  ranked.sort((a, b) => a.dist - b.dist);
  const nearbyLandmarks = ranked
    .filter((r) => r.dist <= 30)
    .slice(0, 3)
    .map((r) => r.name);

  return {
    ...active,
    nearbyLandmarks,
  };
}
