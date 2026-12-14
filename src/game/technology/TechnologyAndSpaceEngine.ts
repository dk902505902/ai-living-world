import { ResourceCostBundle, ResourceId } from '../economy/EconomyTypes';
import { formatResourceCostBundle, RESOURCE_BY_ID } from '../economy/ResourceCatalog';
import { VillageEconomyEngine } from '../economy/VillageEconomyEngine';
import {
  FACILITY_COSTS,
  getSpaceshipStageSpec,
  LAUNCH_REQUIRED_TECHS,
  MANUFACTURING_RECIPES,
  RECIPE_BY_ID,
  SPACE_FACILITY_REQUIRED_TECHS,
  SPACESHIP_STAGES,
  TECH_BY_ID,
  TECHNOLOGY_CATALOG,
} from './TechnologyCatalog';
import {
  ActiveSpaceshipStageBuild,
  ActiveTechResearch,
  LaunchInspectionCheck,
  LaunchInspectionReport,
  LaunchPhase,
  ManufacturingJob,
  SavedTechSpaceState,
  SpaceshipStageIndex,
  TechId,
  TechMilestoneRecord,
  TechSpaceActionResult,
  TechSpaceSnapshot,
} from './TechnologyTypes';

export const TECH_STAFF_PROFILES_ORDER = [
  'villager_scientist_1',
  'villager_researcher_1',
  'villager_engineer_1',
  'villager_inventor_1',
  'villager_technician_1',
] as const;

const BASE_RP_CAP = 320;
const EXPANDED_RP_CAP = 650;
const SPACE_FACILITY_RP_CAP = 1200;

const LAUNCH_COUNTDOWN_DURATION_SEC = 5.0;
const LAUNCH_IGNITION_DURATION_SEC = 3.0;
const LAUNCH_LIFTOFF_DURATION_SEC = 5.5;

/**
 * Authoritative deterministic Phase 8 + Phase 9 Technology Research,
 * Advanced Manufacturing, 8-Stage Spaceship Construction & Space Launch Engine.
 *
 * Strictly enforces:
 * - Zero RP generation without built Science Centre AND actively working scientists.
 * - Research prerequisites, RP cost, and real warehouse resource consumption.
 * - Advanced manufacturing requiring unlocked technologies & consuming real warehouse stock.
 * - World Owner supreme authority over Space Programme, facilities, recruitment,
 *   each spaceship stage, and final launch authorization.
 * - Idempotent reservation tracking preventing duplicate deductions across reloads.
 */
export class TechnologyAndSpaceEngine {
  private scienceCentreBuilt = false;
  private scienceCentreExpanded = false;
  private spaceFacilityBuilt = false;
  private spaceProgrammeApproved = false;
  private researchSecurityActive = false;
  private launchSiteSecured = false;

  // Dr. Clara (first scientist) joins when Science Centre is built; additional 4 specialists are recruited via World Owner approval
  private recruitedTechStaffIds: string[] = [];

  private researchPoints = 0;
  private lastRpRatePerMin = 0;
  private lastActiveScientists = 0;

  private unlockedTechIds: Set<TechId> = new Set();
  private reservedTechIds: Set<TechId> = new Set();
  private activeResearch: ActiveTechResearch | null = null;

  private manufacturingQueue: ManufacturingJob[] = [];
  private completedManufacturingCount = 0;

  private spaceshipStage: SpaceshipStageIndex = 0;
  private reservedStageNumbers: Set<number> = new Set();
  private completedStageNumbers: Set<number> = new Set();
  private activeStageBuild: ActiveSpaceshipStageBuild | null = null;

  private launchPhase: LaunchPhase = 'idle';
  private launchCountdownSec = 0;
  private launchPhaseElapsedSec = 0;
  private hasLaunchedOnce = false;

  private milestones: TechMilestoneRecord[] = [];
  private seq = 1;

  // --- Read-only state queries ---

  isScienceCentreBuilt(): boolean {
    return this.scienceCentreBuilt;
  }

  isScienceCentreExpanded(): boolean {
    return this.scienceCentreExpanded;
  }

  isSpaceFacilityBuilt(): boolean {
    return this.spaceFacilityBuilt;
  }

  isSpaceProgrammeApproved(): boolean {
    return this.spaceProgrammeApproved;
  }

  isResearchSecurityActive(): boolean {
    return this.researchSecurityActive;
  }

  isLaunchSiteSecured(): boolean {
    return this.launchSiteSecured;
  }

  getRecruitedTechStaffIds(): string[] {
    return [...this.recruitedTechStaffIds];
  }

  getSpaceshipStage(): SpaceshipStageIndex {
    return this.spaceshipStage;
  }

  getLaunchPhase(): LaunchPhase {
    return this.launchPhase;
  }

  hasTech(techId: TechId): boolean {
    return this.unlockedTechIds.has(techId);
  }

  getUnlockedTechIds(): TechId[] {
    return Array.from(this.unlockedTechIds);
  }

  getResearchPoints(): number {
    return Math.floor(this.researchPoints * 10) / 10;
  }

  getResearchPointsCap(): number {
    if (this.spaceFacilityBuilt) return SPACE_FACILITY_RP_CAP;
    if (this.scienceCentreExpanded) return EXPANDED_RP_CAP;
    return BASE_RP_CAP;
  }

