import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import {
  EconomySnapshot,
  EconomyTradeResult,
  MerchantId,
  ResourceId,
  SavedEconomyState,
} from '../../economy/EconomyTypes';
import { VillageEconomyEngine } from '../../economy/VillageEconomyEngine';
import {
  PendingVillageOrder,
  VillageActionExecutionResult,
  VillageOrderActionId,
  VillageOrderParams,
} from '../../future-ai/actions/VillageActionTypes';
import { LeadershipCharacterId } from '../../future-ai/types/LeadershipAITypes';
import {
  SavedCivilizationState,
  VillageCivilizationSnapshot,
  VillageTask,
} from '../../future-civilization/VillageCivilizationTypes';
import { resolveScheduleBlock } from '../../future-civilization/VillagerScheduleEngine';
import { VillageTaskCoordinator } from '../../future-civilization/VillageTaskCoordinator';
import { CommanderCharacter } from '../../npc/CommanderCharacter';
import { DummyVillagerSystem, VillagePopulationSummary } from '../../npc/DummyVillagerSystem';
import { MayorCharacter } from '../../npc/MayorCharacter';
import { RegionCollisionSet } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { TechnologyAndSpaceEngine } from '../../technology/TechnologyAndSpaceEngine';
import {
  SavedTechSpaceState,
  TechId,
  TechSpaceActionResult,
  TechSpaceSnapshot,
} from '../../technology/TechnologyTypes';
import { AnimatedPropRef, InteractableSceneObject } from '../DungeonBuilder';
import { SpaceportBuilder } from '../environment/SpaceportBuilder';
import { BuiltVillageResult, VillageBuilder } from '../environment/VillageBuilder';
import {
  OutdoorRegionAtmosphereHooks,
  OutdoorWeatherVisualModifiers,
} from '../weather/WeatherManager';
import { WeatherType } from '../weather/WeatherTypes';
import { RegionLocationInfo, WorldRegion } from './DungeonRegion';
import {
  DEFAULT_VILLAGE_DYNAMIC_STATE,
  getVillageLocationInfo,
  VILLAGE_CAMERA_BOUNDS,
  VILLAGE_EXPANSION_PLOTS,
  VILLAGE_SOUTH_GATE,
  VILLAGE_WORLD_BOUNDS,
  VillageDynamicState,
} from './VillageMapData';

export interface TechSpaceEventNotice {
  kind: 'research' | 'manufacture' | 'spaceship' | 'orbit';
  title: string;
  body: string;
}

/**
 * Connected outdoor settlement region: Oakridge Village.
 * Houses Mayor Aldric (Town Hall), Commander Lyra (Commander HQ), 10 autonomous scheduled
 * villagers, live NPC-to-NPC dialogue, real physical leadership task execution, and
 * World Owner-governed village improvements.
 */
export class VillageRegion implements WorldRegion, OutdoorRegionAtmosphereHooks {
  readonly id: WorldRegionId = 'village';
  readonly name = 'Oakridge Village';
  readonly isOutdoor = true;
  readonly root = new THREE.Group();
  readonly cameraBounds = VILLAGE_CAMERA_BOUNDS;
  readonly interactables: InteractableSceneObject[] = [];
  readonly props: AnimatedPropRef[] = [];
  readonly runeCircles: THREE.Mesh[] = [];

  // Exposed outdoor lighting hooks for Day/Night & Weather
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fillLight: THREE.DirectionalLight;

  readonly mayor: MayorCharacter;
  readonly commander: CommanderCharacter;
  readonly villagers: DummyVillagerSystem;
  readonly coordinator = new VillageTaskCoordinator();
  readonly economy = new VillageEconomyEngine();
  readonly techSpace = new TechnologyAndSpaceEngine();
  readonly spaceport: SpaceportBuilder;

  private readonly built: BuiltVillageResult;
  private nightFactor = 0;
  private clockHours = 18.75;
  private formattedTime = '18:45';
  private dayCount = 1;
  private weatherType: WeatherType = 'sunny';
  private dynamicState: VillageDynamicState = { ...DEFAULT_VILLAGE_DYNAMIC_STATE };
  private onTaskCompletedCallback: ((task: VillageTask) => void) | null = null;
  private onTechSpaceEventCallback: ((event: TechSpaceEventNotice) => void) | null = null;

