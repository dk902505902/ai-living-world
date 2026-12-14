import {
  formatResourceCostBundle,
  getConstructionCostForAction,
} from '../economy/ResourceCatalog';
import { VillageEconomyEngine } from '../economy/VillageEconomyEngine';
import {
  PendingVillageOrder,
  VillageActionExecutionResult,
  VillageOrderActionId,
  VillageOrderParams,
} from '../future-ai/actions/VillageActionTypes';
import { LeadershipCharacterId } from '../future-ai/types/LeadershipAITypes';
import {
  VILLAGE_EXPANSION_PLOTS,
  VILLAGE_LAUNCH_PAD_DEF,
  VILLAGE_SCIENCE_CENTRE_DEF,
  VILLAGE_SPACE_FACILITY_DEF,
  VILLAGE_STORAGE_ANNEX_DEF,
  VILLAGE_WORKSHOP_DEF,
  VILLAGER_STATIONS,
  VillageDynamicState,
} from '../world/regions/VillageMapData';
import { WeatherType } from '../world/weather/WeatherTypes';
import {
  DEFAULT_VILLAGE_RESOURCES,
  LeadershipDecisionRecord,
  SavedCivilizationState,
  TaskAuthorityLevel,
  VillageResources,
  VillageTask,
} from './VillageCivilizationTypes';
import { ALL_OAKRIDGE_PROFILES } from './VillagerScheduleEngine';

export interface TaskActionSpec {
  actionId: VillageOrderActionId;
  allowedLeader: LeadershipCharacterId;
  authorityLevel: TaskAuthorityLevel;
  assignedNpcIds: string[];
  defaultStationId: string;
  durationSec: number;
}

const TASK_ACTION_SPECS: Record<VillageOrderActionId, TaskActionSpec> = {
  build_houses: {
    actionId: 'build_houses',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1'],
    defaultStationId: 'builder_yard',
    durationSec: 15,
  },
  improve_marketplace: {
    actionId: 'improve_marketplace',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_merchant_1'],
    defaultStationId: 'marketplace_west',
    durationSec: 12,
  },
  build_workshop: {
    actionId: 'build_workshop',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_blacksmith_1'],
    defaultStationId: 'builder_yard',
    durationSec: 16,
  },
  build_storage_annex: {
    actionId: 'build_storage_annex',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1'],
    defaultStationId: 'warehouse',
    durationSec: 15,
  },
  boost_food_harvest: {
    actionId: 'boost_food_harvest',
    allowedLeader: 'mayor',
    authorityLevel: 'leader_routine',
    assignedNpcIds: ['villager_farmer_1', 'villager_farmer_2'],
    defaultStationId: 'farm_plot',
    durationSec: 11,
  },
  prepare_trade_event: {
    actionId: 'prepare_trade_event',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_merchant_1', 'villager_merchant_2'],
    defaultStationId: 'marketplace_south',
    durationSec: 12,
  },
  gather_villagers: {
    actionId: 'gather_villagers',
    allowedLeader: 'mayor',
    authorityLevel: 'leader_routine',
    assignedNpcIds: [
      'villager_citizen_1',
      'villager_citizen_2',
      'villager_farmer_1',
      'villager_merchant_2',
    ],
    defaultStationId: 'town_square',
    durationSec: 10,
  },
  assign_guards: {
    actionId: 'assign_guards',
    allowedLeader: 'commander',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_guard_1', 'villager_guard_2'],
    defaultStationId: 'north_gate_watch',
    durationSec: 8,
  },
  storm_defense_watch: {
    actionId: 'storm_defense_watch',
    allowedLeader: 'commander',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_guard_1', 'villager_guard_2'],
    defaultStationId: 'commander_post',
    durationSec: 8,
  },
  security_response_sweep: {
    actionId: 'security_response_sweep',
    allowedLeader: 'commander',
    authorityLevel: 'leader_routine',
    assignedNpcIds: ['villager_guard_1', 'villager_guard_2'],
    defaultStationId: 'north_gate_watch',
    durationSec: 11,
  },
  // Phase 8 + Phase 9 Technology & Space Programme Orders
  build_science_centre: {
    actionId: 'build_science_centre',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_blacksmith_1'],
    defaultStationId: 'science_centre',
    durationSec: 14,
  },
  expand_science_centre: {
    actionId: 'expand_science_centre',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_blacksmith_1'],
    defaultStationId: 'science_centre',
    durationSec: 15,
  },
  recruit_tech_staff: {
    actionId: 'recruit_tech_staff',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_citizen_1'],
    defaultStationId: 'town_hall_steps',
    durationSec: 6,
  },
  build_space_facility: {
    actionId: 'build_space_facility',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_blacksmith_1'],
    defaultStationId: 'space_facility',
    durationSec: 16,
  },
  approve_space_programme: {
    actionId: 'approve_space_programme',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_citizen_1'],
    defaultStationId: 'town_hall_steps',
    durationSec: 5,
  },
  advance_spaceship_stage: {
    actionId: 'advance_spaceship_stage',
    allowedLeader: 'mayor',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_builder_1', 'villager_engineer_1'],
    defaultStationId: 'launch_pad',
    durationSec: 12,
  },
  secure_research_centre: {
    actionId: 'secure_research_centre',
    allowedLeader: 'commander',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_guard_1', 'villager_guard_2'],
    defaultStationId: 'science_centre',
    durationSec: 9,
  },
  secure_launch_site: {
    actionId: 'secure_launch_site',
    allowedLeader: 'commander',
    authorityLevel: 'owner_approval_required',
    assignedNpcIds: ['villager_guard_1', 'villager_guard_2'],
    defaultStationId: 'launch_security_post',
    durationSec: 10,
  },
};

