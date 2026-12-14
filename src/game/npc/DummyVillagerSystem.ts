import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { VillageEconomyEngine } from '../economy/VillageEconomyEngine';
import {
  buildVillagerPlayerGreeting,
  generateNpcToNpcExchange,
  getActiveTaskSpeechLine,
} from '../future-civilization/LocalDialogueEngine';
import {
  SavedVillagerState,
  ScheduleBlock,
  VillagerIdentityProfile,
  VillagerNeeds,
  VillagerOccupation,
  VillagerRuntimeSnapshot,
  VillageSocialEvent,
  VillageTask,
} from '../future-civilization/VillageCivilizationTypes';
import {
  ALL_OAKRIDGE_PROFILES,
  createInitialVillagerNeeds,
  isTechStaffOccupation,
  resolveScheduledRoutine,
  resolveScheduleBlock,
  stepVillagerNeeds,
} from '../future-civilization/VillagerScheduleEngine';
import { NpcPositionMap, VillageTaskCoordinator } from '../future-civilization/VillageTaskCoordinator';
import { GraphicsQuality } from '../rendering/GraphicsConfig';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import {
  VILLAGER_STATIONS,
  VillageGuardPost,
} from '../world/regions/VillageMapData';
import { WeatherType } from '../world/weather/WeatherTypes';
import { CharacterAnimState, CharacterRigBase, CharacterRigStyle } from './CharacterRigBase';

export type VillagerRole = VillagerOccupation;

export interface VillagePopulationSummary {
  totalVillagers: number;
  activeVillagers: number;
  roleCounts: Record<VillagerRole, number>;
  mayorLocation: string;
  commanderLocation: string;
  recentActivity: string;
}

interface VillagerVisualStyle {
  id: string;
  minQuality: 'performance' | 'balanced' | 'high';
  walkSpeed: number;
  style: CharacterRigStyle;
}

interface VillagerAgent {
  profile: VillagerIdentityProfile;
  visual: VillagerVisualStyle;
  rig: CharacterRigBase;
  interactable: InteractableSceneObject;
  currentYaw: number;
  subCycle: number;
  subCycleTimer: number;
  dwellTimer: number;
  socialTimer: number;
  socialPartnerId: string | null;
  socialCooldown: number;
  speechTimer: number;
  lastSpeech: string | null;
  lastInteractionWith: string | null;
  needs: VillagerNeeds;
  scheduleBlock: ScheduleBlock;
  currentActivity: string;
  currentStationId: string;
  currentStationLabel: string;
  assignedTaskId: string | null;
  isResting: boolean;
  deliveryTimer: number;
  deliveryLabel: string | null;
  visible: boolean;
  lodAccum: number;
}

