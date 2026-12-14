import { ResourceCostBundle, ResourceId } from '../economy/EconomyTypes';

export type TechCategory =
  | 'material_science'
  | 'energy'
  | 'engineering'
  | 'propulsion'
  | 'space_science';

export type TechId =
  // A. Material Science
  | 'advanced_alloys'
  | 'stronger_structural_materials'
  | 'heat_resistant_materials'
  | 'composite_materials'
  // B. Energy
  | 'improved_energy_storage'
  | 'electrical_power_systems'
  | 'advanced_generators'
  | 'energy_management'
  // C. Engineering
  | 'precision_manufacturing'
  | 'advanced_machinery'
  | 'structural_engineering'
  | 'automated_production'
  // D. Propulsion
  | 'engine_fundamentals'
  | 'advanced_propulsion_research'
  | 'spacecraft_propulsion_systems'
  // E. Space Science
  | 'orbital_mechanics'
  | 'navigation_systems'
  | 'life_support_fundamentals'
  | 'spacecraft_communication';

export interface TechDefinition {
  id: TechId;
  name: string;
  category: TechCategory;
  tier: 1 | 2 | 3;
  prerequisites: TechId[];
  requiredRP: number;
  researchDurationSec: number;
  resourceCost: ResourceCostBundle;
  description: string;
  unlockEffects: string[];
  requiresSpaceFacility?: boolean;
}

export interface ActiveTechResearch {
  techId: TechId;
  progress: number; // 0..1
  rpInvested: number;
  rpRequired: number;
  startedAtDay: number;
  startedAtTime: string;
  pausedReason: string | null;
}

export type AdvancedComponentId =
  | 'advanced_alloys'
  | 'electrical_components'
  | 'energy_cells'
  | 'engine_components'
  | 'navigation_equipment'
  | 'structural_parts';

export interface ManufacturingRecipe {
  id: string;
  outputResourceId: AdvancedComponentId;
  outputName: string;
  outputQuantity: number;
  requiredTechIds: TechId[];
  requiresSpaceFacility?: boolean;
  inputs: Partial<Record<ResourceId, number>>;
  goldCost: number;
  durationSec: number;
  description: string;
}

export interface ManufacturingJob {
  id: string;
  recipeId: string;
  outputResourceId: AdvancedComponentId;
  outputName: string;
  outputQuantity: number;
  progress: number; // 0..1
  durationSec: number;
  pausedReason: string | null;
}

export type SpaceshipStageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface SpaceshipStageSpec {
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  name: string;
  shortLabel: string;
  description: string;
  requiredTechIds: TechId[];
  cost: ResourceCostBundle;
  durationSec: number;
  assignedRoles: string[];
}

export interface ActiveSpaceshipStageBuild {
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  name: string;
  progress: number; // 0..1
  durationSec: number;
  workersOnSite: number;
  pausedReason: string | null;
  startedAtDay: number;
  startedAtTime: string;
}

export interface LaunchInspectionCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface LaunchInspectionReport {
  readyForLaunch: boolean;
  passedCount: number;
  totalChecks: number;
  checks: LaunchInspectionCheck[];
  blockingReasons: string[];
}

export type LaunchPhase = 'idle' | 'countdown' | 'ignition' | 'liftoff' | 'orbit';

export interface TechSpaceActionResult {
  ok: boolean;
  summary: string;
}

export interface TechMilestoneRecord {
  id: string;
  kind: 'research' | 'manufacture' | 'facility' | 'spaceship' | 'launch' | 'staff';
  title: string;
  summary: string;
  day: number;
  time: string;
}

export interface TechSpaceSnapshot {
  scienceCentreBuilt: boolean;
  scienceCentreExpanded: boolean;
  spaceFacilityBuilt: boolean;
  spaceProgrammeApproved: boolean;
  researchSecurityActive: boolean;
  launchSiteSecured: boolean;
  recruitedTechStaffIds: string[];
  researchPoints: number;
  researchPointsCap: number;
  rpRatePerMin: number;
  activeScientistsWorking: number;
  totalTechStaff: number;
  unlockedTechIds: TechId[];
  totalTechCount: number;
  activeResearch: ActiveTechResearch | null;
  manufacturingQueue: ManufacturingJob[];
  completedManufacturingCount: number;
  spaceshipStage: SpaceshipStageIndex;
  activeStageBuild: ActiveSpaceshipStageBuild | null;
  inspection: LaunchInspectionReport;
  launchPhase: LaunchPhase;
  launchCountdownSec: number;
  launchProgress: number; // 0..1 during ignition/liftoff
  hasLaunchedOnce: boolean;
  recentMilestones: TechMilestoneRecord[];
}

export interface SavedTechSpaceState {
  scienceCentreBuilt: boolean;
  scienceCentreExpanded: boolean;
  spaceFacilityBuilt: boolean;
  spaceProgrammeApproved: boolean;
  researchSecurityActive: boolean;
  launchSiteSecured: boolean;
  recruitedTechStaffIds: string[];
  researchPoints: number;
  unlockedTechIds: TechId[];
  reservedTechIds: TechId[];
  activeResearch: ActiveTechResearch | null;
  manufacturingQueue: ManufacturingJob[];
  completedManufacturingCount: number;
  spaceshipStage: SpaceshipStageIndex;
  reservedStageNumbers: number[];
  completedStageNumbers: number[];
  activeStageBuild: ActiveSpaceshipStageBuild | null;
  hasLaunchedOnce: boolean;
  recentMilestones: TechMilestoneRecord[];
}
