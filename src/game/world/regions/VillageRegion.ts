import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import { DummyVillagerSystem, VillagePopulationSummary } from '../../npc/DummyVillagerSystem';
import { CommanderCharacter } from '../../npc/CommanderCharacter';
import { MayorCharacter } from '../../npc/MayorCharacter';
import { RegionCollisionSet } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { AnimatedPropRef, InteractableSceneObject } from '../DungeonBuilder';
import { BuiltVillageResult, VillageBuilder } from '../environment/VillageBuilder';
import {
  OutdoorRegionAtmosphereHooks,
  OutdoorWeatherVisualModifiers,
} from '../weather/WeatherManager';
import { RegionLocationInfo, WorldRegion } from './DungeonRegion';
import {
  getVillageLocationInfo,
  VILLAGE_CAMERA_BOUNDS,
  VILLAGE_SOUTH_GATE,
  VILLAGE_WORLD_BOUNDS,
} from './VillageMapData';

/**
 * Connected outdoor settlement region: Oakridge Village.
 * Houses Mayor Aldric (Town Hall), Commander Lyra (Commander HQ), and autonomous villagers.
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

  private readonly built: BuiltVillageResult;
  private nightFactor = 0;

  constructor(
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    initialQuality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'Region_OakridgeVillage';

    // 1. Outdoor daylight/moonlight rig (driven by DayNightManager + WeatherManager)
    this.hemiLight = new THREE.HemisphereLight(0x9bd1ff, 0x455a3b, 1.05);
    this.hemiLight.position.set(0, 40, 0);
    this.root.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0xaad2ff, 0.42);
    this.fillLight.position.set(-20, 18, -16);
    this.root.add(this.fillLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 2.0);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = !isSoftwareGl && GRAPHICS_PRESETS[initialQuality].shadowsEnabled;
    const shadowSize = GRAPHICS_PRESETS[initialQuality].shadowMapSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 96;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    // 2. Medieval village architecture, cobblestone roads, marketplace, blacksmith, lanterns, trees
    const builder = new VillageBuilder(materials, tracker);
    this.built = builder.build(initialQuality, isSoftwareGl);
    this.root.add(this.built.root);

    // 3. Key Leadership NPCs + Dummy Villager Population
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

    this.applyQuality(initialQuality, isSoftwareGl);
    this.root.visible = false;
  }

  getCollisionSet(): RegionCollisionSet {
    return {
      boxes: this.built.boxes,
      circles: [...this.built.circles, this.mayor.collider, this.commander.collider],
      bounds: VILLAGE_WORLD_BOUNDS,
    };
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

  update(dt: number, _elapsed: number, playerX: number, playerZ: number): void {
    if (!this.root.visible) return;
    this.mayor.update(dt, playerX, playerZ);
    this.commander.update(dt, playerX, playerZ);
    this.villagers.update(dt, playerX, playerZ, this.nightFactor);
  }
}