  constructor(
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    initialQuality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'Region_OakridgeVillage';

    // 1. Cozy stylized twilight/dusk lighting rig (driven by DayNightManager + WeatherManager)
    this.hemiLight = new THREE.HemisphereLight(0x7476b0, 0x26213d, 0.85);
    this.hemiLight.position.set(0, 40, 0);
    this.root.add(this.hemiLight);

    // Cool periwinkle-violet twilight shadow fill from opposite angle (velvety indigo shadows)
    this.fillLight = new THREE.DirectionalLight(0x6c7cc4, 0.42);
    this.fillLight.position.set(22, 16, -18);
    this.root.add(this.fillLight);

    this.sunLight = new THREE.DirectionalLight(0xffa478, 1.45);
    this.sunLight.position.set(-22, 28, 18);
    this.sunLight.castShadow = !isSoftwareGl && GRAPHICS_PRESETS[initialQuality].shadowsEnabled;
    const shadowSize = GRAPHICS_PRESETS[initialQuality].shadowMapSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 84;
    const d = 19;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.024;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    // 2. Medieval village architecture, cobblestone roads, marketplace, blacksmith, lanterns & Phase 6 work props
    const builder = new VillageBuilder(materials, tracker);
    this.built = builder.build(initialQuality, isSoftwareGl);
    this.root.add(this.built.root);

    // 2b. Phase 8 + Phase 9 Northern Science & Aerospace Plateau (Science Centre, Space Facility, 8-Stage Spaceship Launch Pad)
    this.spaceport = new SpaceportBuilder(tracker);
    this.root.add(this.spaceport.root);

    // 3. Key Leadership NPCs + Autonomous Living Villager Population
    this.mayor = new MayorCharacter(tracker);
    this.commander = new CommanderCharacter(tracker);
    this.villagers = new DummyVillagerSystem(tracker, initialQuality);

    this.root.add(this.mayor.root, this.commander.root, this.villagers.root);

    this.interactables.push(
      ...this.built.interactables,
      this.mayor.interactable,
      this.commander.interactable,
      ...this.villagers.interactables
    );

    this.syncTechSpaceVisualsAndStaff();
    this.applyQuality(initialQuality, isSoftwareGl);
    this.root.visible = false;
  }

  setOnTaskCompleted(cb: ((task: VillageTask) => void) | null): void {
    this.onTaskCompletedCallback = cb;
  }

  setOnTechSpaceEvent(cb: ((event: TechSpaceEventNotice) => void) | null): void {
    this.onTechSpaceEventCallback = cb;
  }

  setWorldEnvironmentState(
    clockHours: number,
    formattedTime: string,
    dayCount: number,
    weather: WeatherType
  ): void {
    this.clockHours = clockHours;
    this.formattedTime = formattedTime;
    this.dayCount = dayCount;
    this.weatherType = weather;
  }

  getCollisionSet(): RegionCollisionSet {
    return {
      boxes: [...this.built.getActiveBoxes(), ...this.spaceport.getActiveBoxes()],
      circles: [
        ...this.built.circles,
        ...this.spaceport.getStaticCircles(),
        this.mayor.collider,
        this.commander.collider,
      ],
      bounds: VILLAGE_WORLD_BOUNDS,
    };
  }

  getDynamicState(): VillageDynamicState {
    return { ...this.dynamicState };
  }

