import { WorldBounds } from '../../physics/CollisionSystem';
import { InteractableDef } from '../DungeonMapData';

export type VillageGuardPost =
  | 'standard'
  | 'north_gate'
  | 'south_gate'
  | 'town_square'
  | 'research_centre'
  | 'launch_site';

export interface VillageDynamicState {
  builtHouses: number;
  marketplaceUpgraded: boolean;
  workshopBuilt: boolean;
  storageAnnexBuilt: boolean;
  guardPost: VillageGuardPost;
  stormWatchActive: boolean;
  scienceCentreBuilt?: boolean;
  scienceCentreExpanded?: boolean;
  spaceFacilityBuilt?: boolean;
  researchSecurityActive?: boolean;
  launchSiteSecured?: boolean;
  spaceshipStage?: number;
}

export const DEFAULT_VILLAGE_DYNAMIC_STATE: VillageDynamicState = {
  builtHouses: 0,
  marketplaceUpgraded: false,
  workshopBuilt: false,
  storageAnnexBuilt: false,
  guardPost: 'standard',
  stormWatchActive: false,
  scienceCentreBuilt: false,
  scienceCentreExpanded: false,
  spaceFacilityBuilt: false,
  researchSecurityActive: false,
  launchSiteSecured: false,
  spaceshipStage: 0,
};

export interface VillageLandmarkInfo {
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
    | 'market'
    | 'blacksmith'
    | 'warehouse'
    | 'gate'
    | 'gathering'
    | 'science'
    | 'spaceport';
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
  minZ: -78,
  maxZ: 43.6,
};

export const VILLAGE_CAMERA_BOUNDS = {
  minX: -39,
  maxX: 39,
  minZ: -74,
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
    z: -15,
    radius: 11.5,
    kind: 'town_hall',
  },
  {
    id: 'commander_hq',
    name: 'Commander Headquarters',
    subtitle: 'Village Garrison & Defense Post',
    x: 20,
    z: -3,
    radius: 11.5,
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
    id: 'warehouse',
    name: 'Oakridge Village Warehouse',
    subtitle: 'Central Resource Depot & Granary',
    x: 21.5,
    z: 9.2,
    radius: 8.5,
    kind: 'warehouse',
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
    subtitle: 'Gateway to the Northern Science & Aerospace Plateau',
    x: 0,
    z: -35,
    radius: 8.5,
    kind: 'gate',
  },
  {
    id: 'science_centre',
    name: 'Science & Research Centre',
    subtitle: 'Oakridge Laboratories & Discovery Observatory',
    x: -16.5,
    z: -47.0,
    radius: 11.5,
    kind: 'science',
  },
  {
    id: 'space_facility',
    name: 'Space Research Facility',
    subtitle: 'Aerospace Design Bay & Advanced Manufacturing Hangar',
    x: 16.5,
    z: -47.0,
    radius: 11.5,
    kind: 'science',
  },
  {
    id: 'launch_site',
    name: 'Oakridge Spaceship Launch Site',
    subtitle: '8-Stage Spacecraft Construction & Orbital Launch Pad',
    x: 0,
    z: -65.5,
    radius: 15.0,
    kind: 'spaceport',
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
    wallHeight: 6.4,
    roofHeight: 4.8,
    rotationY: 0,
    style: 'town_hall',
    roofColor: 0x2c476b,
    wallTint: 0xefe6d3,
  },
  // Fortified Commander Headquarters (East of Square)
  {
    id: 'bldg_commander_hq',
    name: 'Commander Headquarters',
    x: 25.5,
    z: -4.0,
    width: 11.5,
    depth: 10.5,
    wallHeight: 6.0,
    roofHeight: 1.6,
    rotationY: -Math.PI / 2,
    style: 'commander_hq',
    roofColor: 0x7b2832,
    wallTint: 0xc8ced8,
  },
  // Blacksmith Forge (Southwest)
  {
    id: 'bldg_blacksmith',
    name: 'Ironhearth Blacksmith',
    x: -24.5,
    z: 18.5,
    width: 9.0,
    depth: 7.2,
    wallHeight: 4.1,
    roofHeight: 2.9,
    rotationY: Math.PI / 2,
    style: 'blacksmith',
    roofColor: 0x4b3d39,
    wallTint: 0xd3c8b9,
  },
  // Medieval Half-Timbered Houses framing the settlement
  {
    id: 'house_nw',
    name: 'North-West Cottage',
    x: -24.0,
    z: -21.0,
    width: 8.0,
    depth: 6.6,
    wallHeight: 4.0,
    roofHeight: 3.1,
    rotationY: 0.22,
    style: 'house',
    roofColor: 0x8c3f30,
    wallTint: 0xf2e9d6,
  },
  {
    id: 'house_ne',
    name: 'North-East Cottage',
    x: 24.0,
    z: -21.0,
    width: 8.2,
    depth: 6.6,
    wallHeight: 4.1,
    roofHeight: 3.2,
    rotationY: -0.22,
    style: 'house',
    roofColor: 0x7a4834,
    wallTint: 0xede3cf,
  },
  {
    id: 'house_sw',
    name: 'South-West Homestead',
    x: -17.5,
    z: 32.0,
    width: 7.8,
    depth: 6.2,
    wallHeight: 3.8,
    roofHeight: 2.9,
    rotationY: 0.12,
    style: 'house',
    roofColor: 0x6b4d3b,
    wallTint: 0xebe0cb,
  },
  {
    id: 'house_se',
    name: 'South-East Homestead',
    x: 18.0,
    z: 32.0,
    width: 7.8,
    depth: 6.2,
    wallHeight: 3.9,
    roofHeight: 2.9,
    rotationY: -0.14,
    style: 'house',
    roofColor: 0x854635,
    wallTint: 0xf0e7d4,
  },
  {
    id: 'house_east_mid',
    name: 'Guard Quarters Cottage',
    x: 32.5,
    z: 14.5,
    width: 7.4,
    depth: 6.4,
    wallHeight: 3.9,
    roofHeight: 2.9,
    rotationY: -Math.PI / 2,
    style: 'house',
    roofColor: 0x524b69,
    wallTint: 0xe9e0cd,
  },
  {
    id: 'house_west_mid',
    name: 'Merchant Residence',
    x: -33.0,
    z: -6.5,
    width: 7.4,
    depth: 6.2,
    wallHeight: 3.9,
    roofHeight: 2.9,
    rotationY: Math.PI / 2,
    style: 'house',
    roofColor: 0x7c4534,
    wallTint: 0xefe6d5,
  },
];

