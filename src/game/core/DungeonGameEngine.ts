import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadWorldProgress, saveWorldProgress } from '../../services/worldSaveStorage';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { CAMERA_PRESETS, CameraController } from '../camera/CameraController';
import { CameraOcclusionFader } from '../camera/CameraOcclusionFader';
import { InputManager } from '../controls/InputManager';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { CollisionSystem } from '../physics/CollisionSystem';
import { PlayerController } from '../player/PlayerController';
import { PlayerModel } from '../player/PlayerModel';
import {
  detectSoftwareWebGL,
  GRAPHICS_PRESETS,
  GraphicsQuality,
} from '../rendering/GraphicsConfig';
import { EnvironmentManager } from '../world/environment/EnvironmentManager';
import {
  FOREST_PLAYER_SPAWN,
  FOREST_VILLAGE_GATE,
} from '../world/environment/TerrainManager';
import { VILLAGE_PLAYER_SPAWN } from '../world/regions/VillageMapData';
import { DayNightManager } from '../world/time/DayNightManager';
import { WorldTransitionManager } from '../world/transitions/WorldTransitionManager';
import { WeatherManager } from '../world/weather/WeatherManager';
import { WeatherType } from '../world/weather/WeatherTypes';
import { EconomyTradeResult, MerchantId, ResourceId } from '../economy/EconomyTypes';
import {
  PendingVillageOrder,
  VillageActionExecutionResult,
  VillageOrderActionId,
  VillageOrderParams,
} from '../future-ai/actions/VillageActionTypes';
import { LeadershipCharacterId } from '../future-ai/types/LeadershipAITypes';
import { TechId, TechSpaceActionResult } from '../technology/TechnologyTypes';
import { AudioSynth } from './AudioSynth';
import { EngineCallbacks, EngineHudSnapshot, GameSettings, WorldRegionId } from './GameStateTypes';
import { PerformanceMonitor } from './PerformanceMonitor';
import { ResourceTracker } from './ResourceTracker';

/**
 * Self-contained Three.js 3D Fantasy World Game Engine.
 * Runs independently of React UI, manages connected regions
 * (Ancient Dungeon <-> Whispering Forest <-> Oakridge Village),
 * dynamic Day/Night cycle, Weather simulation, and living NPCs.
 */