const VILLAGER_VISUAL_STYLES: Record<string, VillagerVisualStyle> = {
  villager_farmer_1: {
    id: 'villager_farmer_1',
    minQuality: 'performance',
    walkSpeed: 1.55,
    style: {
      bodyType: 'male',
      heightScale: 0.99,
      skinColor: 0xe2b793,
      hairColor: 0x5c3c24,
      tunicColor: 0x6c7c3d,
      accentColor: 0xb98b44,
      pantsColor: 0x4b3f33,
      bootColor: 0x3b2a1e,
      hatType: 'straw',
      hairStyle: 'cropped',
    },
  },
  villager_merchant_1: {
    id: 'villager_merchant_1',
    minQuality: 'performance',
    walkSpeed: 1.48,
    style: {
      bodyType: 'male',
      heightScale: 1.0,
      skinColor: 0xe6be9a,
      hairColor: 0x3f2d24,
      tunicColor: 0x854132,
      accentColor: 0xd9a84e,
      pantsColor: 0x332b2d,
      bootColor: 0x452f22,
      hatType: 'cap',
      hasBeard: true,
      hairStyle: 'cropped',
    },
  },
  villager_blacksmith_1: {
    id: 'villager_blacksmith_1',
    minQuality: 'performance',
    walkSpeed: 1.38,
    style: {
      bodyType: 'male',
      heightScale: 1.05,
      skinColor: 0xd9ac88,
      hairColor: 0x262120,
      tunicColor: 0x443b38,
      accentColor: 0x8f6b47,
      pantsColor: 0x2c292b,
      bootColor: 0x2c2019,
      hasBeard: true,
      heldProp: 'hammer',
      hairStyle: 'cropped',
    },
  },
  villager_guard_1: {
    id: 'villager_guard_1',
    minQuality: 'performance',
    walkSpeed: 1.85,
    style: {
      bodyType: 'male',
      heightScale: 1.03,
      skinColor: 0xe2b995,
      hairColor: 0x473324,
      tunicColor: 0x58242e,
      accentColor: 0xcba14a,
      pantsColor: 0x2c303a,
      bootColor: 0x2b201a,
      armorMetalColor: 0x9aa4b2,
      hatType: 'helm',
      heldProp: 'spear',
    },
  },
  villager_guard_2: {
    id: 'villager_guard_2',
    minQuality: 'performance',
    walkSpeed: 1.9,
    style: {
      bodyType: 'female',
      heightScale: 0.99,
      skinColor: 0xe8c19e,
      hairColor: 0x5a3123,
      tunicColor: 0x58242e,
      accentColor: 0xcba14a,
      pantsColor: 0x2c303a,
      bootColor: 0x2b201a,
      armorMetalColor: 0x9aa4b2,
      hatType: 'helm',
      heldProp: 'spear',
    },
  },
  villager_builder_1: {
    id: 'villager_builder_1',
    minQuality: 'performance',
    walkSpeed: 1.56,
    style: {
      bodyType: 'male',
      heightScale: 1.02,
      skinColor: 0xddb28e,
      hairColor: 0x60412c,
      tunicColor: 0x7a5c3c,
      accentColor: 0xbfa065,
      pantsColor: 0x3b352f,
      bootColor: 0x38281c,
      heldProp: 'hammer',
      hairStyle: 'cropped',
    },
  },
  villager_merchant_2: {
    id: 'villager_merchant_2',
    minQuality: 'balanced',
    walkSpeed: 1.45,
    style: {
      bodyType: 'female',
      heightScale: 0.96,
      skinColor: 0xeac4a2,
      hairColor: 0x4a2c22,
      tunicColor: 0x38666a,
      accentColor: 0xe3b868,
      pantsColor: 0x302e38,
      bootColor: 0x453023,
      hairStyle: 'bun',
    },
  },
  villager_citizen_1: {
    id: 'villager_citizen_1',
    minQuality: 'balanced',
    walkSpeed: 1.48,
    style: {
      bodyType: 'female',
      heightScale: 0.96,
      skinColor: 0xedc8a8,
      hairColor: 0x6b4528,
      tunicColor: 0x535e86,
      accentColor: 0xd4b678,
      pantsColor: 0x333544,
      bootColor: 0x473326,
      hairStyle: 'bun',
    },
  },
  villager_farmer_2: {
    id: 'villager_farmer_2',
    minQuality: 'high',
    walkSpeed: 1.44,
    style: {
      bodyType: 'female',
      heightScale: 0.95,
      skinColor: 0xe7bfa0,
      hairColor: 0x7a5130,
      tunicColor: 0x5c7548,
      accentColor: 0xcfb068,
      pantsColor: 0x463c32,
      bootColor: 0x3f2d21,
      hatType: 'straw',
      hairStyle: 'bun',
    },
  },
  villager_citizen_2: {
    id: 'villager_citizen_2',
    minQuality: 'high',
    walkSpeed: 1.54,
    style: {
      bodyType: 'male',
      heightScale: 0.99,
      skinColor: 0xe4bc9a,
      hairColor: 0x523724,
      tunicColor: 0x49614a,
      accentColor: 0xb9985a,
      pantsColor: 0x33302c,
      bootColor: 0x3c2b1f,
      hairStyle: 'cropped',
    },
  },
  // Phase 8 & 9 Scientific & Aerospace Specialists (distinct lab & engineering coats)
  villager_scientist_1: {
    id: 'villager_scientist_1',
    minQuality: 'performance',
    walkSpeed: 1.62,
    style: {
      bodyType: 'female',
      heightScale: 0.98,
      skinColor: 0xedc6a4,
      hairColor: 0x3b261d,
      tunicColor: 0xe7eef5,
      accentColor: 0x22d3ee,
      pantsColor: 0x253245,
      bootColor: 0x2e2a2d,
      hairStyle: 'bun',
      heldProp: 'scroll',
      nameplateTitle: 'Dr. Clara',
      nameplateSubtitle: 'Chief Scientist',
      nameplateAccent: '#22d3ee',
    },
  },
  villager_researcher_1: {
    id: 'villager_researcher_1',
    minQuality: 'performance',
    walkSpeed: 1.58,
    style: {
      bodyType: 'male',
      heightScale: 1.01,
      skinColor: 0xdcb28f,
      hairColor: 0x2e2521,
      tunicColor: 0xdde6ef,
      accentColor: 0x38bdf8,
      pantsColor: 0x2a3548,
      bootColor: 0x2c241e,
      hairStyle: 'cropped',
      heldProp: 'scroll',
    },
  },
  villager_engineer_1: {
    id: 'villager_engineer_1',
    minQuality: 'performance',
    walkSpeed: 1.68,
    style: {
      bodyType: 'male',
      heightScale: 1.03,
      skinColor: 0xe2b793,
      hairColor: 0x4a3324,
      tunicColor: 0x2f5578,
      accentColor: 0xf59e0b,
      pantsColor: 0x262d38,
      bootColor: 0x2c221b,
      hatType: 'cap',
      heldProp: 'hammer',
      nameplateTitle: 'Soren',
      nameplateSubtitle: 'Lead Engineer',
      nameplateAccent: '#f59e0b',
    },
  },
  villager_inventor_1: {
    id: 'villager_inventor_1',
    minQuality: 'performance',
    walkSpeed: 1.65,
    style: {
      bodyType: 'female',
      heightScale: 0.97,
      skinColor: 0xe9c09d,
      hairColor: 0x6b3222,
      tunicColor: 0x4c3f7a,
      accentColor: 0x38bdf8,
      pantsColor: 0x2a2a3b,
      bootColor: 0x33241c,
      hairStyle: 'bun',
      heldProp: 'scroll',
    },
  },
  villager_technician_1: {
    id: 'villager_technician_1',
    minQuality: 'performance',
    walkSpeed: 1.64,
    style: {
      bodyType: 'male',
      heightScale: 1.0,
      skinColor: 0xe1b48e,
      hairColor: 0x252329,
      tunicColor: 0x2a6168,
      accentColor: 0xfbbf24,
      pantsColor: 0x242c36,
      bootColor: 0x28211c,
      hatType: 'cap',
      heldProp: 'hammer',
    },
  },
};