/**
 * Designated open meadow plots for World Owner-approved village housing expansion (up to 5 real 3D cottages).
 * Carefully positioned away from roads, Town Square, Mayor Aldric, Commander Lyra, and existing structures.
 */
export const VILLAGE_EXPANSION_PLOTS: VillageBuildingDef[] = [
  {
    id: 'expansion_house_1',
    name: 'North Meadow Cottage',
    x: -13.5,
    z: -29.5,
    width: 6.8,
    depth: 5.6,
    wallHeight: 3.7,
    roofHeight: 2.8,
    rotationY: 0.1,
    style: 'house',
    roofColor: 0x8e4733,
    wallTint: 0xf4ebd9,
  },
  {
    id: 'expansion_house_2',
    name: 'East Terrace Cottage',
    x: 14.0,
    z: -29.5,
    width: 6.8,
    depth: 5.6,
    wallHeight: 3.7,
    roofHeight: 2.8,
    rotationY: -0.1,
    style: 'house',
    roofColor: 0x455a75,
    wallTint: 0xf1e8d6,
  },
  {
    id: 'expansion_house_3',
    name: 'West Orchard Cottage',
    x: -33.0,
    z: 6.5,
    width: 6.8,
    depth: 5.6,
    wallHeight: 3.7,
    roofHeight: 2.8,
    rotationY: Math.PI / 2,
    style: 'house',
    roofColor: 0x784836,
    wallTint: 0xefe5d2,
  },
  {
    id: 'expansion_house_4',
    name: 'South-East Garden Cottage',
    x: 31.5,
    z: 27.0,
    width: 6.8,
    depth: 5.6,
    wallHeight: 3.7,
    roofHeight: 2.8,
    rotationY: -Math.PI / 2.3,
    style: 'house',
    roofColor: 0x5c4c6b,
    wallTint: 0xf3ead7,
  },
  {
    id: 'expansion_house_5',
    name: 'South-West Grove Cottage',
    x: -31.5,
    z: 29.5,
    width: 6.8,
    depth: 5.6,
    wallHeight: 3.7,
    roofHeight: 2.8,
    rotationY: Math.PI / 2.3,
    style: 'house',
    roofColor: 0x864234,
    wallTint: 0xf0e7d5,
  },
];

