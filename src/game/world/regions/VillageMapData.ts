import { WorldBounds } from '../../physics/CollisionSystem';
import { InteractableDef } from '../DungeonMapData';

export interface VillageLandmarkInfo {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  kind: 'square' | 'town_hall' | 'commander_hq' | 'market' | 'blacksmith' | 'gate' | 'gathering';
}

export interface VillageBuildingDef {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  wallHeight: number;
  roofHeight: number;
  rotationY: number;
  style: 'town_hall' | 'commander_hq' | 'house' | 'blacksmith';
  roofColor: number;
  wallTint: number;
}

export interface VillagerStation {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
}

export const VILLAGE_PLAYER_SPAWN = { x: 0, z: 38.0, yaw: Math.PI };

export const VILLAGE_SOUTH_GATE = {
  x: 0,
  z: 43.2,
  width: 5.2,
  triggerZ: 42.1,
};

export const VILLAGE_WORLD_BOUNDS: WorldBounds = {
  minX: -44,
  maxX: 44,
  minZ: -38,
  maxZ: 43.6,
};

export const VILLAGE_CAMERA_BOUNDS = {
  minX: -39,
  maxX: 39,
  minZ: -33,
  maxZ: 39,
};

export const VILLAGE_LANDMARKS: VillageLandmarkInfo[] = [
  {
    id: 'town_square',
    name: 'Oakridge Town Square',
    subtitle: 'Heart of the Living Settlement',
    x: 0,
    z: 4,
    radius: 12.5,
    kind: 'square',
  },
  {
    id: 'town_hall',
    name: "Mayor's Town Hall",
    subtitle: 'Civic Hall of Administration',
    x: 0,
    z: -16,
    radius: 11.5,
    kind: 'town_hall',
  },
  {
    id: 'commander_hq',
    name: 'Commander Headquarters',
    subtitle: 'Village Garrison & Defense Post',
    x: 22,
    z: -3,
    radius: 11.0,
    kind: 'commander_hq',
  },
  {
    id: 'marketplace',
    name: 'Oakridge Marketplace',
    subtitle: 'Merchant Stalls & Trade Square',
    x: -20,
    z: -1,
    radius: 11.5,
    kind: 'market',
  },
  {
    id: 'blacksmith',
    name: 'Ironhearth Blacksmith',
    subtitle: 'Village Forge & Anvil',
    x: -20,
    z: 18,
    radius: 9.5,
    kind: 'blacksmith',
  },
  {
    id: 'gathering_green',
    name: 'East Gathering Hearth',
    subtitle: 'Village Well & Rest Benches',
    x: 18,
    z: 18,
    radius: 9.5,
    kind: 'gathering',
  },
  {
    id: 'south_gate',
    name: 'South Forest Gate',
    subtitle: 'Road South to Whispering Forest',
    x: 0,
    z: 41,
    radius: 8.5,
    kind: 'gate',
  },
  {
    id: 'north_gate',
    name: 'North Watch Gate',
    subtitle: 'Northern Perimeter Watchtower',
    x: 0,
    z: -35,
    radius: 8.5,
    kind: 'gate',
  },
];

export const VILLAGE_BUILDINGS: VillageBuildingDef[] = [
  // Grand Mayor's Town Hall (North of Square)
  {
    id: 'bldg_town_hall',
    name: "Mayor's Town Hall",
    x: 0,
    z: -21.5,
    width: 15.5,
    depth: 10.5,
    wallHeight: 6.2,
    roofHeight: 4.4,
    rotationY: 0,
    style: 'town_hall',
    roofColor: 0x3b4d6b,
    wallTint: 0xe6dcc8,
  },
  // Fortified Commander Headquarters (East of Square)
  {
    id: 'bldg_commander_hq',
    name: 'Commander Headquarters',
    x: 25.5,
    z: -4.0,
    width: 11.5,
    depth: 10.5,
    wallHeight: 5.8,
    roofHeight: 1.4,
    rotationY: -Math.PI / 2,
    style: 'commander_hq',
    roofColor: 0x5c2d35,
    wallTint: 0xbfc4cf,
  },
  // Blacksmith Forge (Southwest)
  {
    id: 'bldg_blacksmith',
    name: 'Ironhearth Blacksmith',
    x: -24.5,
    z: 18.5,
    width: 9.0,
    depth: 7.2,
    wallHeight: 4.0,
    roofHeight: 2.8,
    rotationY: Math.PI / 2,
    style: 'blacksmith',
    roofColor: 0x4b3f3c,
    wallTint: 0xc9bfb2,
  },
  // Medieval Half-Timbered Houses framing the settlement
  {
    id: 'house_nw',
    name: 'North-West Cottage',
    x: -24.0,
    z: -21.0,
    width: 8.0,
    depth: 6.6,
    wallHeight: 3.9,
    roofHeight: 3.0,
    rotationY: 0.25,
    style: 'house',
    roofColor: 0x7c3e32,
    wallTint: 0xebe2d0,
  },
  {
    id: 'house_ne',
    name: 'North-East Cottage',
    x: 24.0,
    z: -21.0,
    width: 8.2,
    depth: 6.6,
    wallHeight: 4.0,
    roofHeight: 3.1,
    rotationY: -0.25,
    style: 'house',
    roofColor: 0x6e4736,
    wallTint: 0xe7dec9,
  },
  {
    id: 'house_sw',
    name: 'South-West Homestead',
    x: -17.5,
    z: 32.0,
    width: 7.8,
    depth: 6.2,
    wallHeight: 3.7,
    roofHeight: 2.9,
    rotationY: 0.12,
    style: 'house',
    roofColor: 0x5e4a3d,
    wallTint: 0xe4dac6,
  },
  {
    id: 'house_se',
    name: 'South-East Homestead',
    x: 18.0,
    z: 32.0,
    width: 7.8,
    depth: 6.2,
    wallHeight: 3.8,
    roofHeight: 2.9,
    rotationY: -0.15,
    style: 'house',
    roofColor: 0x764335,
    wallTint: 0xe9e0cc,
  },
  {
    id: 'house_east_mid',
    name: 'Guard Quarters Cottage',
    x: 32.5,
    z: 14.5,
    width: 7.4,
    depth: 6.4,
    wallHeight: 3.8,
    roofHeight: 2.9,
    rotationY: -Math.PI / 2,
    style: 'house',
    roofColor: 0x51465c,
    wallTint: 0xe2d9c6,
  },
  {
    id: 'house_west_mid',
    name: 'Merchant Residence',
    x: -33.0,
    z: -6.5,
    width: 7.4,
    depth: 6.2,
    wallHeight: 3.8,
    roofHeight: 2.9,
    rotationY: Math.PI / 2,
    style: 'house',
    roofColor: 0x6e4234,
    wallTint: 0xe8dfd0,
  },
];