  applyDynamicState(next: VillageDynamicState): void {
    const maxHouses = VILLAGE_EXPANSION_PLOTS.length;
    this.dynamicState = {
      builtHouses: Math.max(0, Math.min(maxHouses, Math.floor(next.builtHouses))),
      marketplaceUpgraded: Boolean(next.marketplaceUpgraded),
      workshopBuilt: Boolean(next.workshopBuilt),
      storageAnnexBuilt: Boolean(next.storageAnnexBuilt),
      guardPost: next.guardPost ?? 'standard',
      stormWatchActive: Boolean(next.stormWatchActive),
      scienceCentreBuilt: Boolean(next.scienceCentreBuilt || this.techSpace.isScienceCentreBuilt()),
      scienceCentreExpanded: Boolean(
        next.scienceCentreExpanded || this.techSpace.isScienceCentreExpanded()
      ),
      spaceFacilityBuilt: Boolean(next.spaceFacilityBuilt || this.techSpace.isSpaceFacilityBuilt()),
      researchSecurityActive: Boolean(
        next.researchSecurityActive || this.techSpace.isResearchSecurityActive()
      ),
      launchSiteSecured: Boolean(next.launchSiteSecured || this.techSpace.isLaunchSiteSecured()),
    };

    if (this.dynamicState.workshopBuilt) {
      this.economy.applyWorkshopBuilt();
    }
    if (this.dynamicState.storageAnnexBuilt) {
      this.economy.applyStorageAnnexUpgrade();
    }
    if (this.dynamicState.scienceCentreBuilt && !this.techSpace.isScienceCentreBuilt()) {
      this.techSpace.markScienceCentreBuilt(this.dayCount, this.formattedTime);
    }
    if (this.dynamicState.scienceCentreExpanded && !this.techSpace.isScienceCentreExpanded()) {
      this.techSpace.markScienceCentreExpanded(this.dayCount, this.formattedTime);
    }
    if (this.dynamicState.spaceFacilityBuilt && !this.techSpace.isSpaceFacilityBuilt()) {
      this.techSpace.markSpaceFacilityBuilt(this.dayCount, this.formattedTime);
    }
    if (this.dynamicState.researchSecurityActive && !this.techSpace.isResearchSecurityActive()) {
      this.techSpace.setResearchSecurityActive(true, this.dayCount, this.formattedTime);
    }
    if (this.dynamicState.launchSiteSecured && !this.techSpace.isLaunchSiteSecured()) {
      this.techSpace.setLaunchSiteSecured(true, this.dayCount, this.formattedTime);
    }

    this.built.setBuiltHouseCount(this.dynamicState.builtHouses);
    this.built.setMarketplaceUpgraded(this.dynamicState.marketplaceUpgraded);
    this.built.setWorkshopBuilt(this.dynamicState.workshopBuilt);
    this.built.setStorageAnnexBuilt(this.dynamicState.storageAnnexBuilt);
    this.built.setStormWatchActive(this.dynamicState.stormWatchActive);
    this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
    this.built.setEconomicConstructionSite(this.coordinator.getActiveEconomicConstructionSite());
    this.built.setHarvestBoostActive(this.coordinator.isHarvestBoostActive());
    this.built.setTradeEventActive(this.coordinator.isTradeEventActive());
    this.villagers.setGuardPost(this.dynamicState.guardPost);
    this.villagers.setStormWatch(this.dynamicState.stormWatchActive);
    this.syncTechSpaceVisualsAndStaff();
  }

  private syncTechSpaceVisualsAndStaff(): void {
    const snap = this.techSpace.getSnapshot();
    this.spaceport.applyState({
      scienceCentreBuilt: snap.scienceCentreBuilt,
      scienceCentreExpanded: snap.scienceCentreExpanded,
      spaceFacilityBuilt: snap.spaceFacilityBuilt,
      researchSecurityActive: snap.researchSecurityActive,
      launchSiteSecured: snap.launchSiteSecured,
      spaceshipStage: snap.spaceshipStage,
      activeConstructionSite: this.coordinator.getActiveTechConstructionSite(),
    });
    this.villagers.setTechSpaceContext({
      recruitedTechStaffIds: snap.recruitedTechStaffIds,
      spaceFacilityBuilt: snap.spaceFacilityBuilt,
      activeSpaceshipStageBuild: Boolean(snap.activeStageBuild),
    });
  }

  /**
   * Queues a World Owner-confirmed order from Mayor Aldric or Commander Lyra into the
   * real Phase 6/7 VillageTaskCoordinator so assigned villagers physically travel and perform the work.
   */
  executeConfirmedOrder(order: PendingVillageOrder): VillageActionExecutionResult {
    const res = this.coordinator.enqueueOwnerApprovedOrder(
      order,
      this.dynamicState,
      this.dayCount,
      this.formattedTime,
      this.economy
    );

    if (res.ok) {
      if (order.actionId === 'gather_villagers') {
        this.villagers.triggerTownSquareGathering(40);
      }
      if (order.characterId === 'mayor') {
        this.mayor.showSpeechBubble(`Order approved: ${order.title}`, 5.5);
      } else {
        this.commander.showSpeechBubble(`Garrison orders: ${order.title}`, 5.5);
      }
      this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
      this.built.setEconomicConstructionSite(this.coordinator.getActiveEconomicConstructionSite());
    }
    return res;
  }

