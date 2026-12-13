import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { CAMERA_PRESETS, CameraController } from '../camera/CameraController';
import { InputManager } from '../controls/InputManager';
import { AtmosphereParticles } from '../environment/AtmosphereParticles';
import { TorchLightingSystem } from '../environment/TorchLightingSystem';
import { InteractionSystem } from '../interaction/InteractionSystem';
import { CollisionSystem } from '../physics/CollisionSystem';
import { PlayerController } from '../player/PlayerController';
import { PlayerModel } from '../player/PlayerModel';
import {
  detectSoftwareWebGL,
  GRAPHICS_PRESETS,
  GraphicsQuality,
} from '../rendering/GraphicsConfig';
import { DungeonBuilder } from '../world/DungeonBuilder';
import { getRoomAtPosition } from '../world/DungeonMapData';
import { AudioSynth } from './AudioSynth';
import { EngineCallbacks, GameSettings } from './GameStateTypes';
import { PerformanceMonitor } from './PerformanceMonitor';
import { ResourceTracker } from './ResourceTracker';

/**
 * Self-contained Three.js 3D Dungeon Game Engine.
 * Runs completely independent of React UI rendering and communicates via throttled snapshots.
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
  private torchSystem!: TorchLightingSystem;
  private particles!: AtmosphereParticles;
  private playerController!: PlayerController;
  private interactionSystem!: InteractionSystem;
  private inputManager!: InputManager;
  private audioSynth = new AudioSynth();
  private perfMonitor = new PerformanceMonitor();

  private isSoftwareGl = false;
  private disposed = false;
  private paused = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private hudEmitAccum = 0;
  private lastRoomId = '';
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

  /**
   * Initializes WebGL renderer, procedural PBR textures, 3D dungeon architecture,
   * player adventurer, lighting rig, and starts the paced game loop.
   */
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
      renderer.toneMappingExposure = 1.16;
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

      // Scene & atmospheric indigo-obsidian fog
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0b0d17);
      this.scene.fog = new THREE.FogExp2(0x0b0d17, preset.fogDensity);

      // Studio PBR environment reflections via RoomEnvironment (zero external assets)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.42;
      roomEnv.dispose();
      pmremGenerator.dispose();

      this.callbacks.onLoadingProgress(34, 'Forging ancient stone & wood textures...');
      await this.yieldFrame();
      if (this.disposed) return;

      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      this.materials = new MaterialLibrary(this.tracker, preset.textureSize, maxAniso);

      this.callbacks.onLoadingProgress(58, 'Carving stone arches, pillars & rooms...');
      await this.yieldFrame();
      if (this.disposed) return;

      const builder = new DungeonBuilder(this.materials, this.tracker);
      const built = builder.build();
      this.scene.add(built.root);

      const collision = new CollisionSystem();
      const playerModel = new PlayerModel(this.materials, this.tracker);
      this.scene.add(playerModel.root);
      this.playerController = new PlayerController(playerModel, collision);

      this.interactionSystem = new InteractionSystem(
        built.interactables,
        built.props,
        built.runeCircles
      );

      this.callbacks.onLoadingProgress(80, 'Igniting dungeon sconces & atmosphere...');
      await this.yieldFrame();
      if (this.disposed) return;

      this.torchSystem = new TorchLightingSystem(
        this.scene,
        this.materials,
        this.tracker,
        this.isSoftwareGl
      );
      this.torchSystem.configureQuality(
        preset.maxActiveTorchLights,
        preset.shadowsEnabled,
        preset.shadowMapSize,
        this.isSoftwareGl
      );

      this.particles = new AtmosphereParticles(this.materials, this.tracker);
      this.particles.setParticleCount(preset.particleCount);
      this.scene.add(this.particles.points);

      this.cameraController = new CameraController(width / Math.max(1, height), {
        distance: this.settings.cameraDistance,
        angleDeg: this.settings.cameraAngleDeg,
      });
      this.cameraController.resize(width, height);
      this.cameraController.update(0.016, this.playerController.position.x, this.playerController.position.z, 0, 0);

      this.inputManager = new InputManager({
        onAction: () => this.triggerAction(),
        onInteract: () => this.triggerInteract(),
        onCycleCamera: () => this.cycleCameraPreset(),
        onToggleSettings: () => this.callbacks.onToggleSettings(),
      });

      this.audioSynth.setConfig(this.settings.soundEnabled, this.settings.soundVolume);

      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleResize);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(this.container);
      }

      this.callbacks.onLoadingProgress(96, 'Warming dungeon shaders...');
      if (!this.isSoftwareGl) {
        renderer.compile(this.scene, this.cameraController.camera);
      }
      await this.yieldFrame();
      if (this.disposed) return;

      this.callbacks.onLoadingProgress(100, 'Entering the dungeon...');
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

  private yieldFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  private computeEffectivePixelRatio(maxRatio: number): number {
    if (this.isSoftwareGl) return 1;
    return Math.min(window.devicePixelRatio || 1, maxRatio);
  }

  setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    this.inputManager?.setInputBlocked(blocked);
  }

  setJoystickVector(x: number, y: number, magnitude: number): void {
    if (this.inputBlocked) return;
    this.audioSynth.unlock();
    this.inputManager?.setJoystickVector(x, y, magnitude);
  }

  triggerAction(): void {
    if (this.disposed || this.paused || this.inputBlocked) return;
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
    if (this.disposed || this.paused || this.inputBlocked) return;
    this.audioSynth.unlock();
    const result = this.interactionSystem.interact();
    if (!result) return;

    this.playerController.triggerInteractAnimation(result.targetX, result.targetZ);
    this.audioSynth.playInteractChime(result.type === 'brazier' ? 'flame' : 'relic');
    this.pushNotification(
      result.newlyDiscoveredRelic ? `Relic Discovered · ${result.title}` : result.title,
      result.message
    );
    this.emitHudSnapshot();
  }

  cycleCameraPreset(): void {
    this.cameraPresetIndex = (this.cameraPresetIndex + 1) % CAMERA_PRESETS.length;
    const preset = CAMERA_PRESETS[this.cameraPresetIndex];
    this.settings.cameraDistance = preset.distance;
    this.settings.cameraAngleDeg = preset.angleDeg;
    this.cameraController?.setConfig({
      distance: preset.distance,
      angleDeg: preset.angleDeg,
    });
    this.emitHudSnapshot();
  }

  updateSettings(next: GameSettings): void {
    const prevQuality = this.settings.graphicsQuality;
    this.settings = { ...next };

    this.cameraController?.setConfig({
      distance: next.cameraDistance,
      angleDeg: next.cameraAngleDeg,
    });
    this.audioSynth.setConfig(next.soundEnabled, next.soundVolume);

    if (prevQuality !== next.graphicsQuality) {
      this.applyGraphicsPreset(next.graphicsQuality);
    }
    this.emitHudSnapshot();
  }

  private applyGraphicsPreset(quality: GraphicsQuality): void {
    const preset = GRAPHICS_PRESETS[quality];
    if (!this.renderer || !this.materials || !this.torchSystem) return;

    this.renderer.setPixelRatio(this.computeEffectivePixelRatio(preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadowsEnabled;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = preset.fogDensity;
    }

    this.materials.rebuildForResolution(preset.textureSize);
    this.torchSystem.configureQuality(
      preset.maxActiveTorchLights,
      preset.shadowsEnabled,
      preset.shadowMapSize,
      this.isSoftwareGl
    );
    this.particles.setParticleCount(preset.particleCount);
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

  private emitHudSnapshot(): void {
    if (!this.playerController || !this.interactionSystem) return;
    const snap = this.playerController.getSnapshot();
    const room = getRoomAtPosition(snap.x, snap.z);

    if (this.lastRoomId && this.lastRoomId !== room.id) {
      this.pushNotification(room.name, room.subtitle);
    }
    this.lastRoomId = room.id;

    this.callbacks.onHudUpdate({
      playerX: snap.x,
      playerZ: snap.z,
      playerYaw: snap.yaw,
      playerState: snap.state,
      health: snap.health,
      maxHealth: snap.maxHealth,
      stamina: snap.stamina,
      maxStamina: snap.maxStamina,
      actionCooldownNorm: snap.actionCooldownNorm,
      roomId: room.id,
      roomName: room.name,
      roomSubtitle: room.subtitle,
      relicsFound: this.interactionSystem.getDiscoveredRelicCount(),
      totalRelics: this.interactionSystem.totalRelics,
      discoveredRelics: this.interactionSystem.getDiscoveredRelicTitles(),
      activePrompt: this.interactionSystem.getActivePrompt(),
      cameraPresetLabel: CAMERA_PRESETS[this.cameraPresetIndex].label,
      activeQuality: this.settings.graphicsQuality,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.08);

    if (!this.paused && !this.contextLost) {
      this.elapsed += dt;

      const moveInput = this.inputManager.getMoveInput();
      this.playerController.update(dt, this.elapsed, moveInput, () => {
        this.audioSynth.playFootstep();
      });

      const px = this.playerController.position.x;
      const pz = this.playerController.position.z;

      this.cameraController.update(
        dt,
        px,
        pz,
        this.playerController.velocity.x,
        this.playerController.velocity.z
      );

      this.torchSystem.update(this.elapsed, px, pz);
      this.particles.update(dt, this.elapsed);
      this.interactionSystem.update(dt, this.elapsed, px, pz);

      this.renderer.render(this.scene, this.cameraController.camera);

      // Throttled HUD updates (~15Hz) keep React completely light on mobile CPUs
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

  /**
   * Software-WebGL GPU fence pacing (prevents main-thread starvation on SwiftShader/llvmpipe).
   */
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

  private handleVisibilityChange = (): void => {
    this.paused = document.hidden;
    if (!this.paused) {
      this.clock.getDelta();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.pushNotification('Graphics Context Paused', 'Restoring WebGL dungeon view...');
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.clock.getDelta();
    this.pushNotification('Graphics Restored', 'Dungeon rendering resumed.');
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.inputManager?.dispose();
    this.audioSynth.dispose();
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