function lerpYaw(current: number, target: number, alpha: number): number {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * alpha;
}

const ROLE_ACCENT_HEX: Record<VillagerRole, string> = {
  farmer: '#86efac',
  merchant: '#fcd34d',
  blacksmith: '#fdba74',
  builder: '#fbbf24',
  guard: '#fca5a5',
  villager: '#93c5fd',
  scientist: '#22d3ee',
  researcher: '#38bdf8',
  engineer: '#fbbf24',
  inventor: '#c084fc',
  technician: '#2dd4bf',
};

/**
 * Autonomous Living Villager System (Phase 6) — zero external AI API cost.
 * Drives 10 distinct named citizens with clock-based daily schedules, weather sheltering,
 * basic needs, local NPC-to-NPC conversations with floating 3D speech bubbles,
 * physical execution of leadership-assigned tasks, and mobile distance-LOD optimization.
 */
export class DummyVillagerSystem {
  readonly root = new THREE.Group();
  readonly interactables: InteractableSceneObject[] = [];

  private readonly agents: VillagerAgent[] = [];
  private guardPost: VillageGuardPost = 'standard';
  private stormWatchActive = false;
  private gatheringTimer = 0;
  private activeHours = 18.75;
  private activeWeather: WeatherType = 'sunny';
  private activeTimeFormatted = '18:45';
  private socialCheckAccum = 0;
  private socialSeedCounter = 1;
  private recentSocialEvents: VillageSocialEvent[] = [];
  private recruitedTechStaffIds: Set<string> = new Set();
  private activeQuality: GraphicsQuality = 'high';
  private activeSpaceshipStageBuild = false;
  private spaceFacilityBuilt = false;

  constructor(tracker: ResourceTracker, initialQuality: GraphicsQuality) {
    this.root.name = 'OakridgeVillagers';
    this.activeQuality = initialQuality;

    ALL_OAKRIDGE_PROFILES.forEach((profile, idx) => {
      const visual = VILLAGER_VISUAL_STYLES[profile.id];
      const rig = new CharacterRigBase(visual.style, tracker);
      const startStation = VILLAGER_STATIONS[profile.workStationId] ?? VILLAGER_STATIONS.town_square;

      const offsetAngle = (idx / ALL_OAKRIDGE_PROFILES.length) * Math.PI * 2;
      const startX = startStation.x + Math.cos(offsetAngle) * 0.9;
      const startZ = startStation.z + Math.sin(offsetAngle) * 0.9;
      rig.root.position.set(startX, 0, startZ);
      rig.root.rotation.y = startStation.facingYaw;
      rig.root.name = `Villager_${profile.name}`;
      this.root.add(rig.root);

      const roleTitle = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
      const interactable: InteractableSceneObject = {
        def: {
          id: profile.id,
          type: 'npc',
          title: `${profile.name} (${roleTitle})`,
          actionLabel: 'Greet',
          discoveredText: `${profile.name} · ${profile.personality}`,
          x: startX,
          z: startZ,
          radius: 0.45,
          interactRange: 2.8,
          isRelic: false,
        },
        group: rig.root,
        activated: false,
      };
      this.interactables.push(interactable);

      this.agents.push({
        profile,
        visual,
        rig,
        interactable,
        currentYaw: startStation.facingYaw,
        subCycle: idx % 3,
        subCycleTimer: 11 + idx * 1.9,
        dwellTimer: 2 + (idx % 4) * 1.5,
        socialTimer: 0,
        socialPartnerId: null,
        socialCooldown: 6 + idx * 1.3,
        speechTimer: 0,
        lastSpeech: null,
        lastInteractionWith: null,
        needs: createInitialVillagerNeeds(idx),
        scheduleBlock: resolveScheduleBlock(this.activeHours),
        currentActivity: 'Starting daily routine',
        currentStationId: startStation.id,
        currentStationLabel: startStation.label,
        assignedTaskId: null,
        isResting: false,
        deliveryTimer: 0,
        deliveryLabel: null,
        visible: true,
        lodAccum: (idx % 3) * 0.04,
      });
    });

    this.applyQuality(initialQuality);
  }

  setGuardPost(post: VillageGuardPost): void {
    this.guardPost = post;
    for (const agent of this.agents) {
      if (agent.profile.role === 'guard') {
        agent.dwellTimer = 0.2;
      }
    }
  }