  canBuildSpaceFacility(): { ok: boolean; missingTechNames: string[] } {
    const missingTechNames = SPACE_FACILITY_REQUIRED_TECHS.filter(
      (id) => !this.unlockedTechIds.has(id)
    ).map((id) => TECH_BY_ID[id].name);
    return { ok: missingTechNames.length === 0, missingTechNames };
  }

  // --- Facility & Staff Activation (triggered on World Owner-approved task completion or direct owner approval) ---

  markScienceCentreBuilt(day: number, time: string): void {
    if (this.scienceCentreBuilt) return;
    this.scienceCentreBuilt = true;
    // Founding Scientist Dr. Clara starts operating the Science Centre immediately upon completion
    if (!this.recruitedTechStaffIds.includes('villager_scientist_1')) {
      this.recruitedTechStaffIds.push('villager_scientist_1');
    }
    this.recordMilestone(
      'facility',
      'Science & Research Centre Opened',
      'Oakridge Science Centre is operational. Dr. Clara has taken up her laboratory station.',
      day,
      time
    );
  }

  markScienceCentreExpanded(day: number, time: string): void {
    if (!this.scienceCentreBuilt || this.scienceCentreExpanded) return;
    this.scienceCentreExpanded = true;
    this.recordMilestone(
      'facility',
      'Science Centre Expanded',
      'Additional lab wings and apparatus installed (+45% Research Point generation and higher RP cap).',
      day,
      time
    );
  }

  markSpaceFacilityBuilt(day: number, time: string): void {
    if (this.spaceFacilityBuilt) return;
    this.spaceFacilityBuilt = true;
    this.recordMilestone(
      'facility',
      'Space Research Facility Completed',
      'Aerospace design bay, telemetry dish, and orbital engineering consoles are now online.',
      day,
      time
    );
  }

  setResearchSecurityActive(active: boolean, day: number, time: string): void {
    this.researchSecurityActive = active;
    if (active) {
      this.recordMilestone(
        'facility',
        'Research Centre Security Active',
        'Commander Lyra posted perimeter watches to safeguard Oakridge laboratories and advanced alloys.',
        day,
        time
      );
    }
  }

  setLaunchSiteSecured(active: boolean, day: number, time: string): void {
    this.launchSiteSecured = active;
    if (active) {
      this.recordMilestone(
        'facility',
        'Launch Site Perimeter Secured',
        'Commander Lyra activated launch-pad perimeter beacons and guard patrols.',
        day,
        time
      );
    }
  }

  /**
   * World Owner approves recruiting the next available specialist (Researcher, Engineer, Inventor, Technician).
   */
  recruitNextTechStaff(
    economy: VillageEconomyEngine,
    day: number,
    time: string,
    ownerApproved: boolean
  ): TechSpaceActionResult {
    if (!ownerApproved) {
      return {
        ok: false,
        summary: 'Recruiting new technical staff requires explicit World Owner approval.',
      };
    }
    if (!this.scienceCentreBuilt) {
      return {
        ok: false,
        summary: 'Build the Science & Research Centre first before recruiting scientific staff.',
      };
    }
    const nextId = TECH_STAFF_PROFILES_ORDER.find(
      (id) => !this.recruitedTechStaffIds.includes(id)
    );
    if (!nextId) {
      return {
        ok: false,
        summary: 'All 5 Oakridge scientific & aerospace specialists are already recruited.',
      };
    }

    const cost = FACILITY_COSTS.recruit_tech_staff;
    const check = economy.canAffordCost(cost);
    if (!check.ok) {
      return {
        ok: false,
        summary: `Insufficient resources to recruit specialist. Needed: ${check.missing.join(', ')}.`,
      };
    }

    // Deduct recruitment stipend & supplies atomically
    const spent = economy.spendBundleImmediately(
      `recruit-${nextId}`,
      cost,
      `Recruited specialist (${nextId})`,
      day,
      time
    );
    if (!spent.ok) {
      return { ok: false, summary: spent.summary };
    }

    this.recruitedTechStaffIds.push(nextId);
    const labelMap: Record<string, string> = {
      villager_scientist_1: 'Dr. Clara (Chief Scientist)',
      villager_researcher_1: 'Marcus (Materials Researcher)',
      villager_engineer_1: 'Soren (Aerospace Engineer)',
      villager_inventor_1: 'Lyssa (Propulsion Inventor)',
      villager_technician_1: 'Kael (Systems Technician)',
    };
    const recruitedLabel = labelMap[nextId] ?? nextId;
    this.recordMilestone(
      'staff',
      `Recruited ${recruitedLabel}`,
      `${recruitedLabel} joined Oakridge Science & Space Staff (${formatResourceCostBundle(cost)}).`,
      day,
      time
    );
    return {
      ok: true,
      summary: `${recruitedLabel} has joined Oakridge Village and is walking to the Science Centre!`,
    };
  }

  approveSpaceProgramme(day: number, time: string, ownerApproved: boolean): TechSpaceActionResult {
    if (!ownerApproved) {
      return {
        ok: false,
        summary: 'The Oakridge Space Programme cannot begin without explicit World Owner authorization.',
      };
    }
    if (!this.spaceFacilityBuilt) {
      return {
        ok: false,
        summary: 'Construct the 3D Space Research Facility first before launching the Space Programme.',
      };
    }
    if (this.spaceProgrammeApproved) {
      return { ok: false, summary: 'The Oakridge Space Programme is already approved.' };
    }

    this.spaceProgrammeApproved = true;
    this.recordMilestone(
      'spaceship',
      'Oakridge Space Programme Authorized',
      'The World Owner officially authorized spacecraft construction at the Northern Launch Plateau.',
      day,
      time
    );
    return {
      ok: true,
      summary:
        'Oakridge Space Programme authorized! You may now approve Stage 1 (Foundation & Launch Platform) when resources and technologies are ready.',
    };
  }

