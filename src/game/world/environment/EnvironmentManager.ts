import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import { CollisionSystem } from '../../physics/CollisionSystem';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import { SavedEconomyState } from '../../economy/EconomyTypes';
import {
  SavedCivilizationState,
  VillageTask,
} from '../../future-civilization/VillageCivilizationTypes';
import { DungeonRegion, WorldRegion } from '../regions/DungeonRegion';
import { ForestRegion } from '../regions/ForestRegion';
import {
  DEFAULT_VILLAGE_DYNAMIC_STATE,
  VillageDynamicState,
} from '../regions/VillageMapData';
import { VillageRegion } from '../regions/VillageRegion';
import { OutdoorRegionAtmosphereHooks } from '../weather/WeatherManager';
import { WeatherType } from '../weather/WeatherTypes';

/**
 * Coordinates connected world regions (Ancient Dungeon <-> Whispering Forest <-> Oakridge Village),
 * lazy asynchronous loading of outdoor regions, collision swaps, and region atmosphere hooks.
 */
export class EnvironmentManager {
  readonly dungeonRegion: DungeonRegion;
  private forestRegion: ForestRegion | null = null;
  private villageRegion: VillageRegion | null = null;
  private activeRegionId: WorldRegionId = 'dungeon';
  private forestTracker: ResourceTracker | null = null;
  private villageTracker: ResourceTracker | null = null;
  private savedVillageState: VillageDynamicState = { ...DEFAULT_VILLAGE_DYNAMIC_STATE };
  private savedCivilizationState: SavedCivilizationState | undefined;
  private savedEconomyState: SavedEconomyState | undefined;
  private onVillageTaskCompleted: ((task: VillageTask) => void) | null = null;

  constructor(
    private scene: THREE.Scene,
    private materials: MaterialLibrary,
    dungeonTracker: ResourceTracker,
    private collision: CollisionSystem,
    private quality: GraphicsQuality,
    private isSoftwareGl: boolean
  ) {
    this.dungeonRegion = new DungeonRegion(materials, dungeonTracker, quality, isSoftwareGl);
    this.scene.add(this.dungeonRegion.root);
    this.dungeonRegion.setActive(true, this.scene, quality);

    // Block exit doorway until unbarred by player
    this.collision.setDynamicBox(
      'dungeon_exit_door',
      'dungeon',
      this.dungeonRegion.exitGate.closedCollider
    );
  }

  getActiveRegion(): WorldRegion {
    if (this.activeRegionId === 'forest' && this.forestRegion) {
      return this.forestRegion;
    }
    if (this.activeRegionId === 'village' && this.villageRegion) {
      return this.villageRegion;
    }
    return this.dungeonRegion;
  }

  getActiveRegionId(): WorldRegionId {
    return this.activeRegionId;
  }

  getForestRegion(): ForestRegion | null {
    return this.forestRegion;
  }

  getVillageRegion(): VillageRegion | null {
    return this.villageRegion;
  }

  getVillageDynamicState(): VillageDynamicState {
    return this.villageRegion
      ? this.villageRegion.getDynamicState()
      : { ...this.savedVillageState };
  }

  setVillageDynamicState(state: VillageDynamicState): void {
    this.savedVillageState = { ...state };
    if (this.villageRegion) {
      this.villageRegion.applyDynamicState(state);
      this.refreshVillageColliders();
    }
  }

  getVillageCivilizationState(): SavedCivilizationState | undefined {
    return this.villageRegion
      ? this.villageRegion.exportCivilizationState()
      : this.savedCivilizationState;
  }

  setVillageCivilizationState(saved: SavedCivilizationState | undefined): void {
    this.savedCivilizationState = saved;
    if (this.villageRegion && saved) {
      this.villageRegion.restoreCivilizationState(saved);
    }
  }

  getVillageEconomyState(): SavedEconomyState | undefined {
    return this.villageRegion
      ? this.villageRegion.exportEconomyState()
      : this.savedEconomyState;
  }

  setVillageEconomyState(saved: SavedEconomyState | undefined): void {
    this.savedEconomyState = saved;
    if (this.villageRegion && saved) {
      this.villageRegion.restoreEconomyState(saved);
    }
  }

  setOnVillageTaskCompleted(cb: ((task: VillageTask) => void) | null): void {
    this.onVillageTaskCompleted = cb;
    this.villageRegion?.setOnTaskCompleted(cb);
  }

