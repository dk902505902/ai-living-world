import { VillageOrderActionId } from '../future-ai/actions/VillageActionTypes';
import {
  MerchantId,
  ResourceCostBundle,
  ResourceDefinition,
  ResourceId,
} from './EconomyTypes';

/**
 * Authoritative catalog of all 12 Phase 7 Oakridge Village resources across
 * Raw Materials, Food, and Crafted Goods (Gold coins tracked as currency).
 */
export const RESOURCE_CATALOG: ResourceDefinition[] = [
  // Raw materials
  {
    id: 'wood',
    name: 'Wood',
    category: 'raw',
    baseValue: 4,
    defaultCapacity: 80,
    initialQuantity: 36,
    description: 'Seasoned oak logs harvested for cottages, stalls, and forge fuel.',
  },
  {
    id: 'stone',
    name: 'Stone',
    category: 'raw',
    baseValue: 5,
    defaultCapacity: 80,
    initialQuantity: 28,
    description: 'Ashlar masonry blocks used for foundations, terraces, and workshops.',
  },
  {
    id: 'iron_ore',
    name: 'Iron Ore',
    category: 'raw',
    baseValue: 8,
    defaultCapacity: 60,
    initialQuantity: 18,
    description: 'Raw iron ore smelted by Doran at Ironhearth Blacksmith.',
  },
  {
    id: 'herbs',
    name: 'Herbs',
    category: 'raw',
    baseValue: 6,
    defaultCapacity: 50,
    initialQuantity: 16,
    description: 'Fragrant garden herbs used for remedies and culinary trade.',
  },
  // Food
  {
    id: 'wheat',
    name: 'Wheat',
    category: 'food',
    baseValue: 3,
    defaultCapacity: 90,
    initialQuantity: 30,
    description: 'Golden grain sheaves harvested by Oakridge farmers.',
  },
  {
    id: 'bread',
    name: 'Bread',
    category: 'food',
    baseValue: 6,
    defaultCapacity: 60,
    initialQuantity: 18,
    description: 'Warm village loaves baked from fresh wheat flour.',
  },
  {
    id: 'vegetables',
    name: 'Vegetables',
    category: 'food',
    baseValue: 4,
    defaultCapacity: 70,
    initialQuantity: 22,
    description: 'Fresh carrots, greens, and root crops from village terraces.',
  },
  {
    id: 'meat',
    name: 'Meat',
    category: 'food',
    baseValue: 9,
    defaultCapacity: 45,
    initialQuantity: 12,
    description: 'Cured provisions prized by villagers and traveling merchants.',
  },
  // Crafted goods
  {
    id: 'iron_tools',
    name: 'Iron Tools',
    category: 'crafted',
    baseValue: 16,
    defaultCapacity: 40,
    initialQuantity: 10,
    description: 'Forged hammers, sickles, and chisels crafted at Ironhearth.',
  },
  {
    id: 'weapons',
    name: 'Weapons',
    category: 'crafted',
    baseValue: 22,
    defaultCapacity: 30,
    initialQuantity: 6,
    description: 'Tempered garrison spears and blades maintained for village defense.',
  },
  {
    id: 'building_materials',
    name: 'Building Materials',
    category: 'crafted',
    baseValue: 14,
    defaultCapacity: 50,
    initialQuantity: 14,
    description: 'Framed beams, roof tiles, and mortar prepared for construction.',
  },
  {
    id: 'equipment',
    name: 'Equipment',
    category: 'crafted',
    baseValue: 18,
    defaultCapacity: 35,
    initialQuantity: 8,
    description: 'Lantern kits, sturdy satchels, and traveler gear sold at market.',
  },
  // Phase 8 & 9 Advanced Materials & Spacecraft Components (initialQuantity 0 — must be manufactured)
  {
    id: 'advanced_alloys',
    name: 'Advanced Alloys',
    category: 'advanced',
    baseValue: 42,
    defaultCapacity: 40,
    initialQuantity: 0,
    description: 'High-strength refined metallic alloys smelted for labs and spacecraft hulls.',
  },
  {
    id: 'electrical_components',
    name: 'Electrical Components',
    category: 'advanced',
    baseValue: 48,
    defaultCapacity: 35,
    initialQuantity: 0,
    description: 'Precision copper coils, conduits, switches, and instrument relays.',
  },
  {
    id: 'energy_cells',
    name: 'Energy Cells',
    category: 'advanced',
    baseValue: 56,
    defaultCapacity: 30,
    initialQuantity: 0,
    description: 'Compact high-density rechargeable electrical storage packs.',
  },
  {
    id: 'engine_components',
    name: 'Engine Components',
    category: 'advanced',
    baseValue: 74,
    defaultCapacity: 24,
    initialQuantity: 0,
    description: 'Heat-shielded thruster chambers, fuel pumps, and propulsion nozzles.',
  },
  {
    id: 'navigation_equipment',
    name: 'Navigation Equipment',
    category: 'advanced',
    baseValue: 78,
    defaultCapacity: 24,
    initialQuantity: 0,
    description: 'Gyroscopic star-trackers, telemetry dishes, and orbital flight instruments.',
  },
  {
    id: 'structural_parts',
    name: 'Structural Parts',
    category: 'advanced',
    baseValue: 64,
    defaultCapacity: 32,
    initialQuantity: 0,
    description: 'Reinforced aerospace bulkheads, composite trusses, and pressure frames.',
  },
];