  // --- Technology Research ---

  canStartResearch(
    techId: TechId,
    economy: VillageEconomyEngine
  ): { ok: boolean; reason?: string } {
    const def = TECH_BY_ID[techId];
    if (!def) return { ok: false, reason: 'Unknown technology.' };
    if (!this.scienceCentreBuilt) {
      return { ok: false, reason: 'Construct the Science & Research Centre first.' };
    }
    if (this.unlockedTechIds.has(techId)) {
      return { ok: false, reason: `${def.name} is already researched.` };
    }
    if (this.activeResearch) {
      return {
        ok: false,
        reason: `Already researching ${TECH_BY_ID[this.activeResearch.techId].name}.`,
      };
    }
    if (def.requiresSpaceFacility && !this.spaceFacilityBuilt) {
      return {
        ok: false,
        reason: `${def.name} requires the Space Research Facility.`,
      };
    }

    const missingPrereqs = def.prerequisites.filter((p) => !this.unlockedTechIds.has(p));
    if (missingPrereqs.length > 0) {
      return {
        ok: false,
        reason: `Requires prerequisites: ${missingPrereqs.map((p) => TECH_BY_ID[p].name).join(', ')}.`,
      };
    }

    // Require at least the materials/gold (or already reserved from prior session)
    if (!this.reservedTechIds.has(techId)) {
      const afford = economy.canAffordCost(def.resourceCost);
      if (!afford.ok) {
        return {
          ok: false,
          reason: `Insufficient resources for ${def.name}. Missing: ${afford.missing.join(', ')}.`,
        };
      }
    }

    return { ok: true };
  }

  startResearch(
    techId: TechId,
    economy: VillageEconomyEngine,
    day: number,
    time: string,
    ownerApproved: boolean
  ): TechSpaceActionResult {
    if (!ownerApproved) {
      return { ok: false, summary: 'Starting technology research requires World Owner approval.' };
    }
    const check = this.canStartResearch(techId, economy);
    if (!check.ok) {
      return { ok: false, summary: check.reason ?? 'Cannot start research.' };
    }

    const def = TECH_BY_ID[techId];
    if (!this.reservedTechIds.has(techId)) {
      const spend = economy.spendBundleImmediately(
        `tech-${techId}`,
        def.resourceCost,
        `Research materials for ${def.name}`,
        day,
        time
      );
      if (!spend.ok) {
        return { ok: false, summary: spend.summary };
      }
      this.reservedTechIds.add(techId);
    }

    // Invest any currently banked RP immediately up to requiredRP
    const initialRp = Math.min(this.researchPoints, def.requiredRP);
    this.researchPoints = Math.max(0, this.researchPoints - initialRp);

    this.activeResearch = {
      techId,
      progress: 0,
      rpInvested: initialRp,
      rpRequired: def.requiredRP,
      startedAtDay: day,
      startedAtTime: time,
      pausedReason: null,
    };

    return {
      ok: true,
      summary: `Research started on ${def.name} (${Math.floor(initialRp)}/${def.requiredRP} RP funded). Scientists are now researching at the Science Centre!`,
    };
  }

  // --- Advanced Manufacturing ---

  canStartManufacturing(
    recipeId: string,
    economy: VillageEconomyEngine
  ): { ok: boolean; reason?: string } {
    const recipe = RECIPE_BY_ID[recipeId];
    if (!recipe) return { ok: false, reason: 'Unknown manufacturing recipe.' };
    if (!this.scienceCentreBuilt) {
      return { ok: false, reason: 'Build the Science & Research Centre first.' };
    }
    if (recipe.requiresSpaceFacility && !this.spaceFacilityBuilt) {
      return {
        ok: false,
        reason: `${recipe.outputName} requires the Space Research Facility.`,
      };
    }
    const missingTech = recipe.requiredTechIds.filter((t) => !this.unlockedTechIds.has(t));
    if (missingTech.length > 0) {
      return {
        ok: false,
        reason: `Requires technology: ${missingTech.map((t) => TECH_BY_ID[t].name).join(', ')}.`,
      };
    }
    if (this.manufacturingQueue.length >= 4) {
      return { ok: false, reason: 'Manufacturing queue is full (max 4 active batches).' };
    }

    const bonusQty = this.unlockedTechIds.has('automated_production') ? 1 : 0;
    const freeSpace =
      economy.getCapacity(recipe.outputResourceId) - economy.getQuantity(recipe.outputResourceId);
    if (freeSpace < recipe.outputQuantity + bonusQty) {
      return {
        ok: false,
        reason: `Oakridge Warehouse storage for ${recipe.outputName} is full.`,
      };
    }

    const bundle: ResourceCostBundle = {
      gold: recipe.goldCost,
      resources: recipe.inputs,
    };
    const afford = economy.canAffordCost(bundle);
    if (!afford.ok) {
      return {
        ok: false,
        reason: `Insufficient warehouse inputs for ${recipe.outputName}. Missing: ${afford.missing.join(', ')}.`,
      };
    }
    return { ok: true };
  }

