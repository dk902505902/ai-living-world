import { LeadershipCharacterId } from '../future-ai/types/LeadershipAITypes';
import { VillageOrderActionId, VillageOrderParams } from '../future-ai/actions/VillageActionTypes';

export type VillagerOccupation =
  | 'farmer'
  | 'merchant'
  | 'blacksmith'
  | 'builder'
  | 'guard'
  | 'villager'
  | 'scientist'
  | 'researcher'
  | 'engineer'
  | 'inventor'
  | 'technician';

export type ScheduleBlock = 'morning' | 'afternoon' | 'evening' | 'night';

export interface VillagerNeeds {
  /** 0..100 — depletes slowly during work, restores during night rest */
  energy: number;
  /** 0..100 — rises during productive routine work and completed tasks */
  workSatisfaction: number;
  /** 0..100 — rises during NPC-to-NPC conversations and Town Square gatherings */
  social: number;
}

export interface VillagerSocialBond {
  targetId: string;
  targetName: string;
  relation: string;
  affinity: number;
}

export interface VillagerIdentityProfile {
  id: string;
  name: string;
  role: VillagerOccupation;
  personality: string;
  bio: string;
  homeStationId: string;
  workStationId: string;
  secondaryWorkStationId: string;
  recreationStationId: string;
  socialBonds: VillagerSocialBond[];
}

export type VillageTaskStatus =
  | 'pending_approval'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'rejected';

export type TaskAuthorityLevel = 'owner_approval_required' | 'leader_routine';

export interface VillageTask {
  id: string;
  actionId: VillageOrderActionId;
  title: string;
  description: string;
  assignedBy: LeadershipCharacterId;
  assignedNpcIds: string[];
  assignedNpcNames: string[];
  targetStationId: string;
  targetX: number;
  targetZ: number;
  /** Optional expansion plot index (0..4) for visible 3D construction scaffolding */
  constructionPlotIndex?: number;
  status: VillageTaskStatus;
  /** 0..1 real execution progress while assigned NPCs work on-site */
  progress: number;
  durationSec: number;
  requiresOwnerApproval: boolean;
  authorityLevel: TaskAuthorityLevel;
  params: VillageOrderParams;
  createdAtDay: number;
  createdAtTime: string;
  startedAt: number | null;
  completedAt: number | null;
  resultSummary: string | null;
}

export interface VillageResources {
  /** 0..100 food reserves maintained by farmers */
  foodStores: number;
  /** 0..100 lumber & construction stock managed by builders & woodcutters */
  timberStock: number;
  /** 0..100 market prosperity driven by merchants & trade events */
  tradeProsperity: number;
  /** 0..100 defense readiness maintained by guards & Commander Lyra */
  securityRating: number;
  /** 0..100 overall village morale derived from villager needs & completed works */
  morale: number;
}

export interface LeadershipDecisionRecord {
  id: string;
  leader: LeadershipCharacterId;
  title: string;
  outcome: 'approved' | 'rejected' | 'completed' | 'dispatched';
  day: number;
  time: string;
  summary: string;
}

export interface VillagerRuntimeSnapshot {
  id: string;
  name: string;
  role: VillagerOccupation;
  personality: string;
  scheduleBlock: ScheduleBlock;
  currentActivity: string;
  currentStationLabel: string;
  assignedTaskId: string | null;
  isResting: boolean;
  x: number;
  z: number;
  needs: VillagerNeeds;
  lastSpeech: string | null;
  lastInteractionWith: string | null;
}

export interface VillageSocialEvent {
  id: string;
  speakerA: string;
  speakerB: string;
  topic: string;
  summary: string;
  time: string;
}

export interface VillageCivilizationSnapshot {
  scheduleBlock: ScheduleBlock;
  resources: VillageResources;
  harvestBoostActive: boolean;
  tradeEventActive: boolean;
  activeConstructionPlotIndex: number | null;
  villagers: VillagerRuntimeSnapshot[];
  pendingProposals: VillageTask[];
  activeTasks: VillageTask[];
  completedTasks: VillageTask[];
  recentDecisions: LeadershipDecisionRecord[];
  recentSocialEvents: VillageSocialEvent[];
}

export interface SavedVillagerState {
  id: string;
  x: number;
  z: number;
  needs: VillagerNeeds;
  currentActivity: string;
}

export interface SavedCivilizationState {
  resources: VillageResources;
  harvestBoostActive: boolean;
  tradeEventActive: boolean;
  tasks: VillageTask[];
  decisions: LeadershipDecisionRecord[];
  villagers: SavedVillagerState[];
}

export const DEFAULT_VILLAGE_RESOURCES: VillageResources = {
  foodStores: 68,
  timberStock: 72,
  tradeProsperity: 64,
  securityRating: 70,
  morale: 76,
};