  setStormWatch(active: boolean): void {
    this.stormWatchActive = active;
    if (active) {
      for (const agent of this.agents) {
        if (agent.profile.role === 'guard') {
          agent.dwellTimer = 0.2;
        }
      }
    }
  }

  triggerTownSquareGathering(durationSec = 40): void {
    this.gatheringTimer = Math.max(this.gatheringTimer, durationSec);
    for (const agent of this.agents) {
      if (agent.profile.role !== 'guard') {
        agent.dwellTimer = 0.1;
        agent.socialTimer = 0;
        agent.socialPartnerId = null;
      }
    }
  }

  setTechSpaceContext(options: {
    recruitedTechStaffIds: string[];
    activeSpaceshipStageBuild: boolean;
    spaceFacilityBuilt: boolean;
  }): void {
    this.recruitedTechStaffIds = new Set(options.recruitedTechStaffIds);
    this.activeSpaceshipStageBuild = options.activeSpaceshipStageBuild;
    this.spaceFacilityBuilt = options.spaceFacilityBuilt;
    this.applyQuality(this.activeQuality);
  }

  /**
   * Computes authentic live counts of:
   * - activeScientistsWorking: recruited scientific/aerospace staff who are currently active & not resting
   * - engineersOnLaunchSite: recruited engineers/technicians/builders physically within range of the Launch Pad
   */
  getTechWorkCounts(): { activeScientistsWorking: number; engineersOnLaunchSite: number } {
    let activeScientistsWorking = 0;
    let engineersOnLaunchSite = 0;
    const padStation = VILLAGER_STATIONS.launch_pad;

    for (const agent of this.agents) {
      if (!agent.visible) continue;
      const isTech = isTechStaffOccupation(agent.profile.role);
      if (isTech && !agent.isResting) {
        activeScientistsWorking += 1;
      }
      if (
        (isTech || agent.profile.role === 'builder') &&
        !agent.isResting &&
        padStation
      ) {
        const distPad = Math.hypot(
          agent.rig.root.position.x - padStation.x,
          agent.rig.root.position.z - padStation.z
        );
        if (distPad <= 12.5) {
          engineersOnLaunchSite += 1;
        }
      }
    }
    return { activeScientistsWorking, engineersOnLaunchSite };
  }

  applyQuality(quality: GraphicsQuality): void {
    this.activeQuality = quality;
    for (const agent of this.agents) {
      const isTech = isTechStaffOccupation(agent.profile.role);
      const recruitedOk = !isTech || this.recruitedTechStaffIds.has(agent.profile.id);
      const qualityAllowed =
        quality === 'high'
          ? true
          : quality === 'balanced'
            ? agent.visual.minQuality !== 'high'
            : agent.visual.minQuality === 'performance';
      const allowed = recruitedOk && qualityAllowed;
      agent.visible = allowed;
      agent.rig.root.visible = allowed;
      if (!allowed) {
        agent.rig.setSpeechBubble(null);
      }
    }
  }

  getNpcPositions(): NpcPositionMap {
    const map: NpcPositionMap = {};
    for (const agent of this.agents) {
      map[agent.profile.id] = {
        x: agent.rig.root.position.x,
        z: agent.rig.root.position.z,
      };
    }
    return map;
  }

  getAverageMorale(): number {
    let sum = 0;
    let count = 0;
    for (const agent of this.agents) {
      if (!agent.visible) continue;
      sum +=
        agent.needs.energy * 0.34 +
        agent.needs.workSatisfaction * 0.34 +
        agent.needs.social * 0.32;
      count += 1;
    }
    return count > 0 ? sum / count : 76;
  }

  getRecentSocialEvents(): VillageSocialEvent[] {
    return this.recentSocialEvents.slice(-8);
  }

  getVillagerSnapshots(): VillagerRuntimeSnapshot[] {
    return this.agents
      .filter((a) => a.visible)
      .map((a) => ({
        id: a.profile.id,
        name: a.profile.name,
        role: a.profile.role,
        personality: a.profile.personality,
        scheduleBlock: a.scheduleBlock,
        currentActivity: a.currentActivity,
        currentStationLabel: a.currentStationLabel,
        assignedTaskId: a.assignedTaskId,
        isResting: a.isResting,
        x: Math.round(a.rig.root.position.x * 10) / 10,
        z: Math.round(a.rig.root.position.z * 10) / 10,
        needs: {
          energy: Math.round(a.needs.energy),
          workSatisfaction: Math.round(a.needs.workSatisfaction),
          social: Math.round(a.needs.social),
        },
        lastSpeech: a.lastSpeech,
        lastInteractionWith: a.lastInteractionWith,
      }));
  }

  exportSavedVillagers(): SavedVillagerState[] {
    return this.agents.map((a) => ({
      id: a.profile.id,
      x: Math.round(a.rig.root.position.x * 100) / 100,
      z: Math.round(a.rig.root.position.z * 100) / 100,
      needs: {
        energy: Math.round(a.needs.energy),
        workSatisfaction: Math.round(a.needs.workSatisfaction),
        social: Math.round(a.needs.social),
      },
      currentActivity: a.currentActivity,
    }));
  }