export const VILLAGE_INTERACTABLES: InteractableDef[] = [
  {
    id: 'village_south_gate',
    type: 'door',
    title: 'South Forest Gate',
    actionLabel: 'Return to Forest',
    discoveredText: 'Leaving Oakridge Village south along the road back into Whispering Forest.',
    x: 0,
    z: 41.2,
    rotationY: Math.PI,
    radius: 0.25,
    interactRange: 3.2,
    isRelic: false,
  },
  {
    id: 'village_notice_board',
    type: 'pedestal',
    title: 'Oakridge Village Charter',
    actionLabel: 'Read Charter',
    discoveredText: 'Oakridge Settlement Charter: Mayor Aldric governs civic affairs at Town Hall; Commander Lyra commands the garrison at Headquarters. Both answer to the World Owner.',
    x: -5.5,
    z: -9.8,
    rotationY: 0.35,
    radius: 0.55,
    interactRange: 2.6,
    isRelic: false,
  },
];

export const VILLAGER_STATIONS: Record<string, VillagerStation> = {
  town_square: { id: 'town_square', label: 'Town Square', x: -3.6, z: 7.2, facingYaw: 0.8 },
  marketplace_west: { id: 'marketplace_west', label: 'Marketplace', x: -16.5, z: -2.0, facingYaw: 1.5 },
  marketplace_south: { id: 'marketplace_south', label: 'Market Stall', x: -17.0, z: 3.5, facingYaw: 1.3 },
  blacksmith_forge: { id: 'blacksmith_forge', label: 'Blacksmith Forge', x: -18.2, z: 18.0, facingYaw: -1.5 },
  town_hall_steps: { id: 'town_hall_steps', label: 'Town Hall Plaza', x: 4.5, z: -12.2, facingYaw: 0 },
  commander_post: { id: 'commander_post', label: 'Commander HQ', x: 16.2, z: -6.5, facingYaw: -1.5 },
  north_gate_watch: { id: 'north_gate_watch', label: 'North Gate Watch', x: -3.2, z: -33.0, facingYaw: 0 },
  south_gate_watch: { id: 'south_gate_watch', label: 'South Gate Watch', x: 3.6, z: 35.5, facingYaw: Math.PI },
  gathering_well: { id: 'gathering_well', label: 'Gathering Well', x: 16.0, z: 18.2, facingYaw: -0.9 },
  farm_plot: { id: 'farm_plot', label: 'Village Garden', x: -12.0, z: 26.5, facingYaw: 0.5 },
  builder_yard: { id: 'builder_yard', label: 'Timber Yard', x: 13.5, z: -18.5, facingYaw: -0.7 },
};

export const MAYOR_HOME_POS = { x: -1.6, z: -12.2, yaw: 0 };
export const COMMANDER_HOME_POS = { x: 15.2, z: -3.5, yaw: -Math.PI / 2 };

export function getVillageLocationInfo(x: number, z: number): {
  id: string;
  name: string;
  subtitle: string;
  nearbyLandmarks: string[];
} {
  let active = {
    id: 'village_lane',
    name: 'Oakridge Village',
    subtitle: 'Medieval Settlement Lanes',
  };
  let bestDist = Infinity;
  const ranked: Array<{ name: string; dist: number }> = [];

  for (const lm of VILLAGE_LANDMARKS) {
    const dist = Math.hypot(x - lm.x, z - lm.z);
    ranked.push({ name: lm.name, dist });
    if (dist <= lm.radius && dist < bestDist) {
      bestDist = dist;
      active = { id: lm.id, name: lm.name, subtitle: lm.subtitle };
    }
  }

  ranked.sort((a, b) => a.dist - b.dist);
  return {
    ...active,
    nearbyLandmarks: ranked
      .filter((r) => r.dist <= 30)
      .slice(0, 3)
      .map((r) => r.name),
  };
}
