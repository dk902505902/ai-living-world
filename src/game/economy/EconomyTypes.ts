import { VillageOrderActionId } from '../future-ai/actions/VillageActionTypes';
import { VillagerOccupation } from '../future-civilization/VillageCivilizationTypes';

export type ResourceCategory = 'raw' | 'food' | 'crafted' | 'advanced';

export type ResourceId =
  // Raw materials
  | 'wood'
  | 'stone'
  | 'iron_ore'
  | 'herbs'
  // Food
  | 'wheat'
  | 'bread'
  | 'vegetables'
  | 'meat'
  // Crafted goods
  | 'iron_tools'
  | 'weapons'
  | 'building_materials'
  | 'equipment'
  // Phase 8 & 9 Advanced Manufactured Materials & Spacecraft Components
  | 'advanced_alloys'
  | 'electrical_components'
  | 'energy_cells'
  | 'engine_components'
  | 'navigation_equipment'
  | 'structural_parts';

export interface ResourceDefinition {
  id: ResourceId;
  name: string;
  category: ResourceCategory;
  baseValue: number;
  defaultCapacity: number;
  initialQuantity: number;
  description: string;
}

export interface ResourceStockEntry {
  id: ResourceId;
  name: string;
  category: ResourceCategory;
  quantity: number;
  reserved: number;
  available: number;
  capacity: number;
  productionRatePerMin: number;
  consumptionRatePerMin: number;
  baseValue: number;
  marketPrice: number;
}

export interface WarehouseDeliveryRecord {
  id: string;
  npcName: string;
  occupation: VillagerOccupation;
  resourceId: ResourceId;
  resourceName: string;
  amount: number;
  day: number;
  time: string;
  note: string;
}

export type MerchantId = 'merchant_oren' | 'merchant_mira' | 'merchant_doran';

export interface MerchantListing {
  resourceId: ResourceId;
  resourceName: string;
  category: ResourceCategory;
  stock: number;
  maxStock: number;
  buyPrice: number;
  sellPrice: number;
  demandMultiplier: number;
}

export interface MerchantStallSnapshot {
  id: MerchantId;
  npcId: string;
  name: string;
  title: string;
  specialty: string;
  listings: MerchantListing[];
}

export type TransactionKind =
  | 'player_buy'
  | 'player_sell'
  | 'merchant_restock'
  | 'village_trade'
  | 'construction_cost';

export interface MarketTransaction {
  id: string;
  clientTxId?: string;
  kind: TransactionKind;
  merchantId?: MerchantId;
  merchantName?: string;
  resourceId?: ResourceId;
  resourceName?: string;
  quantity: number;
  unitPrice: number;
  totalGold: number;
  day: number;
  time: string;
  summary: string;
}

export interface ResourceCostBundle {
  gold: number;
  resources: Partial<Record<ResourceId, number>>;
}

export interface ResourceReservation {
  reservationId: string;
  taskId: string;
  actionId: VillageOrderActionId;
  gold: number;
  resources: Partial<Record<ResourceId, number>>;
  createdAtDay: number;
  createdAtTime: string;
  consumed: boolean;
}

export interface PlayerInventoryState {
  gold: number;
  items: Record<ResourceId, number>;
}

export interface ProductionStepFeedback {
  produced?: {
    resourceId: ResourceId;
    resourceName: string;
    amount: number;
    npcName: string;
  };
  storageFull?: {
    resourceId: ResourceId;
    resourceName: string;
    npcName: string;
  };
  shortage?: {
    resourceId: ResourceId;
    resourceName: string;
    npcName: string;
  };
}

export interface EconomyTradeResult {
  ok: boolean;
  summary: string;
  transaction?: MarketTransaction;
}

export interface EconomySnapshot {
  treasuryGold: number;
  reservedGold: number;
  availableGold: number;
  warehouseLevel: number;
  totalStoredUnits: number;
  totalStorageCapacity: number;
  totalFoodUnits: number;
  workshopBuilt: boolean;
  storageAnnexBuilt: boolean;
  lowResources: ResourceId[];
  fullResources: ResourceId[];
  lowResourceNames: string[];
  fullResourceNames: string[];
  resources: ResourceStockEntry[];
  recentDeliveries: WarehouseDeliveryRecord[];
  merchants: MerchantStallSnapshot[];
  recentTransactions: MarketTransaction[];
  activeReservations: ResourceReservation[];
  playerInventory: PlayerInventoryState;
  constructionCosts: Record<
    'build_houses' | 'improve_marketplace' | 'build_workshop' | 'build_storage_annex',
    ResourceCostBundle
  >;
}

export interface SavedEconomyState {
  treasuryGold: number;
  warehouseLevel: number;
  workshopBuilt: boolean;
  storageAnnexBuilt: boolean;
  quantities: Record<ResourceId, number>;
  capacities: Record<ResourceId, number>;
  productionProgressByNpc: Record<string, number>;
  merchantStocks: Record<MerchantId, Partial<Record<ResourceId, number>>>;
  marketPrices: Partial<Record<ResourceId, number>>;
  deliveries: WarehouseDeliveryRecord[];
  transactions: MarketTransaction[];
  reservations: ResourceReservation[];
  processedTxIds: string[];
  playerInventory: PlayerInventoryState;
}