export const ALL_RESOURCE_IDS: ResourceId[] = RESOURCE_CATALOG.map((r) => r.id);

export const RESOURCE_BY_ID: Record<ResourceId, ResourceDefinition> = RESOURCE_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ResourceId, ResourceDefinition>
);

export const FOOD_RESOURCE_IDS: ResourceId[] = ['wheat', 'bread', 'vegetables', 'meat'];
export const RAW_RESOURCE_IDS: ResourceId[] = ['wood', 'stone', 'iron_ore', 'herbs'];
export const CRAFTED_RESOURCE_IDS: ResourceId[] = [
  'iron_tools',
  'weapons',
  'building_materials',
  'equipment',
];
export const ADVANCED_RESOURCE_IDS: ResourceId[] = [
  'advanced_alloys',
  'electrical_components',
  'energy_cells',
  'engine_components',
  'navigation_equipment',
  'structural_parts',
];

export interface MerchantCatalogSpec {
  id: MerchantId;
  npcId: string;
  name: string;
  title: string;
  specialty: string;
  goods: Array<{ resourceId: ResourceId; initialStock: number; maxStock: number }>;
}

export const MERCHANT_SPECS: MerchantCatalogSpec[] = [
  {
    id: 'merchant_oren',
    npcId: 'villager_merchant_1',
    name: 'Oren',
    title: 'Provisions & Grain Merchant',
    specialty: 'Harvest staples, raw timber & quarry stone',
    goods: [
      { resourceId: 'wheat', initialStock: 10, maxStock: 24 },
      { resourceId: 'vegetables', initialStock: 8, maxStock: 20 },
      { resourceId: 'meat', initialStock: 5, maxStock: 14 },
      { resourceId: 'wood', initialStock: 10, maxStock: 24 },
      { resourceId: 'stone', initialStock: 8, maxStock: 20 },
    ],
  },
  {
    id: 'merchant_mira',
    npcId: 'villager_merchant_2',
    name: 'Mira',
    title: 'Bakery, Herbs & Outfitter',
    specialty: 'Fresh bread, garden herbs & travel equipment',
    goods: [
      { resourceId: 'bread', initialStock: 8, maxStock: 20 },
      { resourceId: 'herbs', initialStock: 8, maxStock: 18 },
      { resourceId: 'equipment', initialStock: 4, maxStock: 12 },
      { resourceId: 'vegetables', initialStock: 6, maxStock: 16 },
    ],
  },
  {
    id: 'merchant_doran',
    npcId: 'villager_blacksmith_1',
    name: 'Doran',
    title: 'Ironhearth Smithy Goods',
    specialty: 'Forged iron tools, weapons & building supplies',
    goods: [
      { resourceId: 'iron_tools', initialStock: 5, maxStock: 14 },
      { resourceId: 'weapons', initialStock: 3, maxStock: 10 },
      { resourceId: 'building_materials', initialStock: 6, maxStock: 16 },
      { resourceId: 'iron_ore', initialStock: 6, maxStock: 16 },
    ],
  },
];

export const BASE_CONSTRUCTION_COSTS: Record<
  'build_houses' | 'improve_marketplace' | 'build_workshop' | 'build_storage_annex',
  ResourceCostBundle