/**
 * Phase 7 Economic Buildings:
 * - Always-visible Oakridge Village Warehouse (east side, clear of Commander HQ, terraces & cottages)
 * - World Owner-constructible Oakridge Craft Workshop (west side between Marketplace & Blacksmith)
 * - World Owner-constructible Warehouse Storage Annex (southeast expansion depot)
 */
export const VILLAGE_WAREHOUSE_DEF: VillageBuildingDef = {
  id: 'bldg_village_warehouse',
  name: 'Oakridge Village Warehouse',
  x: 22.5,
  z: 9.2,
  width: 7.2,
  depth: 5.4,
  wallHeight: 4.2,
  roofHeight: 2.9,
  rotationY: -Math.PI / 2,
  style: 'blacksmith',
  roofColor: 0x5c3e2e,
  wallTint: 0xe6d7be,
};

export const VILLAGE_WORKSHOP_DEF: VillageBuildingDef = {
  id: 'bldg_craft_workshop',
  name: 'Oakridge Craft Workshop',
  x: -26.5,
  z: 10.2,
  width: 6.4,
  depth: 5.0,
  wallHeight: 3.9,
  roofHeight: 2.7,
  rotationY: Math.PI / 2,
  style: 'blacksmith',
  roofColor: 0x6d3b2f,
  wallTint: 0xeadec8,
};

export const VILLAGE_STORAGE_ANNEX_DEF: VillageBuildingDef = {
  id: 'bldg_storage_annex',
  name: 'Warehouse Storage Annex',
  x: 22.5,
  z: 22.8,
  width: 6.2,
  depth: 4.8,
  wallHeight: 3.8,
  roofHeight: 2.6,
  rotationY: -Math.PI / 2,
  style: 'house',
  roofColor: 0x4b586e,
  wallTint: 0xe8dec9,
};

/**
 * Phase 8 & 9 Northern Science & Aerospace Plateau structures (north of North Watch Gate).
 */
export const VILLAGE_SCIENCE_CENTRE_DEF = {
  id: 'bldg_science_centre',
  name: 'Oakridge Science & Research Centre',
  x: -16.5,
  z: -47.0,
  width: 11.4,
  depth: 9.2,
  entryX: -9.4,
  entryZ: -47.0,
};

export const VILLAGE_SPACE_FACILITY_DEF = {
  id: 'bldg_space_facility',
  name: 'Oakridge Space Research Facility',
  x: 16.5,
  z: -47.0,
  width: 11.8,
  depth: 9.4,
  entryX: 9.4,
  entryZ: -47.0,
};

export const VILLAGE_LAUNCH_PAD_DEF = {
  id: 'bldg_launch_pad',
  name: 'Oakridge Spaceship Launch Site',
  x: 0,
  z: -65.5,
  radius: 8.8,
  consoleX: 0,
  consoleZ: -54.0,
};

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
    discoveredText:
      'Oakridge Settlement Charter: Mayor Aldric governs civic affairs north at Town Hall; Commander Lyra commands the garrison east at Headquarters. Both answer to the World Owner.',
    x: -5.8,
    z: -8.6,
    rotationY: 0.35,
    radius: 0.55,
    interactRange: 2.8,
    isRelic: false,
  },
  {
    id: 'village_warehouse_door',
    type: 'chest',
    title: 'Oakridge Village Warehouse',
    actionLabel: 'Inspect Warehouse',
    discoveredText:
      'Opening the Oakridge Village Warehouse ledger to inspect stored raw materials, food reserves, crafted goods, and recent citizen deliveries.',
    x: 18.6,
    z: 9.2,
    rotationY: -Math.PI / 2,
    radius: 0.55,
    interactRange: 3.4,
    isRelic: false,
  },
  {
    id: 'village_marketplace_board',
    type: 'pedestal',
    title: 'Marketplace Trade Board',
    actionLabel: 'Open Market',
    discoveredText:
      'Inspecting Oakridge Marketplace merchant stalls, dynamic supply-and-demand prices, and live trading ledgers.',
    x: -17.6,
    z: -1.0,
    rotationY: Math.PI / 2,
    radius: 0.48,
    interactRange: 3.4,
    isRelic: false,
  },
  {
    id: 'village_science_console',
    type: 'pedestal',
    title: 'Science & Research Terminal',
    actionLabel: 'Open Research',
    discoveredText:
      'Inspect Oakridge’s 5-domain Technology Tree, Research Point generation, and active scientific projects.',
    x: -9.2,
    z: -45.2,
    rotationY: Math.PI / 2,
    radius: 0.55,
    interactRange: 3.5,
    isRelic: false,
  },
  {
    id: 'village_space_console',
    type: 'pedestal',
    title: 'Space Research & Manufacturing Console',
    actionLabel: 'Manufacture',
    discoveredText:
      'Manage advanced component manufacturing and coordinate aerospace engineering.',
    x: 9.2,
    z: -45.2,
    rotationY: -Math.PI / 2,
    radius: 0.55,
    interactRange: 3.5,
    isRelic: false,
  },
  {
    id: 'village_launch_console',
    type: 'pedestal',
    title: 'Spaceship Launch Control Console',
    actionLabel: 'Spaceport',
    discoveredText:
      'Oversee 8-stage spaceship assembly, run the Final Launch Inspection, and authorize orbital launch.',
    x: 0,
    z: -54.0,
    rotationY: 0,
    radius: 0.65,
    interactRange: 3.8,
    isRelic: false,
  },
];