export class DungeonGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private cameraController!: CameraController;
  private tracker = new ResourceTracker();
  private materials!: MaterialLibrary;
  private collision!: CollisionSystem;
  private envManager!: EnvironmentManager;
  private dayNightManager!: DayNightManager;
  private weatherManager!: WeatherManager;
  private transitionManager = new WorldTransitionManager();
  private playerController!: PlayerController;
  private playerModel!: PlayerModel;
  private interactionSystem!: InteractionSystem;
  private inputManager!: InputManager;
  private occlusionFader = new CameraOcclusionFader();
  private readonly worldMoveInput = { moveX: 0, moveZ: 0, magnitude: 0 };
  private audioSynth = new AudioSynth();
  private perfMonitor = new PerformanceMonitor();

  private isSoftwareGl = false;
  private disposed = false;
  private paused = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudEmitAccum = 0;
  private saveAccum = 0;
  private lastLocationKey = '';
  private notifCounter = 0;
  private cameraPresetIndex = 0;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private contextLost = false;
  private inputBlocked = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
  }

  async init(): Promise<void> {
    try {
      this.callbacks.onLoadingProgress(10, 'Initializing WebGL renderer...');
      await this.yieldFrame();
      if (this.disposed) return;

      this.isSoftwareGl = detectSoftwareWebGL();
      const preset = GRAPHICS_PRESETS[this.settings.graphicsQuality];

      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && preset.antialias,
        powerPreference: 'high-performance',
        stencil: false,
      });
      this.renderer = renderer;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadowsEnabled;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      renderer.setPixelRatio(this.computeEffectivePixelRatio(preset.maxPixelRatio));
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.className = 'game-touch-surface';

      renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

      this.container.innerHTML = '';
      this.container.appendChild(renderer.domElement);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0b0d17);
      this.scene.fog = new THREE.FogExp2(0x0b0d17, preset.fogDensity);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.5;
      roomEnv.dispose();
      pmremGenerator.dispose();

      this.callbacks.onLoadingProgress(30, 'Forging ancient stone & wood textures...');
      await this.yieldFrame();
      if (this.disposed) return;

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      this.materials = new MaterialLibrary(this.tracker, preset.textureSize, maxAniso);

      this.callbacks.onLoadingProgress(52, 'Carving dungeon arches, sanctum & exit gate...');
      await this.yieldFrame();
      if (this.disposed) return;

      this.collision = new CollisionSystem();
      this.envManager = new EnvironmentManager(
        this.scene,
        this.materials,
        this.tracker,
        this.collision,
        this.settings.graphicsQuality,
        this.isSoftwareGl
      );
      this.envManager.setOnVillageTaskCompleted((task) => {
        this.envManager.refreshVillageColliders();
        this.audioSynth.playInteractChime('relic');
        this.pushNotification(
          `Village Task Completed · ${task.title}`,
          task.resultSummary ?? `${task.assignedNpcNames.join(' & ')} finished ${task.title}.`
        );
        this.persistWorldProgress();
        this.emitHudSnapshot();
      });

      this.envManager.setOnTechSpaceEvent((ev) => {
        if (ev.kind === 'spaceship') {
          this.envManager.refreshVillageColliders();
        }
        this.audioSynth.playInteractChime('relic');
        this.pushNotification(ev.title, ev.body);
        this.persistWorldProgress();
        this.emitHudSnapshot();
        if (ev.kind === 'orbit' && this.envManager.getActiveRegionId() === 'village') {
          void this.transitionToRegion('space', 'from_village');
        }
      });

      // Dynamic Day/Night celestial sky & Weather simulation layers (starts in cozy Golden Twilight 18:45)
      this.dayNightManager = new DayNightManager(
        this.tracker,
        17.4 * 60,
        1,
        this.settings.graphicsQuality
      );
      this.weatherManager = new WeatherManager(
        this.tracker,
        this.settings.graphicsQuality,
        'sunny'
      );
      this.scene.add(this.dayNightManager.skyGroup);
      this.scene.add(this.weatherManager.root);

      const playerModel = new PlayerModel(this.materials, this.tracker);
      this.playerModel = playerModel;
      this.scene.add(playerModel.root);
      this.playerController = new PlayerController(playerModel, this.collision);

      this.interactionSystem = new InteractionSystem(
        this.envManager.dungeonRegion.interactables,
        this.envManager.dungeonRegion.props,
        this.envManager.dungeonRegion.runeCircles
      );

      this.cameraPresetIndex = this.settings.cameraMode === 'top' ? CAMERA_PRESETS.length - 1 : 0;
      const isTopMode = this.settings.cameraMode === 'top';
      this.cameraController = new CameraController(width / Math.max(1, height), {
        distance: this.settings.cameraDistance,
        angleDeg: this.settings.cameraAngleDeg,
        shoulderOffset: isTopMode ? 0 : undefined,
        fov: isTopMode ? 46 : undefined,
      });
      this.cameraController.setSensitivity(this.settings.cameraSensitivity);
      this.cameraController.setViewDistance(preset.viewDistance);
      this.cameraController.resize(width, height);
      this.occlusionFader.setQuality(this.settings.graphicsQuality);

      this.callbacks.onLoadingProgress(76, 'Restoring expedition state...');
      await this.restoreSavedWorldState();
      if (this.disposed) return;

      this.inputManager = new InputManager({
        onAction: () => this.triggerAction(),
        onInteract: () => this.triggerInteract(),
        onCycleCamera: () => this.cycleCameraPreset(),
        onToggleSettings: () => this.callbacks.onToggleSettings(),
      });

      this.audioSynth.setConfig(this.settings.soundEnabled, this.settings.soundVolume);
      this.audioSynth.setEnvironment(this.envManager.getActiveRegionId());

      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleResize);
      window.addEventListener('pagehide', this.handlePageHide);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.container);
      }

      this.callbacks.onLoadingProgress(94, 'Warming world shaders...');
      if (!this.isSoftwareGl) {
        renderer.compile(this.scene, this.cameraController.camera);
      }
      await this.yieldFrame();
      if (this.disposed) return;

      this.callbacks.onLoadingProgress(100, 'Entering AI Living World...');
      this.emitHudSnapshot();
      this.callbacks.onReady();

      this.clock.start();
      this.tick();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to initialize 3D WebGL renderer on this device.';
      this.callbacks.onError(msg);
    }
  }

  private async restoreSavedWorldState(): Promise<void> {
    const saved = loadWorldProgress();
    if (!saved) {
      const region = this.envManager.getActiveRegion();
      this.cameraController.setRegionLimits(
        region.cameraBounds,
        (x, z) => region.getGroundHeight(x, z),
        region.isOutdoor,
        (x0, z0, x1, z1) => this.collision.resolveCameraRay(x0, z0, x1, z1)
      );
      this.cameraController.snapTo(
        this.playerController.position.x,
        this.playerController.position.y,
        this.playerController.position.z,
        this.playerController.getSnapshot().yaw
      );
      this.occlusionFader.setRegionRoot(region.root);
      return;
    }

    this.interactionSystem.restoreSavedState(
      saved.discoveredRelicIds,
      saved.activatedInteractableIds
    );
    this.playerController.setHealth(saved.health);
    this.dayNightManager.restoreTime(saved.worldTimeMinutes, saved.worldDayCount);
    this.weatherManager.setWeather(saved.weatherType, true);
    this.weatherManager.setAutoCycleEnabled(saved.weatherAutoCycle);
    this.envManager.setVillageDynamicState(saved.villageState);
    this.envManager.setVillageCivilizationState(saved.civilizationState);
    this.envManager.setVillageEconomyState(saved.economyState);
    this.envManager.setVillageTechSpaceState(saved.techSpaceState);

    if (saved.dungeonExitOpen || saved.regionId !== 'dungeon') {
      this.envManager.setDungeonExitOpen(true, true);
    }

    if (saved.regionId === 'forest') {
      this.callbacks.onLoadingProgress(85, 'Preparing Whispering Forest...');
      const forest = await this.envManager.ensureForestLoaded();
      this.interactionSystem.registerRegion(
        'forest',
        forest.interactables,
        forest.props,
        forest.runeCircles
      );
      await this.envManager.activateRegion('forest');
      this.interactionSystem.setActiveRegion('forest');
    } else if (saved.regionId === 'village') {
      this.callbacks.onLoadingProgress(85, 'Preparing Oakridge Village...');
      const village = await this.envManager.ensureVillageLoaded();
      this.interactionSystem.registerRegion(
        'village',
        village.interactables,
        village.props,
        village.runeCircles
      );
      await this.envManager.activateRegion('village');
      this.interactionSystem.setActiveRegion('village');
    } else if (saved.regionId === 'space') {
      this.callbacks.onLoadingProgress(85, 'Entering Low Planetary Orbit...');
      await this.envManager.ensureVillageLoaded();
      const space = await this.envManager.ensureSpaceLoaded();
      this.interactionSystem.registerRegion(
        'space',
        space.interactables,
        space.props,
        space.runeCircles
      );
      await this.envManager.activateRegion('space');
      this.interactionSystem.setActiveRegion('space');
      this.playerModel.root.visible = false;
    }

    const activeRegion = this.envManager.getActiveRegion();
    this.playerController.setGroundHeightProvider((x, z) => activeRegion.getGroundHeight(x, z));
    this.playerController.teleport(saved.playerX, saved.playerZ, saved.playerYaw);
    this.cameraController.setRegionLimits(
      activeRegion.cameraBounds,
      (x, z) => activeRegion.getGroundHeight(x, z),
      activeRegion.isOutdoor,
      (x0, z0, x1, z1) => this.collision.resolveCameraRay(x0, z0, x1, z1)
    );
    if (activeRegion.id === 'space') {
      const space = this.envManager.getSpaceRegion();
      if (space) {
        this.cameraController.snapTo(
          space.spacecraftPos.x,
          space.spacecraftPos.y,
          space.spacecraftPos.z,
          space.spacecraftYaw
        );
      }
    } else {
      this.cameraController.snapTo(
        this.playerController.position.x,
        this.playerController.position.y,
        this.playerController.position.z,
        saved.playerYaw
      );
    }
    this.occlusionFader.setRegionRoot(activeRegion.root);
  }

  private persistWorldProgress(): void {
    if (!this.playerController || !this.interactionSystem || !this.envManager) return;
    const snap = this.playerController.getSnapshot();
    const clockSnap = this.dayNightManager.getClockSnapshot();
    const weatherSnap = this.weatherManager.getSnapshot();

    saveWorldProgress({
      regionId: this.envManager.getActiveRegionId(),
      playerX: snap.x,
      playerZ: snap.z,
      playerYaw: snap.yaw,
      health: snap.health,
      discoveredRelicIds: this.interactionSystem.getDiscoveredRelicIds(),
      activatedInteractableIds: this.interactionSystem.getActivatedIds(),
      dungeonExitOpen: this.envManager.isDungeonExitOpen(),
      worldTimeMinutes: clockSnap.timeMinutes,
      worldDayCount: clockSnap.dayCount,
      weatherType: weatherSnap.current,
      weatherAutoCycle: weatherSnap.autoCycleEnabled,
      villageState: this.envManager.getVillageDynamicState(),
      civilizationState: this.envManager.getVillageCivilizationState(),
      economyState: this.envManager.getVillageEconomyState(),
      techSpaceState: this.envManager.getVillageTechSpaceState(),
    });
  }

  private yieldFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  private computeEffectivePixelRatio(maxRatio: number): number {
    if (this.isSoftwareGl) return 1;
    return Math.min(window.devicePixelRatio || 1, maxRatio);
  }

  // --- Developer / Settings World Simulation Controls ---

  setWorldTimeHours(hours: number): void {
    this.dayNightManager?.setTimeHours(hours);
    this.persistWorldProgress();
    this.emitHudSnapshot();
  }

  setWorldTimeScale(scale: number): void {
    this.dayNightManager?.setTimeScale(scale);
    this.emitHudSnapshot();
  }

  setWeather(weather: WeatherType, instant = false): void {
    this.weatherManager?.setWeather(weather, instant);
    this.persistWorldProgress();
    this.emitHudSnapshot();
  }

  setWeatherAutoCycle(enabled: boolean): void {
    this.weatherManager?.setAutoCycleEnabled(enabled);
    this.persistWorldProgress();
    this.emitHudSnapshot();
  }

  setNpcTalking(characterId: 'mayor' | 'commander' | null): void {
    const village = this.envManager?.getVillageRegion();
    if (!village) return;
    village.mayor.setTalking(characterId === 'mayor');
    village.commander.setTalking(characterId === 'commander');
  }

  /**
   * Executes a World Owner-confirmed, allowlisted village order in 3D Oakridge Village,
   * updates physics colliders, saves progress, notifies the HUD, and refreshes snapshots.
   */
  async executeConfirmedVillageOrder(
    order: PendingVillageOrder
  ): Promise<VillageActionExecutionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }

    const village = await this.envManager.ensureVillageLoaded();
    const res = village.executeConfirmedOrder(order);
    if (res.ok) {
      this.envManager.refreshVillageColliders();
      this.audioSynth.playInteractChime('relic');
      this.pushNotification(order.title, res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async approveVillageTask(taskId: string): Promise<VillageActionExecutionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.approvePendingTask(taskId);
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.pushNotification('World Owner Approval', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async rejectVillageTask(taskId: string): Promise<VillageActionExecutionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.rejectPendingTask(taskId);
    if (res.ok) {
      this.pushNotification('Proposal Declined', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async dispatchVillageQuickTask(options: {
    leader: LeadershipCharacterId;
    actionId: VillageOrderActionId;
    title: string;
    description: string;
    params?: VillageOrderParams;
  }): Promise<VillageActionExecutionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.dispatchQuickTask(options);
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.pushNotification(options.title, res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async buyFromVillageMerchant(
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId?: string
  ): Promise<EconomyTradeResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.buyFromMerchant(merchantId, resourceId, quantity, clientTxId);
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async sellToVillageMerchant(
    merchantId: MerchantId,
    resourceId: ResourceId,
    quantity: number,
    clientTxId?: string
  ): Promise<EconomyTradeResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.sellToMerchant(merchantId, resourceId, quantity, clientTxId);
    if (res.ok) {
      this.audioSynth.playInteractChime('flame');
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  // --- Phase 8 + Phase 9 Technology Research, Manufacturing, Spacecraft & Launch Controls ---

  async startTechResearch(techId: TechId): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.startTechResearch(techId);
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async startManufacturingJob(recipeId: string): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.startManufacturingJob(recipeId);
    if (res.ok) {
      this.audioSynth.playInteractChime('flame');
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async recruitTechSpecialist(): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.recruitTechSpecialist();
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.pushNotification('Specialist Recruited', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async approveSpaceProgramme(): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.approveSpaceProgramme();
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.pushNotification('Oakridge Space Programme', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async approveNextSpaceshipStage(): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.approveNextSpaceshipStage();
    if (res.ok) {
      this.audioSynth.playInteractChime('relic');
      this.pushNotification('Spaceship Stage Approved', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async authorizeSpaceLaunch(): Promise<TechSpaceActionResult> {
    if (this.disposed || !this.envManager) {
      return { ok: false, summary: 'World engine is not ready.' };
    }
    const village = await this.envManager.ensureVillageLoaded();
    const res = village.authorizeSpaceLaunch();
    if (res.ok) {
      this.audioSynth.playGateOpen();
      this.pushNotification('LAUNCH AUTHORIZED!', res.summary);
      this.persistWorldProgress();
      this.emitHudSnapshot();
    }
    return res;
  }

  async returnFromSpaceToVillage(): Promise<void> {
    if (this.disposed || !this.envManager) return;
    if (this.envManager.getActiveRegionId() !== 'space') return;
    const village = await this.envManager.ensureVillageLoaded();
    village.resetLaunchPadAfterReturn();
    await this.transitionToRegion('village', 'from_space');
  }

  setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    this.inputManager?.setInputBlocked(blocked);
  }

  setJoystickVector(x: number, y: number, magnitude: number): void {
    if (this.inputBlocked || this.transitionManager.isTransitioning) return;
    this.audioSynth.unlock();
    this.inputManager?.setJoystickVector(x, y, magnitude);
  }

  addCameraLookDelta(deltaX: number, deltaY: number): void {
    if (this.disposed || this.paused || this.inputBlocked || this.transitionManager.isTransitioning) {
      return;
    }
    this.cameraController?.addLookDelta(deltaX, deltaY);
  }

  adjustCameraDistance(deltaMeters: number): void {
    if (this.disposed || this.paused || this.inputBlocked || this.transitionManager.isTransitioning) {
      return;
    }
    this.cameraController?.adjustDistance(deltaMeters);
  }

  triggerAction(): void {
    if (this.disposed || this.paused || this.inputBlocked || this.transitionManager.isTransitioning) {
      return;
    }
    this.audioSynth.unlock();
    if (!this.playerController.triggerAction()) return;

    this.audioSynth.playSwordSlash();
    const snap = this.playerController.getSnapshot();
    const hitProp = this.interactionSystem.triggerSlashImpact(snap.x, snap.z, snap.yaw);
    if (hitProp) {
      this.audioSynth.playWoodThump();
    }
    this.emitHudSnapshot();
  }

  triggerInteract(): void {
    if (this.disposed || this.paused || this.inputBlocked || this.transitionManager.isTransitioning) {
      return;
    }
    this.audioSynth.unlock();
    const prompt = this.interactionSystem.getActivePrompt();
    if (!prompt) return;

    // 1. Leadership NPCs — open dedicated Mayor Aldric or Commander Lyra AI chat
    if (prompt.id === 'npc_mayor') {
      const village = this.envManager.getVillageRegion();
      village?.mayor.setTalking(true);
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenCharacterChat?.('mayor');
      return;
    }
    if (prompt.id === 'npc_commander') {
      const village = this.envManager.getVillageRegion();
      village?.commander.setTalking(true);
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenCharacterChat?.('commander');
      return;
    }

    // 2. Phase 7 Economic 3D Interactables — Warehouse & Marketplace Trade Board
    if (prompt.id === 'village_warehouse_door') {
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenVillagePanel?.('economy');
      return;
    }
    if (prompt.id === 'village_marketplace_board') {
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenVillagePanel?.('market');
      return;
    }

    // 2b. Phase 8/9 3D Science, Space Facility & Launch Control Consoles
    if (prompt.id === 'village_science_console' || prompt.id === 'village_space_console') {
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenVillagePanel?.('research');
      return;
    }
    if (prompt.id === 'village_launch_console') {
      this.audioSynth.playInteractChime('relic');
      this.callbacks.onOpenVillagePanel?.('spaceport');
      return;
    }

    // 3. Autonomous Living Villagers — contextual zero-API greeting
    if (prompt.id.startsWith('villager_')) {
      const village = this.envManager.getVillageRegion();
      const greeting = village?.triggerVillagerGreeting(prompt.id);
      if (greeting) {
        this.audioSynth.playInteractChime('flame');
        this.pushNotification(greeting.title, greeting.message);
      }
      return;
    }

    // 3. Dungeon Exit Gate
    if (prompt.id === 'dungeon_exit_door') {
      if (!this.envManager.isDungeonExitOpen()) {
        const res = this.interactionSystem.interact();
        this.envManager.setDungeonExitOpen(true, false);
        this.playerController.triggerInteractAnimation(res?.targetX ?? 0, res?.targetZ ?? -21.1);
        this.audioSynth.playGateOpen();
        this.pushNotification(
          'Ancient Exit Gate Opened',
          'Walk north through the archway to enter the Whispering Forest.'
        );
        this.persistWorldProgress();
        this.emitHudSnapshot();
      } else {
        void this.transitionToRegion('forest', 'from_dungeon');
      }
      return;
    }

    // 4. Forest <-> Dungeon & Forest <-> Village portals
    if (prompt.id === 'forest_dungeon_entrance') {
      void this.transitionToRegion('dungeon', 'from_forest');
      return;
    }
    if (prompt.id === 'forest_village_gate') {
      void this.transitionToRegion('village', 'from_forest');
      return;
    }
    if (prompt.id === 'village_south_gate') {
      void this.transitionToRegion('forest', 'from_village');
      return;
    }

    // 5. Standard world interactables (relics, braziers, notice board, etc.)
    const result = this.interactionSystem.interact();
    if (!result) return;

    this.playerController.triggerInteractAnimation(result.targetX, result.targetZ);
    this.audioSynth.playInteractChime(result.type === 'brazier' ? 'flame' : 'relic');
    this.pushNotification(
      result.newlyDiscoveredRelic ? `Relic Discovered · ${result.title}` : result.title,
      result.message
    );
    this.persistWorldProgress();
    this.emitHudSnapshot();
  }

  private async transitionToRegion(
    targetRegion: WorldRegionId,
    origin: 'from_dungeon' | 'from_forest' | 'from_village' | 'from_space'
  ): Promise<void> {
    if (!this.transitionManager.canTrigger) return;

    let spawnX = 0;
    let spawnZ = 0;
    let spawnYaw = Math.PI;
    let label = 'Traveling...';
    let arrivalHint = '';

    if (targetRegion === 'dungeon') {
      const returnSpot = this.envManager.dungeonRegion.getExitPortalReturnPos();
      spawnX = returnSpot.x;
      spawnZ = returnSpot.z;
      spawnYaw = returnSpot.yaw;
      label = 'Returning to the Ancient Dungeon...';
      arrivalHint = 'Back inside the Sanctum of Awakening.';
    } else if (targetRegion === 'forest') {
      if (origin === 'from_village') {
        spawnX = FOREST_VILLAGE_GATE.returnSpawnX;
        spawnZ = FOREST_VILLAGE_GATE.returnSpawnZ;
        spawnYaw = 0; // Face south back along the forest trail
        label = 'Entering the Whispering Forest...';
        arrivalHint = 'South along the forest trail leads to the bridge and Ancient Vault.';
      } else {
        spawnX = FOREST_PLAYER_SPAWN.x;
        spawnZ = FOREST_PLAYER_SPAWN.z;
        spawnYaw = FOREST_PLAYER_SPAWN.yaw;
        label = 'Stepping into the Whispering Forest...';
        arrivalHint = 'Follow the northern trail past Starlight Ruins to reach Oakridge Village.';
      }
    } else if (targetRegion === 'space') {
      spawnX = 0;
      spawnZ = 0;
      spawnYaw = Math.PI;
      label = 'Ascending to Low Planetary Orbit...';
      arrivalHint = 'Welcome to Orbit above Oakridge Prime! Pilot the Oakridge Explorer or return to Oakridge anytime.';
    } else {
      if (origin === 'from_space') {
        spawnX = 0;
        spawnZ = -52.5;
        spawnYaw = Math.PI;
        label = 'Re-entering Oakridge Atmosphere...';
        arrivalHint = 'Safely landed back at Oakridge Launch Control Plateau.';
      } else {
        spawnX = VILLAGE_PLAYER_SPAWN.x;
        spawnZ = VILLAGE_PLAYER_SPAWN.z;
        spawnYaw = VILLAGE_PLAYER_SPAWN.yaw;
        label = 'Entering Oakridge Village...';
        arrivalHint = 'Visit Mayor Aldric at Town Hall (north) or Commander Lyra at Headquarters (east).';
      }
    }

    await this.transitionManager.execute(
      { targetRegion, spawnX, spawnZ, spawnYaw, label },
      {
        onFadeStart: (text) => {
          this.callbacks.onTransitionState?.(true, text);
        },
        onPerformSwap: async (req) => {
          if (req.targetRegion === 'forest') {
            const forest = await this.envManager.ensureForestLoaded();
            this.interactionSystem.registerRegion(
              'forest',
              forest.interactables,
              forest.props,
              forest.runeCircles
            );
          } else if (req.targetRegion === 'village') {
            const village = await this.envManager.ensureVillageLoaded();
            this.interactionSystem.registerRegion(
              'village',
              village.interactables,
              village.props,
              village.runeCircles
            );
          } else if (req.targetRegion === 'space') {
            const space = await this.envManager.ensureSpaceLoaded();
            space.resetOrbitalPosition();
            this.interactionSystem.registerRegion(
              'space',
              space.interactables,
              space.props,
              space.runeCircles
            );
          }

          const region = await this.envManager.activateRegion(req.targetRegion);
          this.interactionSystem.setActiveRegion(req.targetRegion);
          this.playerModel.root.visible = req.targetRegion !== 'space';
          this.playerController.setGroundHeightProvider((x, z) => region.getGroundHeight(x, z));
          this.playerController.teleport(req.spawnX, req.spawnZ, req.spawnYaw);
          this.cameraController.setRegionLimits(
            region.cameraBounds,
            (x, z) => region.getGroundHeight(x, z),
            region.isOutdoor,
            (x0, z0, x1, z1) => this.collision.resolveCameraRay(x0, z0, x1, z1)
          );
          if (req.targetRegion === 'space') {
            const space = this.envManager.getSpaceRegion();
            if (space) {
              this.cameraController.snapTo(
                space.spacecraftPos.x,
                space.spacecraftPos.y,
                space.spacecraftPos.z,
                space.spacecraftYaw
              );
            }
          } else {
            this.cameraController.snapTo(
              this.playerController.position.x,
              this.playerController.position.y,
              this.playerController.position.z,
              req.spawnYaw
            );
          }
          this.occlusionFader.setRegionRoot(region.root);
          this.audioSynth.setEnvironment(req.targetRegion);

          if (!this.isSoftwareGl) {
            this.renderer.compile(this.scene, this.cameraController.camera);
          }

          this.lastLocationKey = '';
          this.persistWorldProgress();
          this.emitHudSnapshot();
          this.pushNotification(region.name, arrivalHint);
        },
        onFadeEnd: () => {
          this.callbacks.onTransitionState?.(false);
        },
      }
    );
  }

  /**
   * Switches between Over-the-Shoulder (Free Fire / GTA 6) and Classic Top View in 1 tap.
   */
  toggleCameraViewMode(): void {
    const nextIsTop = this.settings.cameraMode !== 'top';
    const presetIndex = nextIsTop ? CAMERA_PRESETS.length - 1 : 0;
    const preset = CAMERA_PRESETS[presetIndex];
    this.cameraPresetIndex = presetIndex;

    const patch: Partial<GameSettings> = {
      cameraMode: nextIsTop ? 'top' : 'shoulder',
      cameraDistance: preset.distance,
      cameraAngleDeg: preset.angleDeg,
    };
    this.settings = { ...this.settings, ...patch };
    this.cameraController?.setConfig({
      distance: preset.distance,
      angleDeg: preset.angleDeg,
      shoulderOffset: preset.shoulderOffset,
      fov: preset.fov,
    });
    if (nextIsTop) {
      this.cameraController?.resetYawToNorth();
    } else if (this.playerController) {
      this.cameraController?.alignBehindPlayer(this.playerController.getSnapshot().yaw, false);
    }
    this.callbacks.onCameraSettingsChange?.(patch);
    this.emitHudSnapshot();
  }

  cycleCameraPreset(): void {
    this.toggleCameraViewMode();
  }

  updateSettings(next: GameSettings): void {
    const prevQuality = this.settings.graphicsQuality;
    const prevMode = this.settings.cameraMode;
    this.settings = { ...next };

    const isTop = next.cameraMode === 'top';
    // Match closest preset label for HUD
    if (isTop) {
      this.cameraPresetIndex = CAMERA_PRESETS.length - 1;
    } else {
      let bestIdx = 0;
      let bestDiff = Infinity;
      for (let i = 0; i < CAMERA_PRESETS.length - 1; i++) {
        const diff = Math.abs(CAMERA_PRESETS[i].distance - next.cameraDistance);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      this.cameraPresetIndex = bestIdx;
    }

    this.cameraController?.setSensitivity(next.cameraSensitivity);
    this.cameraController?.setConfig({
      distance: next.cameraDistance,
      angleDeg: next.cameraAngleDeg,
      shoulderOffset: isTop ? 0 : CAMERA_PRESETS[this.cameraPresetIndex].shoulderOffset,
      fov: isTop ? 46 : CAMERA_PRESETS[this.cameraPresetIndex].fov,
    });
    if (prevMode !== next.cameraMode) {
      if (isTop) {
        this.cameraController?.resetYawToNorth();
      } else if (this.playerController) {
        this.cameraController?.alignBehindPlayer(this.playerController.getSnapshot().yaw, false);
      }
    }
    this.audioSynth.setConfig(next.soundEnabled, next.soundVolume);

    if (prevQuality !== next.graphicsQuality) {
      this.applyGraphicsPreset(next.graphicsQuality);
    }
    this.emitHudSnapshot();
  }

  private applyGraphicsPreset(quality: GraphicsQuality): void {
    const preset = GRAPHICS_PRESETS[quality];
    if (!this.renderer || !this.materials || !this.envManager) return;

    this.renderer.setPixelRatio(this.computeEffectivePixelRatio(preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadowsEnabled;
    this.cameraController?.setViewDistance(preset.viewDistance);
    this.occlusionFader.setQuality(quality);

    if (!this.envManager.getActiveRegion().isOutdoor && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = preset.fogDensity;
    }

    this.materials.rebuildForResolution(preset.textureSize);
    this.envManager.applyQuality(quality, this.isSoftwareGl);
    this.weatherManager?.setQuality(quality);
    this.dayNightManager?.applyQuality(quality);
  }

  private handleAutoDowngrade = (): void => {
    const curr = this.settings.graphicsQuality;
    const next: GraphicsQuality | null =
      curr === 'high' ? 'balanced' : curr === 'balanced' ? 'performance' : null;
    if (!next) return;

    this.settings.graphicsQuality = next;
    this.applyGraphicsPreset(next);
    this.callbacks.onAutoQualityChange(next);
    this.pushNotification(
      'Adaptive Graphics',
      `Switched to ${GRAPHICS_PRESETS[next].label} preset to maintain smooth frame rate.`
    );
  };

  private pushNotification(title: string, body: string): void {
    this.notifCounter += 1;
    this.callbacks.onNotification({
      id: this.notifCounter,
      title,
      body,
    });
  }

  /**
   * Synchronously computes the latest authoritative HUD/world snapshot.
   * Used for HUD updates, AETHER, Mayor Aldric, and Commander Lyra grounding.
   */
  getLiveHudSnapshot(): EngineHudSnapshot | null {
    if (!this.playerController || !this.interactionSystem || !this.envManager) return null;
    const snap = this.playerController.getSnapshot();
    const region = this.envManager.getActiveRegion();
    const loc = region.getLocationInfo(snap.x, snap.z);
    const village = this.envManager.getVillageRegion();

    return {
      regionId: region.id,
      regionName: region.name,
      isOutdoor: region.isOutdoor,
      playerX: snap.x,
      playerY: snap.y,
      playerZ: snap.z,
      playerYaw: snap.yaw,
      playerState: snap.state,
      health: snap.health,
      maxHealth: snap.maxHealth,
      stamina: snap.stamina,
      maxStamina: snap.maxStamina,
      actionCooldownNorm: snap.actionCooldownNorm,
      roomId: loc.id,
      roomName: loc.name,
      roomSubtitle: loc.subtitle,
      nearbyLandmarks: loc.nearbyLandmarks,
      dungeonExitOpen: this.envManager.isDungeonExitOpen(),
      relicsFound: this.interactionSystem.getDiscoveredRelicCount(),
      totalRelics: this.interactionSystem.totalRelics,
      discoveredRelics: this.interactionSystem.getDiscoveredRelicTitles(),
      activePrompt: this.interactionSystem.getActivePrompt(),
      cameraMode: this.settings.cameraMode,
      cameraPresetLabel: CAMERA_PRESETS[this.cameraPresetIndex]?.label ?? 'Free Fire',
      activeQuality: this.settings.graphicsQuality,
      clock: this.dayNightManager.getClockSnapshot(),
      weather: this.weatherManager.getSnapshot(),
      villageSummary: village?.getPopulationSummary(),
      villageState: this.envManager.getVillageDynamicState(),
      villageCivilization: village?.getCivilizationSnapshot(),
      villageEconomy: village?.getEconomySnapshot(),
      techSpace: village?.getTechSpaceSnapshot(),
    };
  }

  private emitHudSnapshot(): void {
    const snapshot = this.getLiveHudSnapshot();
    if (!snapshot) return;

    const locationKey = `${snapshot.regionId}:${snapshot.roomId}`;
    if (this.lastLocationKey && this.lastLocationKey !== locationKey) {
      this.pushNotification(snapshot.roomName, snapshot.roomSubtitle);
    }
    this.lastLocationKey = locationKey;

    this.callbacks.onHudUpdate(snapshot);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);

    if (!this.paused && !this.contextLost) {
      this.elapsed += dt;
      this.transitionManager.update(dt);

      const activeRegion = this.envManager.getActiveRegion();
      const rawMoveInput = this.transitionManager.isTransitioning
        ? { moveX: 0, moveZ: 0, magnitude: 0 }
        : this.inputManager.getMoveInput();

      // Convert joystick / WASD screen-space input into camera-relative world movement
      const camYaw = this.cameraController.getYaw();
      const sinCam = Math.sin(camYaw);
      const cosCam = Math.cos(camYaw);
      const camForwardX = -sinCam;
      const camForwardZ = -cosCam;
      const camRightX = cosCam;
      const camRightZ = -sinCam;

      this.worldMoveInput.moveX = camRightX * rawMoveInput.moveX + camForwardX * -rawMoveInput.moveZ;
      this.worldMoveInput.moveZ = camRightZ * rawMoveInput.moveX + camForwardZ * -rawMoveInput.moveZ;
      this.worldMoveInput.magnitude = rawMoveInput.magnitude;

      let px = this.playerController.position.x;
      let py = this.playerController.position.y;
      let pz = this.playerController.position.z;

      if (activeRegion.id === 'space') {
        const space = this.envManager.getSpaceRegion();
        if (space) {
          space.updateFlight(
            dt,
            this.worldMoveInput.moveX,
            this.worldMoveInput.moveZ,
            this.worldMoveInput.magnitude
          );
          px = space.spacecraftPos.x;
          py = space.spacecraftPos.y;
          pz = space.spacecraftPos.z;
          this.playerController.position.set(px, py, pz);
          this.cameraController.update(
            dt,
            px,
            py,
            pz,
            space.spacecraftVel.x,
            space.spacecraftVel.z,
            rawMoveInput.moveX
          );
        }
      } else {
        this.playerController.update(dt, this.elapsed, this.worldMoveInput, () => {
          const footstepSurface = activeRegion.id === 'forest' ? 'grass' : 'stone';
          this.audioSynth.playFootstep(footstepSurface);
        });

        px = this.playerController.position.x;
        py = this.playerController.position.y;
        pz = this.playerController.position.z;

        this.cameraController.update(
          dt,
          px,
          py,
          pz,
          this.playerController.velocity.x,
          this.playerController.velocity.z,
          rawMoveInput.moveX
        );
        this.occlusionFader.update(dt, this.cameraController.camera, px, py, pz);
      }

      // Update continuous world clock & outdoor Day/Night + Weather atmosphere
      const celestial = this.dayNightManager.update(
        dt,
        activeRegion.isOutdoor,
        px,
        pz,
        this.weatherManager.getCloudCover()
      );
      this.weatherManager.update({
        dt,
        elapsed: this.elapsed,
        isOutdoor: activeRegion.isOutdoor,
        scene: this.scene,
        celestial,
        outdoorRegion: this.envManager.getOutdoorAtmosphereTarget(),
        playerX: px,
        playerY: py,
        playerZ: pz,
        onThunder: (strength) => this.audioSynth.playThunder(strength),
      });

      const weatherSnap = this.weatherManager.getSnapshot();
      const rainAudio =
        weatherSnap.current === 'rain' || weatherSnap.current === 'thunderstorm'
          ? weatherSnap.intensity
          : weatherSnap.wetness * 0.4;
      this.audioSynth.setWeatherAudio(rainAudio, weatherSnap.windStrength);
      this.audioSynth.updateAmbience(dt, celestial.nightFactor < 0.45 && weatherSnap.snowCoverage < 0.4);

      const clockSnap = this.dayNightManager.getClockSnapshot();
      this.envManager.syncVillageEnvironment(
        clockSnap.timeMinutes / 60,
        clockSnap.formattedTime,
        clockSnap.dayCount,
        weatherSnap.current
      );
      this.envManager.update(dt, this.elapsed, px, pz);
      this.interactionSystem.update(dt, this.elapsed, px, pz);

      // Check spatial portal crossings across all 3 connected regions
      if (this.transitionManager.canTrigger) {
        if (
          activeRegion.id === 'dungeon' &&
          this.envManager.dungeonRegion.isPlayerExitingToForest(px, pz)
        ) {
          void this.transitionToRegion('forest', 'from_dungeon');
        } else if (activeRegion.id === 'forest') {
          const forest = this.envManager.getForestRegion();
          if (forest?.isPlayerEnteringDungeon(px, pz)) {
            void this.transitionToRegion('dungeon', 'from_forest');
          } else if (forest?.isPlayerEnteringVillage(px, pz)) {
            void this.transitionToRegion('village', 'from_forest');
          }
        } else if (
          activeRegion.id === 'village' &&
          this.envManager.getVillageRegion()?.isPlayerReturningToForest(px, pz)
        ) {
          void this.transitionToRegion('forest', 'from_village');
        }
      }

      this.renderer.render(this.scene, this.cameraController.camera);

      // Periodic autosave (every 4s) so region, position, clock, and weather survive reloads
      this.saveAccum += dt;
      if (this.saveAccum >= 4.0) {
        this.saveAccum = 0;
        this.persistWorldProgress();
      }

      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.066) {
        this.hudEmitAccum = 0;
        this.emitHudSnapshot();
      }

      const metrics = this.perfMonitor.update(
        rawDt,
        this.renderer,
        this.settings.autoQualityFallback,
        this.isSoftwareGl,
        this.handleAutoDowngrade
      );
      if (metrics) {
        this.callbacks.onPerformanceUpdate(metrics);
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize = (): void => {
    if (this.disposed || !this.renderer || !this.cameraController) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const preset = GRAPHICS_PRESETS[this.settings.graphicsQuality];
    this.renderer.setPixelRatio(this.computeEffectivePixelRatio(preset.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.cameraController.resize(width, height);
  };

  private handlePageHide = (): void => {
    this.persistWorldProgress();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.persistWorldProgress();
    }
    this.paused = document.hidden;
    if (!this.paused) {
      this.clock.getDelta();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.pushNotification('Graphics Context Paused', 'Restoring WebGL world view...');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.clock.getDelta();
    this.pushNotification('Graphics Restored', '3D rendering resumed.');
  };

  dispose(): void {
    this.persistWorldProgress();
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.inputManager?.dispose();
    this.occlusionFader.dispose();
    this.audioSynth.dispose();
    this.envManager?.dispose();
    this.tracker.disposeAll();
    this.envRenderTarget?.dispose();

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}
