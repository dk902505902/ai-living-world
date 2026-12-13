import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import { AtmosphereParticles } from '../../environment/AtmosphereParticles';
import { TorchLightingSystem } from '../../environment/TorchLightingSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import {
  AnimatedPropRef,
  DungeonBuilder,
  InteractableSceneObject,
} from '../DungeonBuilder';
import {
  DUNGEON_EXIT_PORTAL,
  getRoomAtPosition,
  WORLD_CAMERA_BOUNDS,
} from '../DungeonMapData';
import { DungeonExit } from '../transitions/DungeonExit';

export interface RegionLocationInfo {
  id: string;
  name: string;
  subtitle: string;
  nearbyLandmarks: string[];
}

export interface WorldRegion {
  readonly id: WorldRegionId;
  readonly name: string;
  readonly isOutdoor: boolean;
  readonly root: THREE.Group;
  readonly cameraBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly interactables: InteractableSceneObject[];
  readonly props: AnimatedPropRef[];
  readonly runeCircles: THREE.Mesh[];
  getGroundHeight(x: number, z: number): number;
  getLocationInfo(x: number, z: number): RegionLocationInfo;
  setActive(active: boolean, scene: THREE.Scene, quality: GraphicsQuality): void;
  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void;
  update(dt: number, elapsed: number, playerX: number, playerZ: number): void;
}

/**
 * Wraps the existing Phase 1 3D fantasy dungeon, its torchlight rig, dust motes,
 * and the new Phase 3 Ancient Exit Gate as a self-contained WorldRegion.
 */
export class DungeonRegion implements WorldRegion {
  readonly id: WorldRegionId = 'dungeon';
  readonly name = 'Ancient Dungeon';
  readonly isOutdoor = false;
  readonly root = new THREE.Group();
  readonly cameraBounds = WORLD_CAMERA_BOUNDS;
  readonly interactables: InteractableSceneObject[];
  readonly props: AnimatedPropRef[];
  readonly runeCircles: THREE.Mesh[];

  readonly torchSystem: TorchLightingSystem;
  readonly particles: AtmosphereParticles;
  readonly exitGate: DungeonExit;

  constructor(
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    initialQuality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'Region_Dungeon';

    const builder = new DungeonBuilder(materials, tracker);
    const built = builder.build();
    this.root.add(built.root);
    this.interactables = built.interactables;
    this.props = built.props;
    this.runeCircles = built.runeCircles;

    this.exitGate = new DungeonExit(materials, tracker);
    this.root.add(this.exitGate.root);

    // Mount dungeon lights inside a dedicated region light group so toggling region visibility cleanly isolates lighting
    const lightGroup = new THREE.Group();
    lightGroup.name = 'DungeonLights';
    this.root.add(lightGroup);

    this.torchSystem = new TorchLightingSystem(
      lightGroup as unknown as THREE.Scene,
      materials,
      tracker,
      isSoftwareGl
    );

    this.particles = new AtmosphereParticles(materials, tracker);
    this.root.add(this.particles.points);

    this.applyQuality(initialQuality, isSoftwareGl);
  }

  getGroundHeight(_x: number, _z: number): number {
    return 0;
  }

  getLocationInfo(x: number, z: number): RegionLocationInfo {
    const room = getRoomAtPosition(x, z);
    const landmarks: string[] = [];
    if (room.id === 'north_sanctum') {
      landmarks.push('Astral Beacon Altar', 'Ancient Exit Gate');
    } else if (room.id === 'east_reliquary') {
      landmarks.push('Runic Lore Monolith', 'Reliquary Coffer');
    } else if (room.id === 'west_cellar') {
      landmarks.push("Alchemist's Strongbox", 'Cellar Hearth Brazier');
    } else if (room.id === 'vestibule') {
      landmarks.push('Expedition Ledger', 'Grand Torch Corridor');
    } else {
      landmarks.push("Alchemist's Cellar (West)", 'Runic Reliquary (East)', 'Sanctum of Awakening (North)');
    }
    return {
      id: room.id,
      name: room.name,
      subtitle: room.subtitle,
      nearbyLandmarks: landmarks,
    };
  }

  setActive(active: boolean, scene: THREE.Scene, quality: GraphicsQuality): void {
    this.root.visible = active;
    if (active) {
      const preset = GRAPHICS_PRESETS[quality];
      scene.background = new THREE.Color(0x0b0d17);
      scene.fog = new THREE.FogExp2(0x0b0d17, preset.fogDensity);
      scene.environmentIntensity = 0.42;
    }
  }

  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.torchSystem.configureQuality(
      preset.maxActiveTorchLights,
      preset.shadowsEnabled,
      preset.shadowMapSize,
      isSoftwareGl
    );
    this.particles.setParticleCount(preset.particleCount);
  }

  isPlayerExitingToForest(playerX: number, playerZ: number): boolean {
    return this.exitGate.isPlayerPassingThrough(playerX, playerZ);
  }

  getExitPortalReturnPos(): { x: number; z: number; yaw: number } {
    return {
      x: DUNGEON_EXIT_PORTAL.returnSpawnX,
      z: DUNGEON_EXIT_PORTAL.returnSpawnZ,
      yaw: 0, // Facing South (+Z) back into the Sanctum
    };
  }

  update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
    if (!this.root.visible) return;
    this.torchSystem.update(elapsed, playerX, playerZ);
    this.particles.update(dt, elapsed);
    this.exitGate.update(dt, elapsed);
  }
}