  startManufacturing(
    recipeId: string,
    economy: VillageEconomyEngine,
    day: number,
    time: string,
    ownerApproved: boolean
  ): TechSpaceActionResult {
    if (!ownerApproved) {
      return {
        ok: false,
        summary: 'Starting advanced manufacturing requires World Owner approval.',
      };
    }
    const check = this.canStartManufacturing(recipeId, economy);
    if (!check.ok) {
      return { ok: false, summary: check.reason ?? 'Cannot start manufacturing.' };
    }

    const recipe = RECIPE_BY_ID[recipeId];
    const jobId = `mfg-${recipeId}-${Date.now()}-${this.seq++}`;
    const bundle: ResourceCostBundle = {
      gold: recipe.goldCost,
      resources: recipe.inputs,
    };

    const spend = economy.spendBundleImmediately(
      jobId,
      bundle,
      `Manufacturing batch: ${recipe.outputName}`,
      day,
      time
    );
    if (!spend.ok) {
      return { ok: false, summary: spend.summary };
    }

    const bonusQty = this.unlockedTechIds.has('automated_production') ? 1 : 0;
    this.manufacturingQueue.push({
      id: jobId,
      recipeId: recipe.id,
      outputResourceId: recipe.outputResourceId,
      outputName: recipe.outputName,
      outputQuantity: recipe.outputQuantity + bonusQty,
      progress: 0,
      durationSec: recipe.durationSec,
      pausedReason: null,
    });

    return {
      ok: true,
      summary: `Queued manufacturing of +${recipe.outputQuantity + bonusQty} ${recipe.outputName} (consumed ${formatResourceCostBundle(bundle)}).`,
    };
  }

  // --- 8-Stage Spaceship Construction ---

