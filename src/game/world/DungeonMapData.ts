export interface RoomBounds {
  id: string;
  name: string;
  subtitle: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WallSegment {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export interface PillarPlacement {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface ArchPlacement {
  x: number;
  z: number;
  span: number;
  height: number;
  rotationY: number;
}

export interface TorchPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Direction the wall bracket protrudes outward into the room */
  normalX: number;
  normalZ: number;
  color: number;
  intensity: number;
}

export interface PropPlacement {
  id: string;
  type: 'barrel' | 'crate' | 'alchemy_table' | 'bookshelf';
  x: number;
  z: number;
  rotationY?: number;
  scale?: number;
  radius: number;
}

export interface InteractableDef {
  id: string;
  type: 'chest' | 'brazier' | 'monolith' | 'pedestal' | 'beacon' | 'door' | 'shrine' | 'npc';
  title: string;
  actionLabel: string;
  discoveredText: string;
  x: number;
  z: number;
  rotationY?: number;
  radius: number;
  interactRange: number;
  isRelic?: boolean;
}

export const DUNGEON_EXIT_PORTAL = {
  x: 0,
  z: -21.5,
  width: 4.4,
  triggerZ: -21.9,
  returnSpawnX: 0,
  returnSpawnZ: -19.4,
};

export const PLAYER_SPAWN = { x: 0, z: 16.0 };

export const WORLD_CAMERA_BOUNDS = {
  minX: -14.5,
  maxX: 14.5,
  minZ: -19.0,
  maxZ: 17.5,
};

export const DUNGEON_ROOMS: RoomBounds[] = [
  {
    id: 'vestibule',
    name: 'Entrance Vestibule',
    subtitle: 'Threshold of the Ancient Vault',
    minX: -5.5,
    maxX: 5.5,
    minZ: 11.5,
    maxZ: 19.5,
  },
  {
    id: 'corridor',
    name: 'Grand Torch Corridor',
    subtitle: 'Hall of Eternal Sconces',
    minX: -5.0,
    maxX: 5.0,
    minZ: -10.5,
    maxZ: 11.5,
  },
  {
    id: 'west_cellar',
    name: "Alchemist's Cellar",
    subtitle: 'Provision Vault & Casks',
    minX: -16.5,
    maxX: -5.0,
    minZ: -4.5,
    maxZ: 6.5,
  },
  {
    id: 'east_reliquary',
    name: 'Runic Reliquary',
    subtitle: 'Archive of Forgotten Builders',
    minX: 5.0,
    maxX: 16.5,
    minZ: -4.5,
    maxZ: 6.5,
  },
  {
    id: 'north_sanctum',
    name: 'Sanctum of Awakening',
    subtitle: 'Chamber of the Astral Beacon',
    minX: -10.0,
    maxX: 10.0,
    minZ: -21.5,
    maxZ: -10.5,
  },
];

export const DUNGEON_WALLS: WallSegment[] = [
  // Entrance Vestibule
  { x: 0, z: 19.5, w: 12.0, d: 1.0, h: 2.1 },
  { x: -5.5, z: 15.5, w: 1.0, d: 9.0, h: 5.4 },
  { x: 5.5, z: 15.5, w: 1.0, d: 9.0, h: 5.4 },

  // Main Corridor West Walls (doorway open z: -1.0 to 3.0)
  { x: -5.0, z: 7.4, w: 1.0, d: 8.8, h: 5.4 },
  { x: -5.0, z: -5.75, w: 1.0, d: 9.5, h: 5.4 },

  // Main Corridor East Walls (doorway open z: -1.0 to 3.0)
  { x: 5.0, z: 7.4, w: 1.0, d: 8.8, h: 5.4 },
  { x: 5.0, z: -5.75, w: 1.0, d: 9.5, h: 5.4 },

  // West Side Room (Alchemist's Cellar)
  { x: -16.5, z: 1.0, w: 1.0, d: 12.0, h: 5.4 },
  { x: -10.75, z: -4.5, w: 12.5, d: 1.0, h: 5.4 },
  { x: -10.75, z: 6.5, w: 12.5, d: 1.0, h: 2.1 },

  // East Side Room (Runic Reliquary)
  { x: 16.5, z: 1.0, w: 1.0, d: 12.0, h: 5.4 },
  { x: 10.75, z: -4.5, w: 12.5, d: 1.0, h: 5.4 },
  { x: 10.75, z: 6.5, w: 12.5, d: 1.0, h: 2.1 },

  // North Chamber (Sanctum of Awakening) — north wall split for the 4.4m Ancient Exit Archway
  { x: -6.35, z: -21.5, w: 8.3, d: 1.0, h: 5.8 },
  { x: 6.35, z: -21.5, w: 8.3, d: 1.0, h: 5.8 },
  { x: -10.0, z: -16.0, w: 1.0, d: 12.0, h: 5.4 },
  { x: 10.0, z: -16.0, w: 1.0, d: 12.0, h: 5.4 },
  { x: -6.6, z: -10.5, w: 6.8, d: 1.0, h: 2.3 },
  { x: 6.6, z: -10.5, w: 6.8, d: 1.0, h: 2.3 },
];

export const DUNGEON_PILLARS: PillarPlacement[] = [
  // Vestibule framing pillars
  { x: -3.7, z: 11.6, radius: 0.65, height: 5.2 },
  { x: 3.7, z: 11.6, radius: 0.65, height: 5.2 },

  // Grand Torch Corridor colonnade
  { x: -3.7, z: 6.0, radius: 0.65, height: 5.2 },
  { x: 3.7, z: 6.0, radius: 0.65, height: 5.2 },
  { x: -3.7, z: -3.8, radius: 0.65, height: 5.2 },
  { x: 3.7, z: -3.8, radius: 0.65, height: 5.2 },
  { x: -3.5, z: -10.4, radius: 0.72, height: 5.4 },
  { x: 3.5, z: -10.4, radius: 0.72, height: 5.4 },

  // North Sanctum corner columns
  { x: -6.2, z: -13.2, radius: 0.68, height: 5.4 },
  { x: 6.2, z: -13.2, radius: 0.68, height: 5.4 },
  { x: -6.2, z: -18.8, radius: 0.68, height: 5.6 },
  { x: 6.2, z: -18.8, radius: 0.68, height: 5.6 },
];

export const DUNGEON_ARCHES: ArchPlacement[] = [
  // Main corridor vaulted stone arches
  { x: 0, z: 11.6, span: 7.4, height: 4.5, rotationY: 0 },
  { x: 0, z: 6.0, span: 7.4, height: 4.5, rotationY: 0 },
  { x: 0, z: -3.8, span: 7.4, height: 4.5, rotationY: 0 },
  { x: 0, z: -10.4, span: 7.0, height: 4.7, rotationY: 0 },

  // Side room doorway arches
  { x: -5.0, z: 1.0, span: 4.0, height: 3.9, rotationY: Math.PI / 2 },
  { x: 5.0, z: 1.0, span: 4.0, height: 3.9, rotationY: Math.PI / 2 },
];

export const DUNGEON_TORCHES: TorchPlacement[] = [
  // Entrance Vestibule
  { id: 't_vest_w', x: -4.95, y: 2.9, z: 15.5, normalX: 1, normalZ: 0, color: 0xff8a2b, intensity: 16 },
  { id: 't_vest_e', x: 4.95, y: 2.9, z: 15.5, normalX: -1, normalZ: 0, color: 0xff8a2b, intensity: 16 },

  // Main Corridor sconces on pillars/walls
  { id: 't_corr_w1', x: -4.45, y: 2.9, z: 8.8, normalX: 1, normalZ: 0, color: 0xff8424, intensity: 17 },
  { id: 't_corr_e1', x: 4.45, y: 2.9, z: 8.8, normalX: -1, normalZ: 0, color: 0xff8424, intensity: 17 },
  { id: 't_corr_w2', x: -3.1, y: 2.9, z: 6.0, normalX: 1, normalZ: 0, color: 0xff8d2e, intensity: 15 },
  { id: 't_corr_e2', x: 3.1, y: 2.9, z: 6.0, normalX: -1, normalZ: 0, color: 0xff8d2e, intensity: 15 },
  { id: 't_corr_w3', x: -3.1, y: 2.9, z: -3.8, normalX: 1, normalZ: 0, color: 0xff8424, intensity: 16 },
  { id: 't_corr_e3', x: 3.1, y: 2.9, z: -3.8, normalX: -1, normalZ: 0, color: 0xff8424, intensity: 16 },
  { id: 't_corr_w4', x: -4.45, y: 2.9, z: -7.5, normalX: 1, normalZ: 0, color: 0xff8a2b, intensity: 16 },
  { id: 't_corr_e4', x: 4.45, y: 2.9, z: -7.5, normalX: -1, normalZ: 0, color: 0xff8a2b, intensity: 16 },

  // West Alchemist Cellar
  { id: 't_west_n', x: -11.0, y: 2.9, z: -3.95, normalX: 0, normalZ: 1, color: 0xff8826, intensity: 16 },
  { id: 't_west_w', x: -15.95, y: 2.9, z: 1.0, normalX: 1, normalZ: 0, color: 0xff7b1f, intensity: 16 },

  // East Runic Reliquary
  { id: 't_east_n', x: 11.0, y: 2.9, z: -3.95, normalX: 0, normalZ: 1, color: 0xff8826, intensity: 16 },
  { id: 't_east_e', x: 15.95, y: 2.9, z: 1.0, normalX: -1, normalZ: 0, color: 0xff7b1f, intensity: 16 },

  // North Sanctum
  { id: 't_sanct_nw', x: -5.5, y: 3.1, z: -20.95, normalX: 0, normalZ: 1, color: 0xff8c2b, intensity: 18 },
  { id: 't_sanct_ne', x: 5.5, y: 3.1, z: -20.95, normalX: 0, normalZ: 1, color: 0xff8c2b, intensity: 18 },
  { id: 't_sanct_w', x: -9.45, y: 3.0, z: -16.0, normalX: 1, normalZ: 0, color: 0xff8424, intensity: 16 },
  { id: 't_sanct_e', x: 9.45, y: 3.0, z: -16.0, normalX: -1, normalZ: 0, color: 0xff8424, intensity: 16 },
];

export const DUNGEON_PROPS: PropPlacement[] = [
  // Vestibule barrels & crates
  { id: 'b_v1', type: 'barrel', x: -4.1, z: 17.6, radius: 0.48, scale: 1.04 },
  { id: 'b_v2', type: 'barrel', x: -3.25, z: 18.0, radius: 0.45, scale: 0.96 },
  { id: 'c_v1', type: 'crate', x: 4.0, z: 17.7, rotationY: 0.25, radius: 0.58 },

  // Main Corridor decorative clusters tucked between pillars
  { id: 'b_c1', type: 'barrel', x: -3.95, z: 9.6, radius: 0.48, scale: 1.02 },
  { id: 'b_c2', type: 'barrel', x: -3.9, z: 8.55, radius: 0.45, scale: 0.92 },
  { id: 'c_c1', type: 'crate', x: 3.9, z: 9.2, rotationY: -0.18, radius: 0.58 },
  { id: 'b_c3', type: 'barrel', x: 3.95, z: 7.9, radius: 0.46, scale: 0.98 },
  { id: 'b_c4', type: 'barrel', x: -3.95, z: -6.8, radius: 0.48, scale: 1.05 },
  { id: 'c_c2', type: 'crate', x: 3.9, z: -7.1, rotationY: 0.32, radius: 0.58 },
  { id: 'b_c5', type: 'barrel', x: 3.85, z: -8.3, radius: 0.44, scale: 0.94 },

  // West Alchemist Cellar barrel stacks & table
  { id: 'b_w1', type: 'barrel', x: -14.8, z: -2.8, radius: 0.5, scale: 1.1 },
  { id: 'b_w2', type: 'barrel', x: -13.7, z: -3.1, radius: 0.48, scale: 1.02 },
  { id: 'b_w3', type: 'barrel', x: -15.0, z: -1.6, radius: 0.46, scale: 0.96 },
  { id: 'c_w1', type: 'crate', x: -14.7, z: 4.7, rotationY: 0.14, radius: 0.62 },
  { id: 'c_w2', type: 'crate', x: -13.4, z: 4.9, rotationY: -0.22, radius: 0.58 },
  { id: 'b_w4', type: 'barrel', x: -8.2, z: 4.9, radius: 0.46, scale: 1.0 },
  { id: 'tbl_w', type: 'alchemy_table', x: -10.8, z: -2.5, rotationY: 0, radius: 1.15 },

  // East Runic Reliquary shelves & containers
  { id: 'sh_e1', type: 'bookshelf', x: 10.8, z: -3.4, rotationY: 0, radius: 1.15 },
  { id: 'sh_e2', type: 'bookshelf', x: 15.1, z: -1.6, rotationY: -Math.PI / 2, radius: 1.15 },
  { id: 'b_e1', type: 'barrel', x: 14.8, z: 4.8, radius: 0.46, scale: 1.0 },
  { id: 'c_e1', type: 'crate', x: 13.7, z: 5.0, rotationY: 0.4, radius: 0.56 },

  // North Sanctum amphorae / barrels near outer walls
  { id: 'b_n1', type: 'barrel', x: -8.5, z: -19.8, radius: 0.48, scale: 1.05 },
  { id: 'b_n2', type: 'barrel', x: 8.5, z: -19.8, radius: 0.48, scale: 1.05 },
];

export const DUNGEON_INTERACTABLES: InteractableDef[] = [
  {
    id: 'pedestal_entry',
    type: 'pedestal',
    title: 'Expedition Ledger',
    actionLabel: 'Read Ledger',
    discoveredText: 'Chronicle I: Four ancient vaults sleep beneath the citadel. Explore both side chambers, awaken the northern Sanctum, and unbar the northern Exit Gate to reach the Whispering Forest.',
    x: 0,
    z: 13.6,
    rotationY: 0,
    radius: 0.62,
    interactRange: 2.3,
    isRelic: true,
  },
  {
    id: 'chest_west',
    type: 'chest',
    title: "Alchemist's Strongbox",
    actionLabel: 'Open Chest',
    discoveredText: 'Recovered Starlight Reagent & Amber Lantern Oil from the Alchemist’s Cellar.',
    x: -14.2,
    z: 1.1,
    rotationY: Math.PI / 2,
    radius: 0.72,
    interactRange: 2.4,
    isRelic: true,
  },
  {
    id: 'brazier_west',
    type: 'brazier',
    title: 'Cellar Hearth Brazier',
    actionLabel: 'Stoke Brazier',
    discoveredText: 'Warm golden embers flare across the cellar masonry.',
    x: -10.5,
    z: 1.2,
    radius: 0.58,
    interactRange: 2.3,
  },
  {
    id: 'monolith_east',
    type: 'monolith',
    title: 'Runic Lore Monolith',
    actionLabel: 'Inspect Runes',
    discoveredText: 'Ancient glyph translated: "From stone vaults to living towns, the minds who awaken here shall one day chart the stars."',
    x: 11.5,
    z: 1.0,
    rotationY: -Math.PI / 2,
    radius: 0.78,
    interactRange: 2.6,
    isRelic: true,
  },
  {
    id: 'chest_east',
    type: 'chest',
    title: 'Reliquary Coffer',
    actionLabel: 'Open Coffer',
    discoveredText: 'Recovered Runed Brass Astrolabe Shard from the Reliquary.',
    x: 14.5,
    z: 2.4,
    rotationY: -Math.PI / 2,
    radius: 0.72,
    interactRange: 2.4,
    isRelic: true,
  },
  {
    id: 'brazier_sanct_w',
    type: 'brazier',
    title: 'West Sanctum Brazier',
    actionLabel: 'Ignite Brazier',
    discoveredText: 'The western sanctum flame roars to life, driving back the deep vault shadows.',
    x: -4.2,
    z: -16.0,
    radius: 0.58,
    interactRange: 2.3,
  },
  {
    id: 'brazier_sanct_e',
    type: 'brazier',
    title: 'East Sanctum Brazier',
    actionLabel: 'Ignite Brazier',
    discoveredText: 'The eastern sanctum flame blazes bright across the flagstones.',
    x: 4.2,
    z: -16.0,
    radius: 0.58,
    interactRange: 2.3,
  },
  {
    id: 'astral_beacon',
    type: 'beacon',
    title: 'Astral Beacon Altar',
    actionLabel: 'Awaken Beacon',
    discoveredText: 'The Astral Beacon resonates with indigo starlight — a dormant cornerstone for the civilization yet to come.',
    x: 0,
    z: -16.0,
    radius: 1.05,
    interactRange: 2.9,
    isRelic: true,
  },
  {
    id: 'dungeon_exit_door',
    type: 'door',
    title: 'Ancient Exit Gate',
    actionLabel: 'Open Exit Gate',
    discoveredText: 'The heavy iron-bound oak doors groan open, revealing sunlit air from the Whispering Forest beyond.',
    x: 0,
    z: -21.1,
    rotationY: 0,
    radius: 0.15,
    interactRange: 3.1,
    isRelic: false,
  },
];

export function getRoomAtPosition(x: number, z: number): RoomBounds {
  for (const room of DUNGEON_ROOMS) {
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return room;
    }
  }
  return DUNGEON_ROOMS[1];
}