function clampResource(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function resolveNpcNames(ids: string[]): string[] {
  return ids.map(
    (id) => ALL_OAKRIDGE_PROFILES.find((p) => p.id === id)?.name ?? id
  );
}

function makeTaskId(actionId: string): string {
  return `task-${actionId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface NpcPositionMap {
  [npcId: string]: { x: number; z: number };
}

export interface CoordinatorUpdateResult {
  completedTasks: VillageTask[];
  activeConstructionPlotIndex: number | null;
  activeEconomicConstructionSite: 'workshop' | 'storage_annex' | null;
  activeTechConstructionSite: 'science_centre' | 'expand_science_centre' | 'space_facility' | null;
}

/**
 * Authoritative Phase 6 Village Task & Authority Coordinator.
 * - Enforces World Owner supreme authority: major projects CANNOT start without approval.
 * - Enforces Leader domain boundaries (Mayor = civic/economy, Commander = guards/security).
 * - Advances task progress ONLY while assigned NPCs physically arrive and work at the target site.
 * - Tracks village resources, leadership decisions, and clean save/restore state.
 */
export class VillageTaskCoordinator {
  private resources: VillageResources = { ...DEFAULT_VILLAGE_RESOURCES };
  private harvestBoostActive = false;
  private tradeEventActive = false;
  private tasks: VillageTask[] = [];
  private decisions: LeadershipDecisionRecord[] = [];
  private proposalCooldownSec = 18;

  getResources(): VillageResources {
    return { ...this.resources };
  }

  isHarvestBoostActive(): boolean {
    return this.harvestBoostActive;
  }

  isTradeEventActive(): boolean {
    return this.tradeEventActive;
  }

  getTasks(): VillageTask[] {
    return this.tasks.map((t) => ({ ...t, params: { ...t.params } }));
  }

  getPendingProposals(): VillageTask[] {
    return this.tasks
      .filter((t) => t.status === 'pending_approval')
      .map((t) => ({ ...t, params: { ...t.params } }));
  }

  getActiveTasks(): VillageTask[] {
    return this.tasks
      .filter((t) => t.status === 'assigned' || t.status === 'in_progress')
      .map((t) => ({ ...t, params: { ...t.params } }));
  }

  getCompletedTasks(): VillageTask[] {
    return this.tasks
      .filter((t) => t.status === 'completed')
      .slice(-12)
      .map((t) => ({ ...t, params: { ...t.params } }));
  }

  getRecentDecisions(): LeadershipDecisionRecord[] {
    return this.decisions.slice(-12).map((d) => ({ ...d }));
  }

  getActiveTaskForNpc(npcId: string): VillageTask | null {
    return (
      this.tasks.find(
        (t) =>
          (t.status === 'assigned' || t.status === 'in_progress') &&
          t.assignedNpcIds.includes(npcId)
      ) ?? null
    );
  }

  getActiveConstructionPlotIndex(): number | null {
    const buildTask = this.tasks.find(
      (t) =>
        t.actionId === 'build_houses' &&
        (t.status === 'assigned' || t.status === 'in_progress') &&
        typeof t.constructionPlotIndex === 'number'
    );
    return buildTask?.constructionPlotIndex ?? null;
  }

  getActiveEconomicConstructionSite(): 'workshop' | 'storage_annex' | null {
    const econTask = this.tasks.find(
      (t) =>
        (t.actionId === 'build_workshop' || t.actionId === 'build_storage_annex') &&
        (t.status === 'assigned' || t.status === 'in_progress')
    );
    if (!econTask) return null;
    return econTask.actionId === 'build_workshop' ? 'workshop' : 'storage_annex';
  }

  getActiveTechConstructionSite():
    | 'science_centre'
    | 'expand_science_centre'
    | 'space_facility'
    | null {
    const techTask = this.tasks.find(
      (t) =>
        (t.actionId === 'build_science_centre' ||
          t.actionId === 'expand_science_centre' ||
          t.actionId === 'build_space_facility') &&
        (t.status === 'assigned' || t.status === 'in_progress')
    );
    if (!techTask) return null;
    if (techTask.actionId === 'build_science_centre') return 'science_centre';
    if (techTask.actionId === 'expand_science_centre') return 'expand_science_centre';
    return 'space_facility';
  }

  /**
   * Resolves the physical 3D work coordinates for a given action + village state.
   */
  private resolveTaskTarget(
    actionId: VillageOrderActionId,
    params: VillageOrderParams,
    villageState: VillageDynamicState
  ): { stationId: string; x: number; z: number; constructionPlotIndex?: number } {
    if (actionId === 'build_houses') {
      const plotIdx = Math.min(
        VILLAGE_EXPANSION_PLOTS.length - 1,
        Math.max(0, villageState.builtHouses)
      );
      const plot = VILLAGE_EXPANSION_PLOTS[plotIdx];
      // Stand safely outside the plot perimeter while hammering the scaffold
      const standOffsetZ = plot.z < 0 ? plot.depth * 0.5 + 1.8 : -(plot.depth * 0.5 + 1.8);
      return {
        stationId: plot.id,
        x: plot.x,
        z: plot.z + standOffsetZ,
        constructionPlotIndex: plotIdx,
      };
    }

    if (actionId === 'build_workshop') {
      return {
        stationId: VILLAGE_WORKSHOP_DEF.id,
        x: VILLAGE_WORKSHOP_DEF.x + VILLAGE_WORKSHOP_DEF.depth * 0.5 + 1.9,
        z: VILLAGE_WORKSHOP_DEF.z,
      };
    }

    if (actionId === 'build_storage_annex') {
      return {
        stationId: VILLAGE_STORAGE_ANNEX_DEF.id,
        x: VILLAGE_STORAGE_ANNEX_DEF.x - (VILLAGE_STORAGE_ANNEX_DEF.depth * 0.5 + 1.9),
        z: VILLAGE_STORAGE_ANNEX_DEF.z,
      };
    }

    if (actionId === 'build_science_centre' || actionId === 'expand_science_centre') {
      return {
        stationId: VILLAGE_SCIENCE_CENTRE_DEF.id,
        x: VILLAGE_SCIENCE_CENTRE_DEF.x + VILLAGE_SCIENCE_CENTRE_DEF.width * 0.5 + 2.1,
        z: VILLAGE_SCIENCE_CENTRE_DEF.z,
      };
    }

    if (actionId === 'build_space_facility') {
      return {
        stationId: VILLAGE_SPACE_FACILITY_DEF.id,
        x: VILLAGE_SPACE_FACILITY_DEF.x - (VILLAGE_SPACE_FACILITY_DEF.width * 0.5 + 2.1),
        z: VILLAGE_SPACE_FACILITY_DEF.z,
      };
    }

    if (actionId === 'advance_spaceship_stage') {
      return {
        stationId: VILLAGE_LAUNCH_PAD_DEF.id,
        x: VILLAGE_LAUNCH_PAD_DEF.x,
        z: VILLAGE_LAUNCH_PAD_DEF.z + 7.4,
      };
    }

    if (actionId === 'assign_guards') {
      const post = params.guardPost ?? 'standard';
      const stId =
        post === 'north_gate'
          ? 'north_gate_watch'
          : post === 'south_gate'
            ? 'south_gate_watch'
            : post === 'town_square'
              ? 'town_square'
              : post === 'research_centre'
                ? 'science_centre'
                : post === 'launch_site'
                  ? 'launch_security_post'
                  : 'commander_post';
      const st = VILLAGER_STATIONS[stId] ?? VILLAGER_STATIONS.commander_post;
      return { stationId: st.id, x: st.x, z: st.z };
    }

    const spec = TASK_ACTION_SPECS[actionId];
    const st = VILLAGER_STATIONS[spec.defaultStationId] ?? VILLAGER_STATIONS.town_square;
    return { stationId: st.id, x: st.x, z: st.z };
  }

  /**
   * Leader submits a task request.
   * - Rejects cross-domain overreach (e.g., Mayor trying to command guards).
   * - Major actions (`owner_approval_required`) ALWAYS enter `pending_approval` and CANNOT
   *   bypass World Owner authorization even if `ownerApproved` is omitted or false!
   * - Routine actions may start directly only if authorized or if `ownerApproved` is true.
   */
  submitTask(options: {
    leader: LeadershipCharacterId;
    actionId: VillageOrderActionId;
    title: string;
    description: string;
    params?: VillageOrderParams;
    villageState: VillageDynamicState;
    day: number;
    time: string;
    ownerApproved?: boolean;
    economy?: VillageEconomyEngine;
  }): { ok: boolean; task?: VillageTask; summary: string } {
    const spec = TASK_ACTION_SPECS[options.actionId];
    if (!spec) {
      return { ok: false, summary: `Unknown task type: ${options.actionId}` };
    }

    // Enforce leader domain separation
    if (spec.allowedLeader !== options.leader) {
      return {
        ok: false,
        summary:
          spec.allowedLeader === 'mayor'
            ? 'Civic and economic tasks belong to Mayor Aldric, not Commander Lyra.'
            : 'Guard and security tasks belong to Commander Lyra, not Mayor Aldric.',
      };
    }

    // Avoid duplicate active/pending tasks of the same action
    const duplicate = this.tasks.find(
      (t) =>
        t.actionId === options.actionId &&
        (t.status === 'pending_approval' ||
          t.status === 'assigned' ||
          t.status === 'in_progress')
    );
    if (duplicate) {
      return {
        ok: false,
        summary: `"${duplicate.title}" is already ${
          duplicate.status === 'pending_approval' ? 'awaiting World Owner approval' : 'in progress'
        }.`,
      };
    }

    // Validate capacity & already-built economic structures
    if (
      options.actionId === 'build_houses' &&
      options.villageState.builtHouses >= VILLAGE_EXPANSION_PLOTS.length
    ) {
      return {
        ok: false,
        summary: `All ${VILLAGE_EXPANSION_PLOTS.length} expansion house plots are already built.`,
      };
    }
    if (options.actionId === 'improve_marketplace' && options.villageState.marketplaceUpgraded) {
      return { ok: false, summary: 'Oakridge Marketplace is already upgraded.' };
    }
    if (options.actionId === 'build_workshop' && options.villageState.workshopBuilt) {
      return { ok: false, summary: 'Oakridge Craft Workshop is already constructed.' };
    }
    if (options.actionId === 'build_storage_annex' && options.villageState.storageAnnexBuilt) {
      return { ok: false, summary: 'Warehouse Storage Annex is already constructed.' };
    }
    if (options.actionId === 'build_science_centre' && options.villageState.scienceCentreBuilt) {
      return { ok: false, summary: 'Oakridge Science & Research Centre is already constructed.' };
    }
    if (options.actionId === 'expand_science_centre') {
      if (!options.villageState.scienceCentreBuilt) {
        return {
          ok: false,
          summary: 'Construct the Science & Research Centre first before expanding it.',
        };
      }
      if (options.villageState.scienceCentreExpanded) {
        return { ok: false, summary: 'Science & Research Centre is already expanded.' };
      }
    }
    if (options.actionId === 'build_space_facility' && options.villageState.spaceFacilityBuilt) {
      return { ok: false, summary: 'Oakridge Space Research Facility is already constructed.' };
    }
    if (
      options.actionId === 'secure_research_centre' &&
      options.villageState.researchSecurityActive
    ) {
      return { ok: false, summary: 'Science & Research Centre perimeter is already secured.' };
    }
    if (options.actionId === 'secure_launch_site' && options.villageState.launchSiteSecured) {
      return { ok: false, summary: 'Spaceship Launch Site perimeter is already secured.' };
    }

    const params = options.params ?? {};
    const target = this.resolveTaskTarget(options.actionId, params, options.villageState);
    const requiresApproval = spec.authorityLevel === 'owner_approval_required';

    // CRITICAL AUTHORITY RULE: Major actions require explicit World Owner approval
    const canStartImmediately = options.ownerApproved === true || !requiresApproval;
    const status = canStartImmediately ? 'assigned' : 'pending_approval';
    const taskId = makeTaskId(options.actionId);

    // Phase 7: Verify & reserve real warehouse materials + treasury gold before starting construction
    const cost = getConstructionCostForAction(options.actionId, params.addHouses ?? 1);
    if (status === 'assigned' && cost && options.economy) {
      const reserveRes = options.economy.reserveForTask(
        taskId,
        options.actionId,
        cost,
        options.day,
        options.time
      );
      if (!reserveRes.ok) {
        return {
          ok: false,
          summary: `Cannot start "${options.title}" yet. ${reserveRes.summary}`,
        };
      }
    }

    const task: VillageTask = {
      id: taskId,
      actionId: options.actionId,
      title: options.title,
      description: options.description,
      assignedBy: options.leader,
      assignedNpcIds: [...spec.assignedNpcIds],
      assignedNpcNames: resolveNpcNames(spec.assignedNpcIds),
      targetStationId: target.stationId,
      targetX: target.x,
      targetZ: target.z,
      constructionPlotIndex: target.constructionPlotIndex,
      status,
      progress: 0,
      durationSec: spec.durationSec,
      requiresOwnerApproval: requiresApproval,
      authorityLevel: spec.authorityLevel,
      params: { ...params },
      createdAtDay: options.day,
      createdAtTime: options.time,
      startedAt: null,
      completedAt: null,
      resultSummary: null,
    };

    this.tasks.push(task);
    this.trimHistory();

    if (status === 'assigned') {
      const costNote = cost && options.economy ? ` (Reserved: ${formatResourceCostBundle(cost)})` : '';
      this.recordDecision({
        leader: options.leader,
        title: task.title,
        outcome: options.ownerApproved ? 'approved' : 'dispatched',
        day: options.day,
        time: options.time,
        summary: `${task.assignedNpcNames.join(' & ')} assigned to execute "${task.title}"${costNote}.`,
      });
      return {
        ok: true,
        task,
        summary: `${task.assignedNpcNames.join(' & ')} dispatched to carry out "${task.title}"${costNote}. Watch them work in Oakridge Village!`,
      };
    }

    return {
      ok: true,
      task,
      summary: `"${task.title}" submitted for World Owner approval before work begins.`,
    };
  }

  /**
   * Entry point when the World Owner confirms an order inside Mayor/Commander 1-to-1 chat.
   */
  enqueueOwnerApprovedOrder(
    order: PendingVillageOrder,
    villageState: VillageDynamicState,
    day: number,
    time: string,
    economy?: VillageEconomyEngine
  ): VillageActionExecutionResult {
    const res = this.submitTask({
      leader: order.characterId,
      actionId: order.actionId,
      title: order.title,
      description: order.summary,
      params: order.params,
      villageState,
      day,
      time,
      ownerApproved: true,
      economy,
    });
    return { ok: res.ok, summary: res.summary };
  }

  /**
   * Explicit World Owner approval of a pending leader proposal.
   */
  approveTask(
    taskId: string,
    villageState: VillageDynamicState,
    day: number,
    time: string,
    economy?: VillageEconomyEngine
  ): VillageActionExecutionResult {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, summary: 'Proposal not found.' };
    if (task.status !== 'pending_approval') {
      return { ok: false, summary: `Task "${task.title}" is not awaiting approval.` };
    }

    // Phase 7: Check & reserve real construction materials + gold on approval
    const cost = getConstructionCostForAction(task.actionId, task.params.addHouses ?? 1);
    if (cost && economy) {
      const reserveRes = economy.reserveForTask(task.id, task.actionId, cost, day, time);
      if (!reserveRes.ok) {
        return {
          ok: false,
          summary: `Cannot approve "${task.title}" yet. ${reserveRes.summary}`,
        };
      }
    }

    // Re-resolve target plot in case earlier houses finished while waiting
    const target = this.resolveTaskTarget(task.actionId, task.params, villageState);
    task.targetStationId = target.stationId;
    task.targetX = target.x;
    task.targetZ = target.z;
    task.constructionPlotIndex = target.constructionPlotIndex;
    task.status = 'assigned';
    task.progress = 0;

    const costNote = cost && economy ? ` (Reserved: ${formatResourceCostBundle(cost)})` : '';
    this.recordDecision({
      leader: task.assignedBy,
      title: task.title,
      outcome: 'approved',
      day,
      time,
      summary: `World Owner approved "${task.title}"${costNote}. ${task.assignedNpcNames.join(' & ')} dispatched.`,
    });

    return {
      ok: true,
      summary: `Approved "${task.title}"${costNote} — ${task.assignedNpcNames.join(' & ')} are heading to the site.`,
    };
  }

  /**
   * Explicit World Owner rejection of a pending leader proposal.
   */
  rejectTask(
    taskId: string,
    day: number,
    time: string,
    economy?: VillageEconomyEngine
  ): VillageActionExecutionResult {
    const task = this.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, summary: 'Proposal not found.' };
    if (task.status !== 'pending_approval') {
      return { ok: false, summary: `Task "${task.title}" is not awaiting approval.` };
    }

    economy?.releaseTaskReservation(task.id);
    task.status = 'rejected';
    task.completedAt = Date.now();
    task.resultSummary = 'Declined by the World Owner.';

    this.recordDecision({
      leader: task.assignedBy,
      title: task.title,
      outcome: 'rejected',
      day,
      time,
      summary: `World Owner declined "${task.title}". No village changes made.`,
    });

    return {
      ok: true,
      summary: `Declined "${task.title}" — Oakridge leaders respect your authority.`,
    };
  }

  /**
   * Advances physical task execution based on real NPC proximity to each task's 3D target site.
   * Tasks NEVER complete instantaneously; assigned villagers must physically reach the site and work.
   */
  update(
    dtSec: number,
    npcPositions: NpcPositionMap,
    villageState: VillageDynamicState,
    weather: WeatherType,
    day: number,
    time: string,
    averageMorale?: number,
    economy?: VillageEconomyEngine
  ): CoordinatorUpdateResult {
    const completedTasks: VillageTask[] = [];
    const WORK_RADIUS = 2.85;

    for (const task of this.tasks) {
      if (task.status !== 'assigned' && task.status !== 'in_progress') continue;

      // Check how many assigned NPCs have physically reached the work site
      let workersOnSite = 0;
      for (const npcId of task.assignedNpcIds) {
        const pos = npcPositions[npcId];
        if (!pos) continue;
        const dist = Math.hypot(pos.x - task.targetX, pos.z - task.targetZ);
        if (dist <= WORK_RADIUS) {
          workersOnSite += 1;
        }
      }

      if (workersOnSite > 0) {
        if (task.status === 'assigned') {
          task.status = 'in_progress';
          task.startedAt = Date.now();
        }
        const teamSpeed = 1 + (workersOnSite - 1) * 0.25;
        task.progress = Math.min(1, task.progress + (dtSec * teamSpeed) / Math.max(2, task.durationSec));

        if (task.progress >= 1) {
          task.progress = 1;
          task.status = 'completed';
          task.completedAt = Date.now();
          // Phase 7: Idempotently finalize reserved materials & treasury gold on completion
          economy?.finalizeTaskReservation(task.id, task.title, day, time);
          task.resultSummary = this.applyCompletedTaskRewards(task, villageState, economy, day, time);
          completedTasks.push({ ...task });

          this.recordDecision({
            leader: task.assignedBy,
            title: task.title,
            outcome: 'completed',
            day,
            time,
            summary: task.resultSummary,
          });
        }
      }
    }

    // Smoothly keep morale & summary metrics aligned with live villager & warehouse state
    if (typeof averageMorale === 'number' && Number.isFinite(averageMorale)) {
      this.resources.morale = clampResource(this.resources.morale * 0.92 + averageMorale * 0.08);
    }
    if (economy) {
      const foodTotal =
        economy.getQuantity('wheat') +
        economy.getQuantity('bread') +
        economy.getQuantity('vegetables') +
        economy.getQuantity('meat');
      this.resources.foodStores = clampResource((foodTotal / 140) * 100);
      this.resources.timberStock = clampResource(
        (economy.getQuantity('wood') / Math.max(1, economy.getCapacity('wood'))) * 100
      );
    }

    // Periodically allow Mayor Aldric or Commander Lyra to raise realistic contextual proposals
    // (ALWAYS queued as pending_approval for World Owner — never auto-executed!)
    this.proposalCooldownSec -= dtSec;
    if (this.proposalCooldownSec <= 0) {
      this.proposalCooldownSec = 42;
      this.maybeGenerateLeaderProposal(villageState, weather, day, time, economy);
    }

    return {
      completedTasks,
      activeConstructionPlotIndex: this.getActiveConstructionPlotIndex(),
      activeEconomicConstructionSite: this.getActiveEconomicConstructionSite(),
      activeTechConstructionSite: this.getActiveTechConstructionSite(),
    };
  }

  private applyCompletedTaskRewards(
    task: VillageTask,
    villageState: VillageDynamicState,
    economy?: VillageEconomyEngine,
    day = 1,
    time = '18:45'
  ): string {
    switch (task.actionId) {
      case 'build_houses': {
        const add = Math.max(1, task.params.addHouses ?? 1);
        const total = Math.min(VILLAGE_EXPANSION_PLOTS.length, villageState.builtHouses + add);
        this.resources.timberStock = clampResource(this.resources.timberStock - 10);
        this.resources.morale = clampResource(this.resources.morale + 7);
        return `Garrick finished constructing ${add} new ${
          add === 1 ? 'cottage' : 'cottages'
        } (${total}/${VILLAGE_EXPANSION_PLOTS.length} expansion plots built).`;
      }
      case 'improve_marketplace': {
        this.resources.tradeProsperity = clampResource(this.resources.tradeProsperity + 18);
        this.resources.morale = clampResource(this.resources.morale + 6);
        return 'Garrick and Oren finished upgrading Oakridge Marketplace with new stalls, banners, and trade goods.';
      }
      case 'build_workshop': {
        economy?.applyWorkshopBuilt();
        this.resources.tradeProsperity = clampResource(this.resources.tradeProsperity + 12);
        this.resources.morale = clampResource(this.resources.morale + 7);
        return 'Garrick and Doran completed Oakridge Craft Workshop—blacksmithing and milling output are now boosted!';
      }
      case 'build_storage_annex': {
        economy?.applyStorageAnnexUpgrade();
        this.resources.morale = clampResource(this.resources.morale + 5);
        return 'Garrick finished building the Warehouse Storage Annex—all Oakridge resource storage capacities expanded by +40.';
      }
      case 'boost_food_harvest': {
        this.harvestBoostActive = true;
        this.resources.foodStores = clampResource(this.resources.foodStores + 16);
        this.resources.morale = clampResource(this.resources.morale + 4);
        if (economy) {
          economy.addToWarehouse('wheat', 6, {
            npcName: 'Bram',
            occupation: 'farmer',
            day,
            time,
            note: 'Delivered boosted harvest grain',
          });
          economy.addToWarehouse('vegetables', 4, {
            npcName: 'Tessa',
            occupation: 'farmer',
            day,
            time,
            note: 'Delivered boosted garden harvest',
          });
        }
        return 'Bram and Tessa completed the boosted harvest and delivered fresh grain & vegetables to Oakridge Warehouse.';
      }
      case 'prepare_trade_event': {
        this.tradeEventActive = true;
        this.resources.tradeProsperity = clampResource(this.resources.tradeProsperity + 14);
        this.resources.morale = clampResource(this.resources.morale + 6);
        return 'Oren and Mira prepared the Oakridge Trade Fair with festive banners and stocked evening lanterns.';
      }
      case 'gather_villagers': {
        this.resources.morale = clampResource(this.resources.morale + 5);
        return 'Oakridge citizens assembled in Town Square and shared community updates.';
      }
      case 'assign_guards': {
        this.resources.securityRating = clampResource(this.resources.securityRating + 8);
        return 'Guard Henrik and Guard Freya completed redeployment to their new watch post.';
      }
      case 'storm_defense_watch': {
        const enabled = Boolean(task.params.stormWatchEnabled);
        this.resources.securityRating = clampResource(
          this.resources.securityRating + (enabled ? 12 : -4)
        );
        return enabled
          ? 'Guards lit the perimeter watch braziers and secured Oakridge for Storm Defense Watch.'
          : 'Guards extinguished emergency braziers and returned to regular patrol.';
      }
      case 'security_response_sweep': {
        this.resources.securityRating = clampResource(this.resources.securityRating + 10);
        return 'Guard Henrik and Guard Freya completed a perimeter security sweep—all gates reported clear.';
      }
      case 'build_science_centre': {
        this.resources.morale = clampResource(this.resources.morale + 10);
        return 'Garrick and Doran completed the 3D Science & Research Centre on the Northern Plateau! Dr. Clara has taken up her laboratory station.';
      }
      case 'expand_science_centre': {
        this.resources.morale = clampResource(this.resources.morale + 8);
        return 'Science & Research Centre expanded with a new laboratory wing (+45% RP generation & higher RP capacity).';
      }
      case 'recruit_tech_staff': {
        this.resources.morale = clampResource(this.resources.morale + 5);
        return 'Oakridge Town Hall completed specialist onboarding—new technical staff are reporting for duty.';
      }
      case 'build_space_facility': {
        this.resources.morale = clampResource(this.resources.morale + 12);
        return 'Garrick and Doran completed the 3D Space Research Facility with aerospace hangar and telemetry dish!';
      }
      case 'approve_space_programme': {
        this.resources.morale = clampResource(this.resources.morale + 10);
        return 'Mayor Aldric formally inaugurated the World Owner-authorized Oakridge Space Programme!';
      }
      case 'advance_spaceship_stage': {
        this.resources.morale = clampResource(this.resources.morale + 8);
        return 'Oakridge engineers completed the approved spacecraft assembly stage on the Launch Pad!';
      }
      case 'secure_research_centre': {
        this.resources.securityRating = clampResource(this.resources.securityRating + 10);
        return 'Guard Henrik and Guard Freya deployed perimeter security pylons around the Science & Research Centre.';
      }
      case 'secure_launch_site': {
        this.resources.securityRating = clampResource(this.resources.securityRating + 12);
        return 'Guard Henrik and Guard Freya activated security floodlight towers and secured the Spaceship Launch Site perimeter.';
      }
      default:
        return `${task.title} completed.`;
    }
  }

  private maybeGenerateLeaderProposal(
    villageState: VillageDynamicState,
    weather: WeatherType,
    day: number,
    time: string,
    economy?: VillageEconomyEngine
  ): void {
    const pendingCount = this.tasks.filter((t) => t.status === 'pending_approval').length;
    if (pendingCount >= 2) return;

    // 1. Storm Defense Watch proposal during rain/thunderstorm
    if (
      (weather === 'thunderstorm' || weather === 'rain') &&
      !villageState.stormWatchActive
    ) {
      this.submitTask({
        leader: 'commander',
        actionId: 'storm_defense_watch',
        title: 'Activate Storm Defense Watch',
        description:
          'Commander Lyra requests World Owner authorization to light perimeter watch braziers and tighten patrols during heavy weather.',
        params: { stormWatchEnabled: true },
        villageState,
        day,
        time,
        ownerApproved: false,
      });
      return;
    }

    // 2. Propose Warehouse Storage Annex if storage is getting tight
    if (!villageState.storageAnnexBuilt && economy) {
      const snap = economy.getSnapshot();
      const annexCost = getConstructionCostForAction('build_storage_annex');
      if (
        (snap.fullResourceNames.length > 0 || snap.totalStoredUnits >= snap.totalStorageCapacity * 0.72) &&
        annexCost &&
        economy.canAffordCost(annexCost).ok
      ) {
        this.submitTask({
          leader: 'mayor',
          actionId: 'build_storage_annex',
          title: 'Build Warehouse Storage Annex',
          description: `Mayor Aldric proposes expanding Oakridge Warehouse (+40 capacity per resource). Cost: ${formatResourceCostBundle(annexCost)}.`,
          params: {},
          villageState,
          day,
          time,
          ownerApproved: false,
        });
        return;
      }
    }

    // 3. Propose Oakridge Craft Workshop when affordable
    if (!villageState.workshopBuilt && economy) {
      const wsCost = getConstructionCostForAction('build_workshop');
      if (wsCost && economy.canAffordCost(wsCost).ok) {
        this.submitTask({
          leader: 'mayor',
          actionId: 'build_workshop',
          title: 'Build Oakridge Craft Workshop',
          description: `Mayor Aldric proposes building a dedicated Craft Workshop to boost Doran's forging and Garrick's milling. Cost: ${formatResourceCostBundle(wsCost)}.`,
          params: {},
          villageState,
          day,
          time,
          ownerApproved: false,
        });
        return;
      }
    }

    // 3b. Propose Oakridge Science & Research Centre when Workshop is built and resources allow
    if (!villageState.scienceCentreBuilt && villageState.workshopBuilt && economy) {
      const scCost = getConstructionCostForAction('build_science_centre');
      if (scCost && economy.canAffordCost(scCost).ok) {
        this.submitTask({
          leader: 'mayor',
          actionId: 'build_science_centre',
          title: 'Build Science & Research Centre',
          description: `Mayor Aldric proposes constructing the Science & Research Centre on the Northern Plateau to begin technological research. Cost: ${formatResourceCostBundle(scCost)}.`,
          params: {},
          villageState,
          day,
          time,
          ownerApproved: false,
        });
        return;
      }
    }

    // 3c. Commander Lyra proposes securing the Launch Site once the Space Research Facility is built
    if (villageState.spaceFacilityBuilt && !villageState.launchSiteSecured) {
      this.submitTask({
        leader: 'commander',
        actionId: 'secure_launch_site',
        title: 'Secure Launch Site Perimeter',
        description:
          'Commander Lyra requests World Owner authorization to deploy perimeter security towers and guard patrols around the Northern Launch Pad.',
        params: {},
        villageState,
        day,
        time,
        ownerApproved: false,
      });
      return;
    }

    // 4. Trade Event proposal if not yet held
    if (!this.tradeEventActive && this.resources.tradeProsperity < 78) {
      this.submitTask({
        leader: 'mayor',
        actionId: 'prepare_trade_event',
        title: 'Host Oakridge Market Trade Fair',
        description:
          'Mayor Aldric proposes assigning Oren and Mira to decorate the stalls and host an evening trade fair (+Trade, +Morale).',
        params: {},
        villageState,
        day,
        time,
        ownerApproved: false,
      });
      return;
    }

    // 5. New Cottage proposal when expansion plots remain
    if (villageState.builtHouses < VILLAGE_EXPANSION_PLOTS.length) {
      const nextPlot = VILLAGE_EXPANSION_PLOTS[villageState.builtHouses];
      const houseCost = getConstructionCostForAction('build_houses', 1);
      const costLine = houseCost ? ` Cost: ${formatResourceCostBundle(houseCost)}.` : '';
      this.submitTask({
        leader: 'mayor',
        actionId: 'build_houses',
        title: `Build ${nextPlot.name}`,
        description: `Mayor Aldric requests World Owner approval for Garrick to frame and build ${nextPlot.name} on an open expansion plot.${costLine}`,
        params: { addHouses: 1, targetBuiltHouses: villageState.builtHouses + 1 },
        villageState,
        day,
        time,
        ownerApproved: false,
      });
    }
  }

  private recordDecision(entry: Omit<LeadershipDecisionRecord, 'id'>): void {
    this.decisions.push({
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...entry,
    });
    if (this.decisions.length > 24) {
      this.decisions = this.decisions.slice(-24);
    }
  }

  private trimHistory(): void {
    const activeOrPending = this.tasks.filter(
      (t) =>
        t.status === 'pending_approval' ||
        t.status === 'assigned' ||
        t.status === 'in_progress'
    );
    const finished = this.tasks
      .filter((t) => t.status === 'completed' || t.status === 'rejected')
      .slice(-16);
    this.tasks = [...finished, ...activeOrPending];
  }

  exportState(villagers: SavedCivilizationState['villagers']): SavedCivilizationState {
    return {
      resources: { ...this.resources },
      harvestBoostActive: this.harvestBoostActive,
      tradeEventActive: this.tradeEventActive,
      tasks: this.getTasks(),
      decisions: this.getRecentDecisions(),
      villagers,
    };
  }

  restoreState(saved: SavedCivilizationState | undefined): void {
    if (!saved) return;
    if (saved.resources) {
      this.resources = {
        foodStores: clampResource(saved.resources.foodStores ?? DEFAULT_VILLAGE_RESOURCES.foodStores),
        timberStock: clampResource(saved.resources.timberStock ?? DEFAULT_VILLAGE_RESOURCES.timberStock),
        tradeProsperity: clampResource(
          saved.resources.tradeProsperity ?? DEFAULT_VILLAGE_RESOURCES.tradeProsperity
        ),
        securityRating: clampResource(
          saved.resources.securityRating ?? DEFAULT_VILLAGE_RESOURCES.securityRating
        ),
        morale: clampResource(saved.resources.morale ?? DEFAULT_VILLAGE_RESOURCES.morale),
      };
    }
    this.harvestBoostActive = Boolean(saved.harvestBoostActive);
    this.tradeEventActive = Boolean(saved.tradeEventActive);
    if (Array.isArray(saved.tasks)) {
      this.tasks = saved.tasks.slice(-24).map((t) => ({ ...t, params: { ...(t.params ?? {}) } }));
    }
    if (Array.isArray(saved.decisions)) {
      this.decisions = saved.decisions.slice(-24).map((d) => ({ ...d }));
    }
  }
}