  restoreSavedVillagers(saved: SavedVillagerState[] | undefined): void {
    if (!Array.isArray(saved)) return;
    for (const entry of saved) {
      const agent = this.agents.find((a) => a.profile.id === entry.id);
      if (!agent) continue;
      if (Number.isFinite(entry.x) && Number.isFinite(entry.z)) {
        agent.rig.root.position.set(entry.x, 0, entry.z);
        agent.interactable.def.x = entry.x;
        agent.interactable.def.z = entry.z;
      }
      if (entry.needs) {
        agent.needs = {
          energy: Math.max(10, Math.min(100, entry.needs.energy ?? 75)),
          workSatisfaction: Math.max(10, Math.min(100, entry.needs.workSatisfaction ?? 72)),
          social: Math.max(10, Math.min(100, entry.needs.social ?? 72)),
        };
      }
      if (entry.currentActivity) {
        agent.currentActivity = entry.currentActivity;
      }
    }
  }

  triggerVillagerGreeting(
    interactableId: string,
    coordinator?: VillageTaskCoordinator
  ): { title: string; message: string } | null {
    const agent = this.agents.find((a) => a.profile.id === interactableId);
    if (!agent) return null;

    const activeTask = coordinator?.getActiveTaskForNpc(agent.profile.id) ?? null;
    const greeting = buildVillagerPlayerGreeting(
      agent.profile,
      agent.currentActivity,
      agent.scheduleBlock,
      this.activeWeather,
      activeTask
    );

    this.setAgentSpeech(agent, greeting.bubble, 4.8);
    agent.needs.social = Math.min(100, agent.needs.social + 4);
    return {
      title: greeting.title,
      message: greeting.message,
    };
  }

  getPopulationSummary(
    mayorLocation: string,
    commanderLocation: string
  ): VillagePopulationSummary {
    const roleCounts: Record<VillagerRole, number> = {
      farmer: 0,
      merchant: 0,
      blacksmith: 0,
      guard: 0,
      builder: 0,
      villager: 0,
      scientist: 0,
      researcher: 0,
      engineer: 0,
      inventor: 0,
      technician: 0,
    };
    let activeCount = 0;
    const activeHighlights: string[] = [];

    for (const agent of this.agents) {
      if (!agent.visible) continue;
      activeCount += 1;
      roleCounts[agent.profile.role] += 1;
      if (agent.assignedTaskId && activeHighlights.length < 2) {
        activeHighlights.push(`${agent.profile.name} (${agent.currentActivity})`);
      }
    }

    const block = resolveScheduleBlock(this.activeHours);
    const recentActivity =
      activeHighlights.length > 0
        ? activeHighlights.join('; ')
        : this.gatheringTimer > 0
          ? 'villagers gathered in Oakridge Town Square for a civic assembly'
          : this.stormWatchActive
            ? 'guards on heightened Storm Watch while villagers shelter near lanterns'
            : block === 'night'
              ? 'citizens resting for the night while guards patrol lantern-lit gates'
              : block === 'evening'
                ? 'villagers socializing in Town Square and evening market stalls glowing'
                : 'farmers tending crops, merchants trading at market, blacksmith forging, and guards patrolling';

    return {
      totalVillagers: this.agents.length,
      activeVillagers: activeCount,
      roleCounts,
      mayorLocation,
      commanderLocation,
      recentActivity,
    };
  }

  private setAgentSpeech(agent: VillagerAgent, text: string | null, durationSec = 4.6): void {
    if (!text) {
      agent.speechTimer = 0;
      agent.rig.setSpeechBubble(null);
      return;
    }
    agent.lastSpeech = text;
    agent.speechTimer = durationSec;
    agent.rig.setSpeechBubble(text, ROLE_ACCENT_HEX[agent.profile.role]);
  }

  private countActiveBubbles(): number {
    let count = 0;
    for (const a of this.agents) {
      if (a.visible && a.speechTimer > 0) count += 1;
    }
    return count;
  }