  approvePendingTask(taskId: string): VillageActionExecutionResult {
    const res = this.coordinator.approveTask(
      taskId,
      this.dynamicState,
      this.dayCount,
      this.formattedTime,
      this.economy
    );
    if (res.ok) {
      this.mayor.showSpeechBubble('World Owner approved—dispatching citizens!', 4.5);
      this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
      this.built.setEconomicConstructionSite(this.coordinator.getActiveEconomicConstructionSite());
    }
    return res;
  }

  rejectPendingTask(taskId: string): VillageActionExecutionResult {
    return this.coordinator.rejectTask(taskId, this.dayCount, this.formattedTime, this.economy);
  }

  dispatchQuickTask(options: {
    leader: LeadershipCharacterId;
    actionId: VillageOrderActionId;
    title: string;
    description: string;
    params?: VillageOrderParams;
  }): VillageActionExecutionResult {
    const res = this.coordinator.submitTask({
      ...options,
      villageState: this.dynamicState,
      day: this.dayCount,
      time: this.formattedTime,
      ownerApproved: true,
      economy: this.economy,
    });
    if (res.ok) {
      if (options.actionId === 'gather_villagers') {
        this.villagers.triggerTownSquareGathering(40);
      }
      if (options.leader === 'mayor') {
        this.mayor.showSpeechBubble(`Dispatching: ${options.title}`, 5.0);
      } else {
        this.commander.showSpeechBubble(`Moving out: ${options.title}`, 5.0);
      }
      this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
      this.built.setEconomicConstructionSite(this.coordinator.getActiveEconomicConstructionSite());
      this.syncTechSpaceVisualsAndStaff();
    }
    return { ok: res.ok, summary: res.summary };
  }

  // --- Phase 8 + Phase 9 Technology & Space Programme Controls (World Owner Authority) ---