  syncVillageEnvironment(
    clockHours: number,
    formattedTime: string,
    dayCount: number,
    weather: WeatherType
  ): void {
    this.villageRegion?.setWorldEnvironmentState(clockHours, formattedTime, dayCount, weather);
  }

  refreshVillageColliders(): void {
    if (this.villageRegion) {
      this.savedVillageState = this.villageRegion.getDynamicState();
      this.collision.registerRegionColliders('village', this.villageRegion.getCollisionSet());
    }
  }

  getOutdoorAtmosphereTarget(): OutdoorRegionAtmosphereHooks | null {
    if (this.activeRegionId === 'forest') return this.forestRegion;
    if (this.activeRegionId === 'village') return this.villageRegion;
    return null;
  }

  /**
   * Lazily builds the Whispering Forest region on demand without blocking initial dungeon load.
   */
  async ensureForestLoaded(): Promise<ForestRegion> {
    if (this.forestRegion) return this.forestRegion;

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    this.forestTracker = new ResourceTracker();
    const forest = new ForestRegion(
      this.materials,
      this.forestTracker,
      this.quality,
      this.isSoftwareGl
    );
    this.forestRegion = forest;
    this.scene.add(forest.root);
    this.collision.registerRegionColliders('forest', forest.getCollisionSet());
    return forest;
  }

  /**
   * Lazily builds Oakridge Village (architecture, Mayor, Commander, dummy villagers) on demand.
   */
  async ensureVillageLoaded(): Promise<VillageRegion> {
    if (this.villageRegion) return this.villageRegion;

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    this.villageTracker = new ResourceTracker();
    const village = new VillageRegion(
      this.materials,
      this.villageTracker,
      this.quality,
      this.isSoftwareGl
    );
    village.applyDynamicState(this.savedVillageState);
    if (this.savedCivilizationState) {
      village.restoreCivilizationState(this.savedCivilizationState);
    }
    if (this.savedEconomyState) {
      village.restoreEconomyState(this.savedEconomyState);
    }
    village.setOnTaskCompleted(this.onVillageTaskCompleted);
    this.villageRegion = village;
    this.scene.add(village.root);
    this.collision.registerRegionColliders('village', village.getCollisionSet());
    return village;
  }

  setDungeonExitOpen(open: boolean, instant = false): void {
    this.dungeonRegion.exitGate.setOpen(open, instant);
    this.collision.setDynamicBox(
      'dungeon_exit_door',
      'dungeon',
      open ? null : this.dungeonRegion.exitGate.closedCollider
    );
  }

  isDungeonExitOpen(): boolean {
    return this.dungeonRegion.exitGate.open;
  }

  async activateRegion(regionId: WorldRegionId): Promise<WorldRegion> {
    if (regionId === 'forest') {
      await this.ensureForestLoaded();
    } else if (regionId === 'village') {
      await this.ensureVillageLoaded();
    }

    this.activeRegionId = regionId;
    this.collision.setActiveRegion(regionId);

    this.dungeonRegion.setActive(regionId === 'dungeon', this.scene, this.quality);
    if (this.forestRegion) {
      this.forestRegion.setActive(regionId === 'forest', this.scene, this.quality);
    }
    if (this.villageRegion) {
      this.villageRegion.setActive(regionId === 'village', this.scene, this.quality);
    }

    return this.getActiveRegion();
  }

  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    this.quality = quality;
    this.isSoftwareGl = isSoftwareGl;
    this.dungeonRegion.applyQuality(quality, isSoftwareGl);

    if (this.forestRegion) {
      this.forestRegion.applyQuality(quality, isSoftwareGl);
      this.collision.registerRegionColliders('forest', this.forestRegion.getCollisionSet());
    }
    if (this.villageRegion) {
      this.villageRegion.applyQuality(quality, isSoftwareGl);
      this.collision.registerRegionColliders('village', this.villageRegion.getCollisionSet());
    }

    this.getActiveRegion().setActive(true, this.scene, quality);
  }

  update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
    this.getActiveRegion().update(dt, elapsed, playerX, playerZ);
  }

  dispose(): void {
    this.forestTracker?.disposeAll();
    this.forestTracker = null;
    this.forestRegion = null;
    this.villageTracker?.disposeAll();
    this.villageTracker = null;
    this.villageRegion = null;
  }
}