export const VILLAGER_STATIONS: Record<string, VillagerStation> = {
  town_square: { id: 'town_square', label: 'Town Square', x: -3.6, z: 7.4, facingYaw: 0.8 },
  town_square_east: { id: 'town_square_east', label: 'Town Square East', x: 4.6, z: 6.2, facingYaw: -0.9 },
  marketplace_west: { id: 'marketplace_west', label: 'Marketplace', x: -16.5, z: -2.0, facingYaw: 1.5 },
  marketplace_south: { id: 'marketplace_south', label: 'Market Stall', x: -17.0, z: 3.5, facingYaw: 1.3 },
  blacksmith_forge: { id: 'blacksmith_forge', label: 'Blacksmith Forge', x: -18.2, z: 18.0, facingYaw: -1.5 },
  town_hall_steps: { id: 'town_hall_steps', label: 'Town Hall Plaza', x: 4.8, z: -11.5, facingYaw: 0 },
  commander_post: { id: 'commander_post', label: 'Commander HQ', x: 16.5, z: -7.2, facingYaw: -1.5 },
  north_gate_watch: { id: 'north_gate_watch', label: 'North Gate Watch', x: -3.0, z: -32.2, facingYaw: 0 },
  north_gate_east: { id: 'north_gate_east', label: 'North Gate East', x: 3.0, z: -32.2, facingYaw: 0 },
  south_gate_watch: { id: 'south_gate_watch', label: 'South Gate Watch', x: -3.4, z: 35.8, facingYaw: Math.PI },
  south_gate_east: { id: 'south_gate_east', label: 'South Gate East', x: 3.4, z: 35.8, facingYaw: Math.PI },
  gathering_well: { id: 'gathering_well', label: 'Gathering Well', x: 16.0, z: 18.2, facingYaw: -0.9 },
  farm_plot: { id: 'farm_plot', label: 'Village Garden', x: -12.0, z: 26.5, facingYaw: 0.5 },
  builder_yard: { id: 'builder_yard', label: 'Timber Yard', x: 13.5, z: -18.5, facingYaw: -0.7 },
  warehouse: { id: 'warehouse', label: 'Village Warehouse', x: 17.8, z: 9.2, facingYaw: Math.PI / 2 },
  science_centre: { id: 'science_centre', label: 'Science & Research Centre', x: -8.0, z: -47.2, facingYaw: -Math.PI / 2 },
  space_facility: { id: 'space_facility', label: 'Space Research Facility', x: 8.0, z: -47.2, facingYaw: Math.PI / 2 },
  launch_pad: { id: 'launch_pad', label: 'Spaceship Launch Site', x: -5.2, z: -57.2, facingYaw: Math.PI },
  launch_security_post: { id: 'launch_security_post', label: 'Launch Site Security', x: 7.4, z: -56.5, facingYaw: 0 },
};

/**
 * Both AI leaders are placed cleanly in open, illuminated plazas immediately visible from Town Square
 * while remaining anchored directly outside Mayor's Town Hall and Commander Headquarters.
 */
export const MAYOR_HOME_POS = { x: 0.0, z: -9.6, yaw: 0 };
export const COMMANDER_HOME_POS = { x: 12.0, z: -1.6, yaw: -Math.PI / 2 };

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
