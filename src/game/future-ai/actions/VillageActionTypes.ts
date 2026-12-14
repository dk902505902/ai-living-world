import { ResourceCostBundle } from '../../economy/EconomyTypes';
import { VillageGuardPost } from '../../world/regions/VillageMapData';
import { LeadershipCharacterId } from '../types/LeadershipAITypes';

export type VillageOrderActionId =
  | 'build_houses'
  | 'improve_marketplace'
  | 'build_workshop'
  | 'build_storage_annex'
  | 'gather_villagers'
  | 'boost_food_harvest'
  | 'prepare_trade_event'
  | 'assign_guards'
  | 'storm_defense_watch'
  | 'security_response_sweep';

export interface VillageOrderParams {
  /** Number of new houses requested (1..5 total expansion plots) */
  addHouses?: number;
  /** Resulting total built expansion houses after execution */
  targetBuiltHouses?: number;
  /** Target tactical guard assignment */
  guardPost?: VillageGuardPost;
  /** Enable/disable storm defense watch */
  stormWatchEnabled?: boolean;
}

export interface PendingVillageOrder {
  id: string;
  characterId: LeadershipCharacterId;
  actionId: VillageOrderActionId;
  title: string;
  summary: string;
  params: VillageOrderParams;
  originalRequest: string;
  resourceCost?: ResourceCostBundle;
}

export interface VillageOrderAnalysis {
  proposal: PendingVillageOrder | null;
  unsupportedNotice: string | null;
}

export interface VillageActionExecutionResult {
  ok: boolean;
  summary: string;
}