  /**
   * Detects compatible nearby villagers and triggers brief zero-API local conversations.
   */
  private tryTriggerSocialInteractions(playerX: number, playerZ: number): void {
    if (this.countActiveBubbles() >= 2) return;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (!a.visible || a.isResting || a.assignedTaskId || a.socialTimer > 0 || a.socialCooldown > 0) {
        continue;
      }
      // Prioritize audible/visible social chats within 24m of the player
      const distPlayerA = Math.hypot(
        playerX - a.rig.root.position.x,
        playerZ - a.rig.root.position.z
      );
      if (distPlayerA > 24) continue;

      for (let j = i + 1; j < this.agents.length; j++) {
        const b = this.agents[j];
        if (
          !b.visible ||
          b.isResting ||
          b.assignedTaskId ||
          b.socialTimer > 0 ||
          b.socialCooldown > 0
        ) {
          continue;
        }
        const pairDist = Math.hypot(
          a.rig.root.position.x - b.rig.root.position.x,
          a.rig.root.position.z - b.rig.root.position.z
        );
        if (pairDist > 3.6) continue;

        const exchange = generateNpcToNpcExchange(
          a.profile,
          b.profile,
          a.scheduleBlock,
          this.activeWeather,
          this.socialSeedCounter++
        );

        a.socialTimer = 5.4;
        b.socialTimer = 5.4;
        a.socialPartnerId = b.profile.id;
        b.socialPartnerId = a.profile.id;
        a.socialCooldown = 26 + (i % 5) * 4;
        b.socialCooldown = 26 + (j % 5) * 4;
        a.lastInteractionWith = b.profile.name;
        b.lastInteractionWith = a.profile.name;
        a.needs.social = Math.min(100, a.needs.social + 9);
        b.needs.social = Math.min(100, b.needs.social + 9);

        this.setAgentSpeech(a, exchange.speakerALine, 4.4);
        this.setAgentSpeech(b, exchange.speakerBLine, 5.2);

        this.recentSocialEvents.push({
          id: `soc-${Date.now()}-${this.socialSeedCounter}`,
          speakerA: a.profile.name,
          speakerB: b.profile.name,
          topic: exchange.topic,
          summary: `${a.profile.name} & ${b.profile.name} talked about ${exchange.topic.toLowerCase()}.`,
          time: this.activeTimeFormatted,
        });
        if (this.recentSocialEvents.length > 10) {
          this.recentSocialEvents = this.recentSocialEvents.slice(-10);
        }
        return; // Max 1 new conversation triggered per sweep
      }
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    nightFactor: number,
    clockHours?: number,
    weather: WeatherType = 'sunny',
    formattedTime = '18:45',
    coordinator?: VillageTaskCoordinator,
    economy?: VillageEconomyEngine,
    dayCount = 1
  ): void {
    this.activeHours =
      typeof clockHours === 'number' && Number.isFinite(clockHours)
        ? clockHours
        : nightFactor > 0.65
          ? 22.0
          : 15.0;
    this.activeWeather = weather;
    this.activeTimeFormatted = formattedTime;

    if (this.gatheringTimer > 0) {
      this.gatheringTimer = Math.max(0, this.gatheringTimer - dt);
    }

    const scheduleBlock = resolveScheduleBlock(this.activeHours);

    this.socialCheckAccum += dt;
    if (this.socialCheckAccum >= 2.2) {
      this.socialCheckAccum = 0;
      this.tryTriggerSocialInteractions(playerX, playerZ);
    }

    for (let idx = 0; idx < this.agents.length; idx++) {
      const agent = this.agents[idx];
      if (!agent.visible) continue;

      agent.scheduleBlock = scheduleBlock;
      if (agent.socialCooldown > 0) {
        agent.socialCooldown = Math.max(0, agent.socialCooldown - dt);
      }

      // Speech bubble countdown & distance cull (> 24m hides floating bubble to keep viewport crisp)
      const dxP = playerX - agent.rig.root.position.x;
      const dzP = playerZ - agent.rig.root.position.z;
      const distPlayer = Math.hypot(dxP, dzP);

      if (agent.speechTimer > 0) {
        agent.speechTimer -= dt;
        if (agent.speechTimer <= 0 || distPlayer > 25) {
          agent.speechTimer = 0;
          agent.rig.setSpeechBubble(null);
        }
      }

      // Mobile distance LOD: update distant villagers (> 22m) at ~8 Hz instead of 60 Hz
      const isFar = distPlayer > 22;
      let stepDt = dt;
      if (isFar) {
        agent.lodAccum += dt;
        if (agent.lodAccum < 0.125) {
          continue;
        }
        stepDt = agent.lodAccum;
        agent.lodAccum = 0;
      } else {
        agent.lodAccum = 0;
      }

      // Advance sub-cycle timer for natural station rotation
      agent.subCycleTimer -= stepDt;
      if (agent.subCycleTimer <= 0) {
        agent.subCycle = (agent.subCycle + 1) % 6;
        agent.subCycleTimer = 14 + (idx % 4) * 3.5;
      }

      // 1. Check if this villager has a real active leadership task from Mayor Aldric / Commander Lyra
      const activeTask: VillageTask | null = coordinator?.getActiveTaskForNpc(agent.profile.id) ?? null;
      agent.assignedTaskId = activeTask?.id ?? null;

      let targetX: number;
      let targetZ: number;
      let targetFacingYaw = 0;
      let arrivalAnim: CharacterAnimState = 'idle';
      let speedMult = 1.0;

      if (agent.deliveryTimer > 0) {
        agent.deliveryTimer = Math.max(0, agent.deliveryTimer - stepDt);
        if (agent.deliveryTimer <= 0) {
          agent.deliveryLabel = null;
        }
      }

      if (activeTask) {
        agent.isResting = false;
        agent.deliveryTimer = 0;
        agent.socialTimer = 0;
        agent.socialPartnerId = null;

        // Spread multi-worker teams slightly so they don't stack on top of each other
        const workerSlot = activeTask.assignedNpcIds.indexOf(agent.profile.id);
        const offsetX = workerSlot > 0 ? (workerSlot % 2 === 1 ? 1.35 : -1.35) : 0;
        const offsetZ = workerSlot > 1 ? 1.15 : 0;
        targetX = activeTask.targetX + offsetX;
        targetZ = activeTask.targetZ + offsetZ;
        const pct = Math.round(activeTask.progress * 100);
        agent.currentActivity = `${activeTask.title} (${pct}%)`;
        agent.currentStationId = activeTask.targetStationId;
        agent.currentStationLabel =
          VILLAGER_STATIONS[activeTask.targetStationId]?.label ?? activeTask.title;
        arrivalAnim =
          activeTask.actionId === 'gather_villagers'
            ? 'talk'
            : agent.profile.role === 'guard'
              ? 'command'
              : 'work';
        speedMult = 1.28;
      } else if (this.gatheringTimer > 0 && agent.profile.role !== 'guard') {
        agent.isResting = false;
        const angle = (idx / this.agents.length) * Math.PI * 2;
        targetX = Math.cos(angle) * 4.4;
        targetZ = 4.0 + Math.sin(angle) * 4.4;
        targetFacingYaw = Math.atan2(-targetX, 4.0 - targetZ);
        agent.currentActivity = 'Attending Town Square civic gathering';
        agent.currentStationId = 'town_square';
        agent.currentStationLabel = 'Town Square';
        arrivalAnim = 'talk';
        speedMult = 1.2;
      } else if (agent.deliveryTimer > 0 && VILLAGER_STATIONS.warehouse) {
        const wh = VILLAGER_STATIONS.warehouse;
        agent.isResting = false;
        agent.currentActivity = agent.deliveryLabel ?? 'Delivering goods to Village Warehouse';
        agent.currentStationId = wh.id;
        agent.currentStationLabel = wh.label;
        const slotAngle = (idx * 1.1) % (Math.PI * 2);
        targetX = wh.x + Math.cos(slotAngle) * 0.55;
        targetZ = wh.z + Math.sin(slotAngle) * 0.55;
        targetFacingYaw = wh.facingYaw;
        arrivalAnim = 'work';
        speedMult = 1.12;
      } else if (
        this.activeSpaceshipStageBuild &&
        (isTechStaffOccupation(agent.profile.role) || agent.profile.role === 'builder') &&
        scheduleBlock !== 'night' &&
        VILLAGER_STATIONS.launch_pad
      ) {
        const pad = VILLAGER_STATIONS.launch_pad;
        agent.isResting = false;
        agent.currentActivity = 'Assembling spacecraft on Oakridge Launch Pad';
        agent.currentStationId = pad.id;
        agent.currentStationLabel = pad.label;
        const slotAngle = (idx * 0.95) % (Math.PI * 2);
        targetX = pad.x + Math.cos(slotAngle) * 2.2;
        targetZ = pad.z + Math.sin(slotAngle) * 1.6;
        targetFacingYaw = Math.atan2(0 - targetX, -65.5 - targetZ);
        arrivalAnim = 'work';
        speedMult = 1.32;
      } else {
        const routine = resolveScheduledRoutine(
          agent.profile,
          this.activeHours,
          this.activeWeather,
          this.guardPost,
          this.stormWatchActive,
          agent.subCycle
        );
        agent.isResting = routine.isResting;
        agent.currentActivity = routine.activityLabel;
        // If Space Research Facility isn't built yet, keep tech staff at Science Centre
        const resolvedStationId =
          routine.stationId === 'space_facility' && !this.spaceFacilityBuilt
            ? 'science_centre'
            : routine.stationId;
        const station = VILLAGER_STATIONS[resolvedStationId] ?? VILLAGER_STATIONS.town_square;
        agent.currentStationId = station.id;
        agent.currentStationLabel = station.label;
        const slotAngle = (idx * 1.1) % (Math.PI * 2);
        targetX = station.x + Math.cos(slotAngle) * 0.72;
        targetZ = station.z + Math.sin(slotAngle) * 0.72;
        targetFacingYaw = station.facingYaw;
        arrivalAnim = routine.animMode;
        if (this.stormWatchActive && agent.profile.role === 'guard') {
          speedMult = 1.24;
        }
      }

      // 2. Active NPC-to-NPC conversation override (when not on urgent task)
      if (!activeTask && agent.socialTimer > 0 && agent.socialPartnerId) {
        agent.socialTimer = Math.max(0, agent.socialTimer - stepDt);
        const partner = this.agents.find((p) => p.profile.id === agent.socialPartnerId);
        if (partner) {
          const desiredYaw = Math.atan2(
            partner.rig.root.position.x - agent.rig.root.position.x,
            partner.rig.root.position.z - agent.rig.root.position.z
          );
          agent.currentYaw = lerpYaw(agent.currentYaw, desiredYaw, Math.min(1, stepDt * 6));
          agent.rig.root.rotation.y = agent.currentYaw;
        }
        agent.currentActivity = partner
          ? `Talking with ${partner.profile.name}`
          : agent.currentActivity;
        agent.needs = stepVillagerNeeds(agent.needs, 'socializing', stepDt);
        agent.rig.updateAnimation(stepDt, 'talk', 0);
        if (agent.socialTimer <= 0) {
          agent.socialPartnerId = null;
        }
        continue;
      }

      // 3. Respectful pause when the World Owner stands right next to a villager (unless walking to an urgent build)
      if (!activeTask && distPlayer < 2.6) {
        const facePlayerYaw = Math.atan2(dxP, dzP);
        agent.currentYaw = lerpYaw(agent.currentYaw, facePlayerYaw, Math.min(1, stepDt * 6));
        agent.rig.root.rotation.y = agent.currentYaw;
        agent.rig.updateAnimation(stepDt, 'idle', 0);
        continue;
      }

      // 4. Move toward target work/schedule coordinates or perform on-site animation
      const tx = targetX - agent.rig.root.position.x;
      const tz = targetZ - agent.rig.root.position.z;
      const dist = Math.hypot(tx, tz);

      let anim: CharacterAnimState = arrivalAnim;
      let speedNorm = 0;

      if (dist > 0.32) {
        const speed = agent.visual.walkSpeed * speedMult;
        const step = Math.min(dist, speed * stepDt);
        agent.rig.root.position.x += (tx / dist) * step;
        agent.rig.root.position.z += (tz / dist) * step;
        agent.currentYaw = lerpYaw(agent.currentYaw, Math.atan2(tx, tz), Math.min(1, stepDt * 5.2));
        agent.rig.root.rotation.y = agent.currentYaw;
        anim = 'walk';
        speedNorm = Math.min(1, speed / 2.2);

        agent.needs = stepVillagerNeeds(
          agent.needs,
          agent.profile.role === 'guard' ? 'patrolling' : 'working',
          stepDt
        );
      } else {
        // Arrived on site!
        if (activeTask) {
          const faceSite = Math.atan2(
            activeTask.targetX - agent.rig.root.position.x,
            activeTask.targetZ - agent.rig.root.position.z
          );
          agent.currentYaw = lerpYaw(
            agent.currentYaw,
            Math.hypot(activeTask.targetX - agent.rig.root.position.x, activeTask.targetZ - agent.rig.root.position.z) > 0.1
              ? faceSite
              : targetFacingYaw,
            Math.min(1, stepDt * 4)
          );
          agent.rig.root.rotation.y = agent.currentYaw;
          anim = arrivalAnim;

          // Periodically show real task progress bubble when near player
          if (distPlayer < 22 && agent.speechTimer <= 0) {
            const pct = Math.round(activeTask.progress * 100);
            this.setAgentSpeech(agent, getActiveTaskSpeechLine(activeTask, pct), 3.6);
          }
          agent.needs = stepVillagerNeeds(agent.needs, 'working', stepDt);
        } else {
          agent.currentYaw = lerpYaw(agent.currentYaw, targetFacingYaw, Math.min(1, stepDt * 3.8));
          agent.rig.root.rotation.y = agent.currentYaw;
          anim = arrivalAnim;

          const needMode = agent.isResting
            ? 'resting'
            : agent.profile.role === 'guard'
              ? 'patrolling'
              : arrivalAnim === 'talk'
                ? 'socializing'
                : 'working';
          agent.needs = stepVillagerNeeds(agent.needs, needMode, stepDt);

          // Phase 7: Autonomous real occupation-linked resource production & warehouse deliveries
          if (economy && needMode === 'working' && agent.deliveryTimer <= 0) {
            const feedback = economy.stepNpcProduction({
              npcId: agent.profile.id,
              npcName: agent.profile.name,
              role: agent.profile.role,
              scheduleBlock: agent.scheduleBlock,
              isWorking: true,
              dtSec: stepDt,
              harvestBoostActive: coordinator?.isHarvestBoostActive() ?? false,
              day: dayCount,
              time: this.activeTimeFormatted,
            });
            if (feedback.produced && feedback.produced.amount > 0) {
              agent.deliveryTimer = 8.5;
              agent.deliveryLabel = `Delivering +${feedback.produced.amount} ${feedback.produced.resourceName} to Warehouse`;
              if (distPlayer < 24 && agent.speechTimer <= 0) {
                this.setAgentSpeech(
                  agent,
                  `Delivered +${feedback.produced.amount} ${feedback.produced.resourceName} to Warehouse!`,
                  3.8
                );
              }
            } else if (feedback.storageFull && distPlayer < 24 && agent.speechTimer <= 0) {
              this.setAgentSpeech(
                agent,
                `Warehouse ${feedback.storageFull.resourceName} storage is full!`,
                3.8
              );
            } else if (feedback.shortage && distPlayer < 24 && agent.speechTimer <= 0) {
              this.setAgentSpeech(
                agent,
                `Need more ${feedback.shortage.resourceName} in the Warehouse!`,
                3.8
              );
            }
          }
        }
      }

      agent.interactable.def.x = agent.rig.root.position.x;
      agent.interactable.def.z = agent.rig.root.position.z;
      agent.rig.updateAnimation(stepDt, anim, speedNorm);
    }
  }
}