  startTechResearch(techId: TechId): TechSpaceActionResult {
    const res = this.techSpace.startResearch(
      techId,
      this.economy,
      this.dayCount,
      this.formattedTime,
      true
    );
    if (res.ok) {
      this.mayor.showSpeechBubble('Research directive approved!', 4.2);
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  startManufacturingJob(recipeId: string): TechSpaceActionResult {
    const res = this.techSpace.startManufacturing(
      recipeId,
      this.economy,
      this.dayCount,
      this.formattedTime,
      true
    );
    if (res.ok) {
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  recruitTechSpecialist(): TechSpaceActionResult {
    const res = this.techSpace.recruitNextTechStaff(
      this.economy,
      this.dayCount,
      this.formattedTime,
      true
    );
    if (res.ok) {
      this.mayor.showSpeechBubble('Welcome to Oakridge Science Staff!', 4.5);
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  approveSpaceProgramme(): TechSpaceActionResult {
    const res = this.techSpace.approveSpaceProgramme(this.dayCount, this.formattedTime, true);
    if (res.ok) {
      this.mayor.showSpeechBubble('Oakridge Space Programme authorized!', 5.0);
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  approveNextSpaceshipStage(): TechSpaceActionResult {
    const res = this.techSpace.approveNextSpaceshipStage(
      this.economy,
      this.dayCount,
      this.formattedTime,
      true
    );
    if (res.ok) {
      this.mayor.showSpeechBubble('Spaceship assembly crew dispatched!', 5.0);
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  authorizeSpaceLaunch(): TechSpaceActionResult {
    const res = this.techSpace.authorizeLaunch(this.dayCount, this.formattedTime, true);
    if (res.ok) {
      this.mayor.showSpeechBubble('Launch authorized! Clear the pad!', 6.0);
      this.commander.showSpeechBubble('Launch perimeter locked—all clear!', 6.0);
      this.syncTechSpaceVisualsAndStaff();
    }
    return res;
  }

  resetLaunchPadAfterReturn(): void {
    this.techSpace.resetLaunchToPad();
    this.syncTechSpaceVisualsAndStaff();
  }

  getTechSpaceSnapshot(): TechSpaceSnapshot {
    return this.techSpace.getSnapshot();
  }

  exportTechSpaceState(): SavedTechSpaceState {
    return this.techSpace.exportState();
  }

  restoreTechSpaceState(saved: SavedTechSpaceState | undefined): void {
    if (!saved) return;
    this.techSpace.restoreState(saved);
    this.dynamicState = {
      ...this.dynamicState,
      scienceCentreBuilt: Boolean(
        this.dynamicState.scienceCentreBuilt || this.techSpace.isScienceCentreBuilt()
      ),
      scienceCentreExpanded: Boolean(
        this.dynamicState.scienceCentreExpanded || this.techSpace.isScienceCentreExpanded()
      ),
      spaceFacilityBuilt: Boolean(
        this.dynamicState.spaceFacilityBuilt || this.techSpace.isSpaceFacilityBuilt()
      ),
      researchSecurityActive: Boolean(
        this.dynamicState.researchSecurityActive || this.techSpace.isResearchSecurityActive()
      ),
      launchSiteSecured: Boolean(
        this.dynamicState.launchSiteSecured || this.techSpace.isLaunchSiteSecured()
      ),
    };
    this.syncTechSpaceVisualsAndStaff();
  }

  buyFromMerchant(
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId?: string
  ): EconomyTradeResult {
    return this.economy.buyFromMerchant({
      merchantId,
      resourceId,
      quantity,
      day: this.dayCount,
      time: this.formattedTime,
      clientTxId,
    });
  }

  sellToMerchant(
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId?: string
  ): EconomyTradeResult {
    return this.economy.sellToMerchant({
      merchantId,
      resourceId,
      quantity,
      day: this.dayCount,
      time: this.formattedTime,
      clientTxId,
    });
  }

  getEconomySnapshot(): EconomySnapshot {
    return this.economy.getSnapshot();
  }

  exportEconomyState(): SavedEconomyState {
    return this.economy.exportState();
  }

  restoreEconomyState(saved: SavedEconomyState | undefined): void {
    if (!saved) return;
    this.economy.restoreState(saved);
    if (this.economy.isWorkshopBuilt() && !this.dynamicState.workshopBuilt) {
      this.dynamicState.workshopBuilt = true;
      this.built.setWorkshopBuilt(true);
    }
    if (this.economy.isStorageAnnexBuilt() && !this.dynamicState.storageAnnexBuilt) {
      this.dynamicState.storageAnnexBuilt = true;
      this.built.setStorageAnnexBuilt(true);
    }
  }

  private applyCompletedTaskWorldResult(task: VillageTask): void {
    const maxHouses = VILLAGE_EXPANSION_PLOTS.length;

    if (task.actionId === 'build_houses') {
      const addCount = Math.max(1, task.params.addHouses ?? 1);
      const nextTotal = Math.min(maxHouses, this.dynamicState.builtHouses + addCount);
      this.applyDynamicState({ ...this.dynamicState, builtHouses: nextTotal });
    } else if (task.actionId === 'improve_marketplace') {
      this.applyDynamicState({ ...this.dynamicState, marketplaceUpgraded: true });
    } else if (task.actionId === 'build_workshop') {
      this.applyDynamicState({ ...this.dynamicState, workshopBuilt: true });
    } else if (task.actionId === 'build_storage_annex') {
      this.applyDynamicState({ ...this.dynamicState, storageAnnexBuilt: true });
    } else if (task.actionId === 'assign_guards') {
      const post = task.params.guardPost ?? 'standard';
      this.applyDynamicState({ ...this.dynamicState, guardPost: post });
    } else if (task.actionId === 'storm_defense_watch') {
      const enabled = Boolean(task.params.stormWatchEnabled);
      this.applyDynamicState({ ...this.dynamicState, stormWatchActive: enabled });
    } else if (task.actionId === 'build_science_centre') {
      this.techSpace.markScienceCentreBuilt(this.dayCount, this.formattedTime);
      this.applyDynamicState({ ...this.dynamicState, scienceCentreBuilt: true });
    } else if (task.actionId === 'expand_science_centre') {
      this.techSpace.markScienceCentreExpanded(this.dayCount, this.formattedTime);
      this.applyDynamicState({ ...this.dynamicState, scienceCentreExpanded: true });
    } else if (task.actionId === 'recruit_tech_staff') {
      this.techSpace.recruitNextTechStaff(this.economy, this.dayCount, this.formattedTime, true);
      this.syncTechSpaceVisualsAndStaff();
    } else if (task.actionId === 'build_space_facility') {
      this.techSpace.markSpaceFacilityBuilt(this.dayCount, this.formattedTime);
      this.applyDynamicState({ ...this.dynamicState, spaceFacilityBuilt: true });
    } else if (task.actionId === 'approve_space_programme') {
      this.techSpace.approveSpaceProgramme(this.dayCount, this.formattedTime, true);
      this.syncTechSpaceVisualsAndStaff();
    } else if (task.actionId === 'secure_research_centre') {
      this.techSpace.setResearchSecurityActive(true, this.dayCount, this.formattedTime);
      this.applyDynamicState({
        ...this.dynamicState,
        researchSecurityActive: true,
        guardPost: 'research_centre',
      });
    } else if (task.actionId === 'secure_launch_site') {
      this.techSpace.setLaunchSiteSecured(true, this.dayCount, this.formattedTime);
      this.applyDynamicState({
        ...this.dynamicState,
        launchSiteSecured: true,
        guardPost: 'launch_site',
      });
    } else {
      // Sync visual harvest/trade props & scaffold state
      this.built.setHarvestBoostActive(this.coordinator.isHarvestBoostActive());
      this.built.setTradeEventActive(this.coordinator.isTradeEventActive());
      this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
      this.built.setEconomicConstructionSite(this.coordinator.getActiveEconomicConstructionSite());
      this.syncTechSpaceVisualsAndStaff();
    }

    if (task.assignedBy === 'mayor') {
      this.mayor.showSpeechBubble(`${task.title} complete!`, 5.0);
    } else {
      this.commander.showSpeechBubble(`${task.title} complete!`, 5.0);
    }

    this.onTaskCompletedCallback?.(task);
  }

  getCivilizationSnapshot(): VillageCivilizationSnapshot {
    return {
      scheduleBlock: resolveScheduleBlock(this.clockHours),
      resources: this.coordinator.getResources(),
      harvestBoostActive: this.coordinator.isHarvestBoostActive(),
      tradeEventActive: this.coordinator.isTradeEventActive(),
      activeConstructionPlotIndex: this.coordinator.getActiveConstructionPlotIndex(),
      villagers: this.villagers.getVillagerSnapshots(),
      pendingProposals: this.coordinator.getPendingProposals(),
      activeTasks: this.coordinator.getActiveTasks(),
      completedTasks: this.coordinator.getCompletedTasks(),
      recentDecisions: this.coordinator.getRecentDecisions(),
      recentSocialEvents: this.villagers.getRecentSocialEvents(),
    };
  }

  exportCivilizationState(): SavedCivilizationState {
    return this.coordinator.exportState(this.villagers.exportSavedVillagers());
  }

  restoreCivilizationState(saved: SavedCivilizationState | undefined): void {
    if (!saved) return;
    this.coordinator.restoreState(saved);
    this.villagers.restoreSavedVillagers(saved.villagers);
    this.built.setHarvestBoostActive(this.coordinator.isHarvestBoostActive());
    this.built.setTradeEventActive(this.coordinator.isTradeEventActive());
    this.built.setConstructionPlotIndex(this.coordinator.getActiveConstructionPlotIndex());
  }

  triggerVillagerGreeting(interactableId: string): { title: string; message: string } | null {
    return this.villagers.triggerVillagerGreeting(interactableId, this.coordinator);
  }

  getGroundHeight(_x: number, _z: number): number {
    return 0;
  }

  getLocationInfo(x: number, z: number): RegionLocationInfo {
    return getVillageLocationInfo(x, z);
  }

  isPlayerReturningToForest(playerX: number, playerZ: number): boolean {
    return (
      Math.abs(playerX - VILLAGE_SOUTH_GATE.x) <= VILLAGE_SOUTH_GATE.width * 0.52 &&
      playerZ >= VILLAGE_SOUTH_GATE.triggerZ
    );
  }

  getPopulationSummary(): VillagePopulationSummary {
    return this.villagers.getPopulationSummary(
      this.mayor.getLocationSummary(),
      this.commander.getLocationSummary()
    );
  }

  applyOutdoorSurfaceWeather(mods: OutdoorWeatherVisualModifiers): void {
    this.nightFactor = mods.nightFactor;
    this.built.applyWeatherAndNight(mods);
  }

  setActive(active: boolean, _scene: THREE.Scene, _quality: GraphicsQuality): void {
    this.root.visible = active;
  }

  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.built.applyQuality(quality, isSoftwareGl);
    this.villagers.applyQuality(quality);

    const allowShadows = preset.shadowsEnabled && !isSoftwareGl;
    this.sunLight.castShadow = allowShadows;
    if (allowShadows && this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
    if (!this.root.visible) return;
    this.built.update(elapsed);
    this.mayor.update(dt, playerX, playerZ);
    this.commander.update(dt, playerX, playerZ);
    this.villagers.update(
      dt,
      playerX,
      playerZ,
      this.nightFactor,
      this.clockHours,
      this.weatherType,
      this.formattedTime,
      this.coordinator,
      this.economy,
      this.dayCount
    );

    const activeVillagers = this.villagers.getVillagerSnapshots().length;
    this.economy.updatePeriodicEconomy(
      dt,
      activeVillagers,
      this.coordinator.isTradeEventActive(),
      this.dayCount,
      this.formattedTime
    );

    const coordRes = this.coordinator.update(
      dt,
      this.villagers.getNpcPositions(),
      this.dynamicState,
      this.weatherType,
      this.dayCount,
      this.formattedTime,
      this.villagers.getAverageMorale(),
      this.economy
    );
    this.built.setConstructionPlotIndex(coordRes.activeConstructionPlotIndex);
    this.built.setEconomicConstructionSite(coordRes.activeEconomicConstructionSite);

    for (const completed of coordRes.completedTasks) {
      this.applyCompletedTaskWorldResult(completed);
    }

    // Phase 8 + Phase 9: Step research, advanced manufacturing, 8-stage spaceship build & launch sequence
    const techCounts = this.villagers.getTechWorkCounts();
    const techEvents = this.techSpace.update({
      dtSec: dt,
      activeScientistsWorking: techCounts.activeScientistsWorking,
      engineersOnLaunchSite: techCounts.engineersOnLaunchSite,
      economy: this.economy,
      day: this.dayCount,
      time: this.formattedTime,
    });

    this.spaceport.applyState({
      scienceCentreBuilt: this.techSpace.isScienceCentreBuilt(),
      scienceCentreExpanded: this.techSpace.isScienceCentreExpanded(),
      spaceFacilityBuilt: this.techSpace.isSpaceFacilityBuilt(),
      researchSecurityActive: this.techSpace.isResearchSecurityActive(),
      launchSiteSecured: this.techSpace.isLaunchSiteSecured(),
      spaceshipStage: this.techSpace.getSpaceshipStage(),
      activeConstructionSite: coordRes.activeTechConstructionSite,
    });
    this.spaceport.update(
      elapsed,
      this.techSpace.getLaunchPhase(),
      this.techSpace.getLaunchVisualProgress()
    );

    if (techEvents.completedTech) {
      this.mayor.showSpeechBubble(`Breakthrough: ${techEvents.completedTech.replace(/_/g, ' ')}!`, 5.0);
      this.onTechSpaceEventCallback?.({
        kind: 'research',
        title: 'Technology Researched',
        body: `Oakridge scientists completed research on ${techEvents.completedTech.replace(/_/g, ' ')}!`,
      });
    }
    if (techEvents.completedManufacturing) {
      this.onTechSpaceEventCallback?.({
        kind: 'manufacture',
        title: 'Component Manufactured',
        body: `Delivered +${techEvents.completedManufacturing.amount} ${techEvents.completedManufacturing.name} to Oakridge Warehouse.`,
      });
    }
    if (typeof techEvents.completedSpaceshipStage === 'number') {
      this.syncTechSpaceVisualsAndStaff();
      this.mayor.showSpeechBubble(
        `Spaceship Stage ${techEvents.completedSpaceshipStage}/8 complete!`,
        5.5
      );
      this.onTechSpaceEventCallback?.({
        kind: 'spaceship',
        title: `Spaceship Stage ${techEvents.completedSpaceshipStage}/8 Built`,
        body: `Engineers finished Stage ${techEvents.completedSpaceshipStage} of the Oakridge Explorer on the Launch Pad!`,
      });
    }
    if (techEvents.enteredOrbitNow) {
      this.onTechSpaceEventCallback?.({
        kind: 'orbit',
        title: 'Orbit Achieved!',
        body: 'Oakridge Explorer has cleared the atmosphere and entered Low Orbit!',
      });
    }
  }
}