> = {
  build_houses: {
    gold: 25,
    resources: {
      wood: 12,
      stone: 8,
      building_materials: 4,
    },
  },
  improve_marketplace: {
    gold: 45,
    resources: {
      wood: 14,
      building_materials: 6,
    },
  },
  build_workshop: {
    gold: 60,
    resources: {
      wood: 16,
      stone: 12,
      building_materials: 8,
      iron_tools: 3,
    },
  },
  build_storage_annex: {
    gold: 50,
    resources: {
      wood: 18,
      stone: 14,
      building_materials: 6,
    },
  },
};

export function getConstructionCostForAction(
  actionId: VillageOrderActionId,
  count = 1
): ResourceCostBundle | null {
  if (actionId === 'build_houses') {
    const mult = Math.max(1, Math.floor(count));
    const base = BASE_CONSTRUCTION_COSTS.build_houses;
    return {
      gold: base.gold * mult,
      resources: {
        wood: (base.resources.wood ?? 0) * mult,
        stone: (base.resources.stone ?? 0) * mult,
        building_materials: (base.resources.building_materials ?? 0) * mult,
      },
    };
  }
  if (actionId === 'improve_marketplace') {
    return {
      gold: BASE_CONSTRUCTION_COSTS.improve_marketplace.gold,
      resources: { ...BASE_CONSTRUCTION_COSTS.improve_marketplace.resources },
    };
  }
  if (actionId === 'build_workshop') {
    return {
      gold: BASE_CONSTRUCTION_COSTS.build_workshop.gold,
      resources: { ...BASE_CONSTRUCTION_COSTS.build_workshop.resources },
    };
  }
  if (actionId === 'build_storage_annex') {
    return {
      gold: BASE_CONSTRUCTION_COSTS.build_storage_annex.gold,
      resources: { ...BASE_CONSTRUCTION_COSTS.build_storage_annex.resources },
    };
  }
  if (actionId === 'build_science_centre') {
    return {
      gold: 55,
      resources: { wood: 14, stone: 14, building_materials: 6, iron_tools: 3 },
    };
  }
  if (actionId === 'expand_science_centre') {
    return {
      gold: 75,
      resources: { stone: 14, building_materials: 8, advanced_alloys: 4, electrical_components: 2 },
    };
  }
  if (actionId === 'build_space_facility') {
    return {
      gold: 110,
      resources: { stone: 18, building_materials: 10, advanced_alloys: 6, electrical_components: 4 },
    };
  }
  return null;
}

export function formatResourceCostBundle(cost: ResourceCostBundle): string {
  const parts: string[] = [];
  if (cost.gold > 0) parts.push(`${cost.gold} Gold`);
  for (const [resId, qty] of Object.entries(cost.resources)) {
    if (qty && qty > 0) {
      const def = RESOURCE_BY_ID[resId as ResourceId];
      parts.push(`${qty} ${def?.name ?? resId}`);
    }
  }
  return parts.join(', ');
}

/**
 * Deterministic supply-and-demand price formula clamped within reasonable medieval bounds
 * (0.65x minimum when abundant, 1.75x maximum during acute scarcity).
 */
export function computeDeterministicPrice(
  baseValue: number,
  warehouseQuantity: number,
  warehouseCapacity: number,
  merchantStock: number,
  merchantMaxStock: number
): { buyPrice: number; sellPrice: number; demandMultiplier: number } {
  const whFill = warehouseCapacity > 0 ? Math.min(1, warehouseQuantity / warehouseCapacity) : 0.5;
  const stallFill = merchantMaxStock > 0 ? Math.min(1, merchantStock / merchantMaxStock) : 0.5;

  // Blended availability: scarce stock raises prices, abundant stock lowers prices
  const availability = whFill * 0.55 + stallFill * 0.45;
  // availability 0 -> 1.65x; availability 0.5 -> 1.05x; availability 1 -> 0.70x
  const rawMultiplier = 1.65 - availability * 0.95;
  const demandMultiplier = Math.max(0.65, Math.min(1.75, Math.round(rawMultiplier * 100) / 100));

  const buyPrice = Math.max(2, Math.round(baseValue * demandMultiplier));
  // Fair merchant spread: players sell at ~75% of buy price (minimum 1 gold)
  const sellPrice = Math.max(1, Math.min(buyPrice - 1, Math.round(buyPrice * 0.76)));
  return { buyPrice, sellPrice, demandMultiplier };
}