  canStartNextSpaceshipStage(
    economy: VillageEconomyEngine
  ): { ok: boolean; nextStage?: number; reason?: string; missingResources?: string[]; missingTechs?: string[] } {
    if (!this.spaceProgrammeApproved) {
      return {
        ok: false,
        reason: 'Approve the Oakridge Space Programme first (requires Space Research Facility).',
      };
    }
    if (this.spaceshipStage >= 8) {
      return { ok: false, reason: 'All 8 spacecraft construction stages are complete!' };
    }
    if (this.activeStageBuild) {
      return {
        ok: false,
        reason: `${this.activeStageBuild.name} is already under construction (${Math.round(this.activeStageBuild.progress * 100)}%).`,
      };
    }

    const nextStage = (this.spaceshipStage + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
    const spec = getSpaceshipStageSpec(nextStage);
    if (!spec) return { ok: false, reason: 'Invalid spaceship stage.' };

    const missingTechs = spec.requiredTechIds
      .filter((t) => !this.unlockedTechIds.has(t))
      .map((t) => TECH_BY_ID[t].name);
    if (missingTechs.length > 0) {
      return {
        ok: false,
        nextStage,
        missingTechs,
        reason: `Missing required technologies for Stage ${nextStage}: ${missingTechs.join(', ')}.`,
      };
    }

    if (!this.reservedStageNumbers.has(nextStage)) {
      const afford = economy.canAffordCost(spec.cost);
      if (!afford.ok) {
        return {
          ok: false,
          nextStage,
          missingResources: afford.missing,
          reason: `Insufficient materials for Stage ${nextStage}. Still needed: ${afford.missing.join(', ')}.`,
        };
      }
    }

    return { ok: true, nextStage };
  }

  approveNextSpaceshipStage(
    economy: VillageEconomyEngine,
    day: number,
    time: string,
    ownerApproved: boolean
  ): TechSpaceActionResult {
    if (!ownerApproved) {
      return {
        ok: false,
        summary: 'Each spaceship construction stage requires explicit World Owner authorization.',
      };
    }
    const check = this.canStartNextSpaceshipStage(economy);
    if (!check.ok || !check.nextStage) {
      return { ok: false, summary: check.reason ?? 'Cannot start next spaceship stage.' };
    }

    const stageNum = check.nextStage as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
    const spec = getSpaceshipStageSpec(stageNum)!;

    // Idempotent reservation — never deducts twice even across retries/reloads
    if (!this.reservedStageNumbers.has(stageNum) && !this.completedStageNumbers.has(stageNum)) {
      const reserve = economy.reserveForTask(
        `spaceship-stage-${stageNum}`,
        'advance_spaceship_stage',
        spec.cost,
        day,
        time
      );
      if (!reserve.ok) {
        return { ok: false, summary: reserve.summary };
      }
      this.reservedStageNumbers.add(stageNum);
    }

    const compositeBonus = this.unlockedTechIds.has('composite_materials') ? 0.85 : 1.0;
    this.activeStageBuild = {
      stage: stageNum,
      name: spec.name,
      progress: 0,
      durationSec: Math.max(6, Math.round(spec.durationSec * compositeBonus)),
      workersOnSite: 0,
      pausedReason: 'Waiting for engineers & builders to arrive at the Launch Site...',
      startedAtDay: day,
      startedAtTime: time,
    };

    return {
      ok: true,
      summary: `Approved ${spec.name}! Engineers and builders are heading to the Launch Plateau (reserved ${formatResourceCostBundle(spec.cost)}).`,
    };
  }

  // --- Final Inspection & Launch Authorization ---

  evaluateLaunchInspection(): LaunchInspectionReport {
    const stage = this.spaceshipStage;
    const missingTechs = LAUNCH_REQUIRED_TECHS.filter((t) => !this.unlockedTechIds.has(t)).map(
      (t) => TECH_BY_ID[t].name
    );

    const checks: LaunchInspectionCheck[] = [
      {
        id: 'hull_completion',
        label: 'Hull & Structural Frame',
        passed: stage >= 3,
        detail: stage >= 3 ? 'Main truss & heat-shielded hull verified' : `Requires Stage 3 (currently Stage ${stage})`,
      },
      {
        id: 'engine_installation',
        label: 'Engine Installation',
        passed: stage >= 4,
        detail: stage >= 4 ? 'Orbital main thruster cluster mounted' : 'Stage 4 engines not yet installed',
      },
      {
        id: 'energy_systems',
        label: 'Energy & Electrical Systems',
        passed: stage >= 5,
        detail: stage >= 5 ? 'Reactor rings & power bus online' : 'Stage 5 electrical systems incomplete',
      },
      {
        id: 'navigation_comms',
        label: 'Navigation & Communication',
        passed: stage >= 6,
        detail: stage >= 6 ? 'Star-tracker & orbital telemetry verified' : 'Stage 6 avionics not installed',
      },
      {
        id: 'life_support',
        label: 'Life-Support Systems',
        passed: stage >= 7,
        detail: stage >= 7 ? 'Pressurized cabin & oxygen scrubbers nominal' : 'Stage 7 life support incomplete',
      },
      {
        id: 'final_assembly',
        label: 'Final Assembly & Inspection',
        passed: stage >= 8,
        detail: stage >= 8 ? 'Scaffolding cleared; flight integration complete' : 'Stage 8 final assembly incomplete',
      },
      {
        id: 'required_technologies',
        label: 'Required Space Technologies',
        passed: missingTechs.length === 0,
        detail:
          missingTechs.length === 0
            ? 'All 8 flight-critical technologies unlocked'
            : `Missing: ${missingTechs.slice(0, 3).join(', ')}${missingTechs.length > 3 ? ` (+${missingTechs.length - 3} more)` : ''}`,
      },
      {
        id: 'launch_platform_readiness',
        label: 'Launch Platform & Security',
        passed: this.spaceProgrammeApproved && this.launchSiteSecured,
        detail:
          this.spaceProgrammeApproved && this.launchSiteSecured
            ? 'Space Programme approved & Launch Perimeter secured by Commander Lyra'
            : !this.spaceProgrammeApproved
              ? 'Space Programme not authorized'
              : 'Commander Lyra must secure the Launch Site perimeter first',
      },
    ];

    const blockingReasons = checks.filter((c) => !c.passed).map((c) => `${c.label}: ${c.detail}`);
    return {
      readyForLaunch: blockingReasons.length === 0,
      passedCount: checks.filter((c) => c.passed).length,
      totalChecks: checks.length,
      checks,
      blockingReasons,
    };
  }

  authorizeLaunch(day: number, time: string, ownerApproved: boolean): TechSpaceActionResult {
    if (!ownerApproved) {
      return { ok: false, summary: 'Space launch requires explicit World Owner authorization.' };
    }
    if (this.launchPhase !== 'idle' && this.launchPhase !== 'orbit') {
      return { ok: false, summary: 'Launch sequence is already underway!' };
    }

    const report = this.evaluateLaunchInspection();
    if (!report.readyForLaunch) {
      return {
        ok: false,
        summary: `Launch blocked by Final Inspection (${report.passedCount}/${report.totalChecks} checks passed). First issue: ${report.blockingReasons[0]}`,
      };
    }

    this.launchPhase = 'countdown';
    this.launchCountdownSec = LAUNCH_COUNTDOWN_DURATION_SEC;
    this.launchPhaseElapsedSec = 0;

    this.recordMilestone(
      'launch',
      'Space Launch Authorized!',
      'World Owner authorized liftoff of the Oakridge Explorer. Ignition countdown started!',
      day,
      time
    );
    return {
      ok: true,
      summary: 'Final Inspection PASSED! T-minus 5 seconds to engine ignition and liftoff!',
    };
  }

  resetLaunchToPad(): void {
    this.launchPhase = 'idle';
    this.launchCountdownSec = 0;
    this.launchPhaseElapsedSec = 0;
  }

  // --- Simulation Tick ---

  update(params: {
    dtSec: number;
    activeScientistsWorking: number;
    engineersOnLaunchSite: number;
    economy: VillageEconomyEngine;
    day: number;
    time: string;
  }): {
    completedTech?: TechId;
    completedManufacturing?: { resourceId: ResourceId; amount: number; name: string };
    completedSpaceshipStage?: number;
    enteredOrbitNow?: boolean;
  } {
    const { dtSec, activeScientistsWorking, engineersOnLaunchSite, economy, day, time } = params;
    const out: {
      completedTech?: TechId;
      completedManufacturing?: { resourceId: ResourceId; amount: number; name: string };
      completedSpaceshipStage?: number;
      enteredOrbitNow?: boolean;
    } = {};

    if (dtSec <= 0) return out;

    this.lastActiveScientists = this.scienceCentreBuilt ? activeScientistsWorking : 0;

    // 1. Research Point Generation — STRICTLY tied to built Science Centre + actively working scientists
    let rpPerSec = 0;
    if (this.scienceCentreBuilt && activeScientistsWorking > 0) {
      const basePerScientistPerSec = 0.42; // ~25 RP/min per scientist
      let facilityMult = 1.0;
      if (this.scienceCentreExpanded) facilityMult += 0.45;
      if (this.spaceFacilityBuilt) facilityMult += 0.35;
      if (this.unlockedTechIds.has('electrical_power_systems')) facilityMult += 0.15;
      if (this.unlockedTechIds.has('advanced_machinery')) facilityMult += 0.15;
      rpPerSec = activeScientistsWorking * basePerScientistPerSec * facilityMult;
    }
    this.lastRpRatePerMin = Math.round(rpPerSec * 60 * 10) / 10;

    if (rpPerSec > 0) {
      const rpGain = rpPerSec * dtSec;
      const cap = this.getResearchPointsCap();
      this.researchPoints = Math.min(cap, this.researchPoints + rpGain);
    }

    // 2. Active Technology Research Progression
    if (this.activeResearch) {
      const def = TECH_BY_ID[this.activeResearch.techId];
      if (!this.scienceCentreBuilt || activeScientistsWorking <= 0) {
        this.activeResearch.pausedReason =
          'Paused — waiting for scientists to work at the Science Centre (resting or off-shift).';
      } else {
        this.activeResearch.pausedReason = null;
        // Transfer banked RP toward active research
        const rpNeeded = Math.max(0, this.activeResearch.rpRequired - this.activeResearch.rpInvested);
        if (rpNeeded > 0 && this.researchPoints > 0) {
          const transfer = Math.min(this.researchPoints, rpNeeded);
          this.researchPoints -= transfer;
          this.activeResearch.rpInvested += transfer;
        }

        const rpRatio = Math.min(1, this.activeResearch.rpInvested / Math.max(1, def.requiredRP));
        const teamMult = 1 + Math.max(0, activeScientistsWorking - 1) * 0.28;
        const timeStep = (dtSec * teamMult) / Math.max(4, def.researchDurationSec);
        // Progress advances up to funded RP ratio (never finishes until 100% RP earned!)
        this.activeResearch.progress = Math.min(rpRatio, this.activeResearch.progress + timeStep);

        if (
          this.activeResearch.rpInvested >= def.requiredRP - 0.01 &&
          this.activeResearch.progress >= 0.999
        ) {
          const finishedId = this.activeResearch.techId;
          this.unlockedTechIds.add(finishedId);
          this.activeResearch = null;
          out.completedTech = finishedId;
          this.recordMilestone(
            'research',
            `Researched ${def.name}`,
            `${def.name} unlocked! ${def.unlockEffects.join('; ')}.`,
            day,
            time
          );
        }
      }
    }

    // 3. Advanced Manufacturing Queue Progression
    if (this.manufacturingQueue.length > 0) {
      const job = this.manufacturingQueue[0];
      const staffActive = activeScientistsWorking > 0 || economy.isWorkshopBuilt();
      if (!staffActive) {
        job.pausedReason = 'Waiting for daytime technician/workshop shift.';
      } else {
        job.pausedReason = null;
        let speedMult = 1 + Math.max(0, activeScientistsWorking - 1) * 0.18;
        if (this.unlockedTechIds.has('advanced_generators')) speedMult += 0.2;
        if (this.unlockedTechIds.has('advanced_machinery')) speedMult += 0.25;
        if (this.spaceFacilityBuilt) speedMult += 0.15;

        job.progress = Math.min(1, job.progress + (dtSec * speedMult) / Math.max(4, job.durationSec));
        if (job.progress >= 1) {
          const delivered = economy.addToWarehouse(job.outputResourceId, job.outputQuantity, {
            npcName: 'Oakridge Lab',
            occupation: 'technician',
            day,
            time,
            note: `Manufactured ${job.outputName}`,
          });
          if (delivered.added > 0) {
            this.manufacturingQueue.shift();
            this.completedManufacturingCount += 1;
            out.completedManufacturing = {
              resourceId: job.outputResourceId,
              amount: delivered.added,
              name: job.outputName,
            };
            this.recordMilestone(
              'manufacture',
              `Manufactured +${delivered.added} ${job.outputName}`,
              `Delivered +${delivered.added} ${job.outputName} to Oakridge Warehouse.`,
              day,
              time
            );
          } else {
            job.pausedReason = `Warehouse storage full for ${job.outputName}!`;
          }
        }
      }
    }

    // 4. Physical 8-Stage Spaceship Construction Progression
    if (this.activeStageBuild) {
      this.activeStageBuild.workersOnSite = engineersOnLaunchSite;
      if (engineersOnLaunchSite <= 0) {
        this.activeStageBuild.pausedReason =
          'Waiting for assigned engineers/builders to arrive at the Launch Site...';
      } else {
        this.activeStageBuild.pausedReason = null;
        const crewMult = 1 + Math.max(0, engineersOnLaunchSite - 1) * 0.3;
        this.activeStageBuild.progress = Math.min(
          1,
          this.activeStageBuild.progress + (dtSec * crewMult) / Math.max(5, this.activeStageBuild.durationSec)
        );

        if (this.activeStageBuild.progress >= 1) {
          const finishedStage = this.activeStageBuild.stage;
          const finishedName = this.activeStageBuild.name;
          // Finalize reserved materials ONCE (idempotent!)
          if (!this.completedStageNumbers.has(finishedStage)) {
            economy.finalizeTaskReservation(
              `spaceship-stage-${finishedStage}`,
              finishedName,
              day,
              time
            );
            this.completedStageNumbers.add(finishedStage);
          }
          if (finishedStage > this.spaceshipStage) {
            this.spaceshipStage = finishedStage;
          }
          this.activeStageBuild = null;
          out.completedSpaceshipStage = finishedStage;
          this.recordMilestone(
            'spaceship',
            `${finishedName} Complete`,
            `Spaceship construction reached Stage ${finishedStage}/8 on the Oakridge Launch Pad!`,
            day,
            time
          );
        }
      }
    }

    // 5. Launch Sequence State Machine (countdown -> ignition -> liftoff -> orbit)
    if (this.launchPhase === 'countdown') {
      this.launchCountdownSec = Math.max(0, this.launchCountdownSec - dtSec);
      this.launchPhaseElapsedSec += dtSec;
      if (this.launchCountdownSec <= 0) {
        this.launchPhase = 'ignition';
        this.launchPhaseElapsedSec = 0;
      }
    } else if (this.launchPhase === 'ignition') {
      this.launchPhaseElapsedSec += dtSec;
      if (this.launchPhaseElapsedSec >= LAUNCH_IGNITION_DURATION_SEC) {
        this.launchPhase = 'liftoff';
        this.launchPhaseElapsedSec = 0;
      }
    } else if (this.launchPhase === 'liftoff') {
      this.launchPhaseElapsedSec += dtSec;
      if (this.launchPhaseElapsedSec >= LAUNCH_LIFTOFF_DURATION_SEC) {
        this.launchPhase = 'orbit';
        this.hasLaunchedOnce = true;
        out.enteredOrbitNow = true;
        this.recordMilestone(
          'launch',
          'Orbit Achieved!',
          'Oakridge Explorer cleared the atmosphere and entered planetary orbit!',
          day,
          time
        );
      }
    }

    return out;
  }

  getLaunchVisualProgress(): number {
    if (this.launchPhase === 'ignition') {
      return Math.min(1, this.launchPhaseElapsedSec / LAUNCH_IGNITION_DURATION_SEC);
    }
    if (this.launchPhase === 'liftoff') {
      return Math.min(1, this.launchPhaseElapsedSec / LAUNCH_LIFTOFF_DURATION_SEC);
    }
    if (this.launchPhase === 'orbit') return 1;
    return 0;
  }

  getSnapshot(): TechSpaceSnapshot {
    return {
      scienceCentreBuilt: this.scienceCentreBuilt,
      scienceCentreExpanded: this.scienceCentreExpanded,
      spaceFacilityBuilt: this.spaceFacilityBuilt,
      spaceProgrammeApproved: this.spaceProgrammeApproved,
      researchSecurityActive: this.researchSecurityActive,
      launchSiteSecured: this.launchSiteSecured,
      recruitedTechStaffIds: [...this.recruitedTechStaffIds],
      researchPoints: this.getResearchPoints(),
      researchPointsCap: this.getResearchPointsCap(),
      rpRatePerMin: this.lastRpRatePerMin,
      activeScientistsWorking: this.lastActiveScientists,
      totalTechStaff: this.recruitedTechStaffIds.length,
      unlockedTechIds: this.getUnlockedTechIds(),
      totalTechCount: TECHNOLOGY_CATALOG.length,
      activeResearch: this.activeResearch ? { ...this.activeResearch } : null,
      manufacturingQueue: this.manufacturingQueue.map((j) => ({ ...j })),
      completedManufacturingCount: this.completedManufacturingCount,
      spaceshipStage: this.spaceshipStage,
      activeStageBuild: this.activeStageBuild ? { ...this.activeStageBuild } : null,
      inspection: this.evaluateLaunchInspection(),
      launchPhase: this.launchPhase,
      launchCountdownSec: Math.ceil(this.launchCountdownSec * 10) / 10,
      launchProgress: this.getLaunchVisualProgress(),
      hasLaunchedOnce: this.hasLaunchedOnce,
      recentMilestones: this.milestones.slice(-10).map((m) => ({ ...m })),
    };
  }

  private recordMilestone(
    kind: TechMilestoneRecord['kind'],
    title: string,
    summary: string,
    day: number,
    time: string
  ): void {
    this.milestones.push({
      id: `tm-${Date.now()}-${this.seq++}`,
      kind,
      title,
      summary,
      day,
      time,
    });
    if (this.milestones.length > 24) {
      this.milestones = this.milestones.slice(-24);
    }
  }

  exportState(): SavedTechSpaceState {
    return {
      scienceCentreBuilt: this.scienceCentreBuilt,
      scienceCentreExpanded: this.scienceCentreExpanded,
      spaceFacilityBuilt: this.spaceFacilityBuilt,
      spaceProgrammeApproved: this.spaceProgrammeApproved,
      researchSecurityActive: this.researchSecurityActive,
      launchSiteSecured: this.launchSiteSecured,
      recruitedTechStaffIds: [...this.recruitedTechStaffIds],
      researchPoints: Math.round(this.researchPoints * 100) / 100,
      unlockedTechIds: Array.from(this.unlockedTechIds),
      reservedTechIds: Array.from(this.reservedTechIds),
      activeResearch: this.activeResearch ? { ...this.activeResearch } : null,
      manufacturingQueue: this.manufacturingQueue.map((j) => ({ ...j })),
      completedManufacturingCount: this.completedManufacturingCount,
      spaceshipStage: this.spaceshipStage,
      reservedStageNumbers: Array.from(this.reservedStageNumbers),
      completedStageNumbers: Array.from(this.completedStageNumbers),
      activeStageBuild: this.activeStageBuild ? { ...this.activeStageBuild } : null,
      hasLaunchedOnce: this.hasLaunchedOnce,
      recentMilestones: this.milestones.slice(-20).map((m) => ({ ...m })),
    };
  }

  restoreState(saved: SavedTechSpaceState | undefined): void {
    if (!saved) return;
    this.scienceCentreBuilt = Boolean(saved.scienceCentreBuilt);
    this.scienceCentreExpanded = Boolean(saved.scienceCentreExpanded) && this.scienceCentreBuilt;
    this.spaceFacilityBuilt = Boolean(saved.spaceFacilityBuilt);
    this.spaceProgrammeApproved = Boolean(saved.spaceProgrammeApproved) && this.spaceFacilityBuilt;
    this.researchSecurityActive = Boolean(saved.researchSecurityActive);
    this.launchSiteSecured = Boolean(saved.launchSiteSecured);

    this.recruitedTechStaffIds = Array.isArray(saved.recruitedTechStaffIds)
      ? saved.recruitedTechStaffIds.filter((id): id is string =>
          (TECH_STAFF_PROFILES_ORDER as readonly string[]).includes(id)
        )
      : [];
    if (this.scienceCentreBuilt && !this.recruitedTechStaffIds.includes('villager_scientist_1')) {
      this.recruitedTechStaffIds.unshift('villager_scientist_1');
    }

    this.researchPoints =
      typeof saved.researchPoints === 'number' && Number.isFinite(saved.researchPoints)
        ? Math.max(0, Math.min(this.getResearchPointsCap(), saved.researchPoints))
        : 0;

    const validTechSet = new Set<string>(TECHNOLOGY_CATALOG.map((t) => t.id));
    this.unlockedTechIds = new Set(
      Array.isArray(saved.unlockedTechIds)
        ? saved.unlockedTechIds.filter((id): id is TechId => validTechSet.has(id))
        : []
    );
    this.reservedTechIds = new Set(
      Array.isArray(saved.reservedTechIds)
        ? saved.reservedTechIds.filter((id): id is TechId => validTechSet.has(id))
        : []
    );

    this.activeResearch =
      saved.activeResearch && validTechSet.has(saved.activeResearch.techId)
        ? { ...saved.activeResearch }
        : null;

    this.manufacturingQueue = Array.isArray(saved.manufacturingQueue)
      ? saved.manufacturingQueue
          .filter((j) => j && typeof j.recipeId === 'string' && Boolean(RECIPE_BY_ID[j.recipeId]))
          .slice(0, 4)
          .map((j) => ({ ...j }))
      : [];
    this.completedManufacturingCount =
      typeof saved.completedManufacturingCount === 'number' &&
      Number.isFinite(saved.completedManufacturingCount)
        ? Math.max(0, Math.floor(saved.completedManufacturingCount))
        : 0;

    const stageRaw =
      typeof saved.spaceshipStage === 'number' && Number.isFinite(saved.spaceshipStage)
        ? Math.max(0, Math.min(8, Math.floor(saved.spaceshipStage)))
        : 0;
    this.spaceshipStage = stageRaw as SpaceshipStageIndex;

    this.reservedStageNumbers = new Set(
      Array.isArray(saved.reservedStageNumbers)
        ? saved.reservedStageNumbers.filter((n) => typeof n === 'number' && n >= 1 && n <= 8)
        : []
    );
    this.completedStageNumbers = new Set(
      Array.isArray(saved.completedStageNumbers)
        ? saved.completedStageNumbers.filter((n) => typeof n === 'number' && n >= 1 && n <= 8)
        : []
    );
    // Guarantee every already-completed stage is recorded as completed for idempotency
    for (let s = 1; s <= this.spaceshipStage; s++) {
      this.completedStageNumbers.add(s);
      this.reservedStageNumbers.add(s);
    }

    this.activeStageBuild =
      saved.activeStageBuild &&
      typeof saved.activeStageBuild.stage === 'number' &&
      saved.activeStageBuild.stage > this.spaceshipStage &&
      saved.activeStageBuild.stage <= 8
        ? { ...saved.activeStageBuild }
        : null;

    this.hasLaunchedOnce = Boolean(saved.hasLaunchedOnce);
    this.launchPhase = 'idle';
    this.launchCountdownSec = 0;
    this.launchPhaseElapsedSec = 0;

    this.milestones = Array.isArray(saved.recentMilestones)
      ? saved.recentMilestones.slice(-20).map((m) => ({ ...m }))
      : [];
  }
}

export function getResourceDisplayName(id: ResourceId): string {
  return RESOURCE_BY_ID[id]?.name ?? id;
}

export { MANUFACTURING_RECIPES, SPACESHIP_STAGES, TECHNOLOGY_CATALOG };
