import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import { RegionCollisionSet } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { AnimatedPropRef, InteractableSceneObject } from '../DungeonBuilder';
import { LandmarkManager } from '../environment/LandmarkManager';
import {
  FOREST_CAMERA_BOUNDS,
  FOREST_DUNGEON_RETURN,
  FOREST_VILLAGE_GATE,
  FOREST_WORLD_BOUNDS,
  getForestLocationInfo,
  getForestTerrainHeight,
  TerrainManager,
} from '../environment/TerrainManager';
import { VegetationManager } from '../environment/VegetationManager';
import {
  OutdoorRegionAtmosphereHooks,
  OutdoorWeatherVisualModifiers,
} from '../weather/WeatherManager';
import { RegionLocationInfo, WorldRegion } from './DungeonRegion';

const POLLEN_COUNT_BY_QUALITY: Record<GraphicsQuality, number> = {
  high: 110,
  balanced: 55,
  performance: 20,
};

/**
 * First outdoor open region: Whispering Forest.
 * Connects south to the Ancient Dungeon exit gate and north to Oakridge Village.
 * Exposes outdoor lighting & surface material hooks for Day/Night and Weather simulations.
 */
export class ForestRegion implements WorldRegion, OutdoorRegionAtmosphereHooks {
  readonly id: WorldRegionId = 'forest';
  readonly name = 'Whispering Forest';
  readonly isOutdoor = true;
  readonly root = new THREE.Group();
  readonly cameraBounds = FOREST_CAMERA_BOUNDS;
  readonly interactables: InteractableSceneObject[];
  readonly props: AnimatedPropRef[] = [];
  readonly runeCircles: THREE.Mesh[] = [];

  readonly terrain: TerrainManager;
  readonly vegetation: VegetationManager;
  readonly landmarks: LandmarkManager;

  // Exposed outdoor lighting hooks for Day/Night & Weather
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fillLight: THREE.DirectionalLight;

  private readonly pollenPoints: THREE.Points;
  private readonly pollenPositions: Float32Array;
  private readonly pollenPhases: Float32Array;
  private readonly staticBoxes;
  private readonly staticCircles;
  private activePollenCount = 55;
  private frozenFactor = 0;

  // Base material colors for smooth weather tinting without allocation
  private readonly baseTerrainColor = new THREE.Color(0xffffff);
  private readonly baseWaterColor = new THREE.Color(0x3b8ea8);
  private readonly baseWaterEmissive = new THREE.Color(0x113646);
  private readonly baseFoliageLower = new THREE.Color(0xffffff);
  private readonly baseFoliageUpper = new THREE.Color(0xffffff);
  private readonly baseBushColor = new THREE.Color(0xffffff);
  private readonly baseGrassColor = new THREE.Color(0x528841);
  private readonly baseRockColor = new THREE.Color(0x6b7075);
  private readonly baseMossRockColor = new THREE.Color(0x556c52);
  private readonly snowTint = new THREE.Color(0xe5eef8);
  private readonly frostTint = new THREE.Color(0xcde2f7);
  private readonly iceColor = new THREE.Color(0xbce3f8);
  private readonly iceEmissive = new THREE.Color(0x39627e);

  constructor(
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    initialQuality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'Region_WhisperingForest';

    // 1. Outdoor sunlit lighting rig (continuously driven by DayNightManager + WeatherManager)
    this.hemiLight = new THREE.HemisphereLight(0x9bd1ff, 0x3b5933, 1.05);
    this.hemiLight.position.set(0, 40, 0);
    this.root.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0xa5d4ff, 0.42);
    this.fillLight.position.set(-22, 18, -18);
    this.root.add(this.fillLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 2.0);
    this.sunLight.position.set(24, 34, 18);
    this.sunLight.castShadow = !isSoftwareGl && GRAPHICS_PRESETS[initialQuality].shadowsEnabled;
    const shadowSize = GRAPHICS_PRESETS[initialQuality].shadowMapSize;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 92;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);

    // 2. Terrain, stream, distant mountains
    this.terrain = new TerrainManager(tracker);
    this.root.add(this.terrain.root);

    // 3. Handcrafted landmarks, bridge, ruins, dungeon entrance facade, north village gate
    this.landmarks = new LandmarkManager(materials, tracker);
    const builtLandmarks = this.landmarks.build();
    this.root.add(builtLandmarks.root);
    this.interactables = builtLandmarks.interactables;
    this.staticBoxes = builtLandmarks.boxes;
    this.staticCircles = builtLandmarks.circles;

    // 4. Instanced trees, bushes, grass tufts
    this.vegetation = new VegetationManager(tracker, initialQuality, isSoftwareGl);
    this.root.add(this.vegetation.root);

    // 5. Lightweight floating forest pollen / sunlit motes
    const maxPollen = POLLEN_COUNT_BY_QUALITY.high;
    this.pollenPositions = new Float32Array(maxPollen * 3);
    this.pollenPhases = new Float32Array(maxPollen);
    for (let i = 0; i < maxPollen; i++) {
      this.pollenPositions[i * 3] = (Math.random() * 2 - 1) * 32;
      this.pollenPositions[i * 3 + 1] = 0.8 + Math.random() * 6.5;
      this.pollenPositions[i * 3 + 2] = (Math.random() * 2 - 1) * 32;
      this.pollenPhases[i] = Math.random() * Math.PI * 2;
    }

    const pollenGeo = tracker.trackGeometry(new THREE.BufferGeometry());
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(this.pollenPositions, 3));
    const pollenMat = tracker.trackMaterial(
      new THREE.PointsMaterial({
        color: 0xf7f5c6,
        size: 0.18,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    this.pollenPoints = new THREE.Points(pollenGeo, pollenMat);
    this.pollenPoints.frustumCulled = false;
    this.root.add(this.pollenPoints);

    this.applyQuality(initialQuality, isSoftwareGl);
    this.root.visible = false;
  }

  getCollisionSet(): RegionCollisionSet {
    return {
      boxes: this.staticBoxes,
      circles: [...this.staticCircles, ...this.vegetation.getActiveColliders()],
      bounds: FOREST_WORLD_BOUNDS,
    };
  }

  getGroundHeight(x: number, z: number): number {
    return getForestTerrainHeight(x, z);
  }

  getLocationInfo(x: number, z: number): RegionLocationInfo {
    return getForestLocationInfo(x, z);
  }

  isPlayerEnteringDungeon(playerX: number, playerZ: number): boolean {
    return (
      Math.abs(playerX - FOREST_DUNGEON_RETURN.x) <= FOREST_DUNGEON_RETURN.width * 0.48 &&
      playerZ >= FOREST_DUNGEON_RETURN.triggerZ
    );
  }

  isPlayerEnteringVillage(playerX: number, playerZ: number): boolean {
    return (
      Math.abs(playerX - FOREST_VILLAGE_GATE.x) <= FOREST_VILLAGE_GATE.width * 0.5 &&
      playerZ <= FOREST_VILLAGE_GATE.triggerZ
    );
  }

  applyOutdoorSurfaceWeather(mods: OutdoorWeatherVisualModifiers): void {
    this.frozenFactor = mods.frozenFactor;
    const coldBlend = Math.min(1, mods.snowCoverage * 0.85 + mods.frozenFactor * 0.55);

    // Terrain wetness sheen + snow/frost blanket
    this.terrain.terrainMaterial.roughness = THREE.MathUtils.lerp(
      0.94,
      0.42,
      mods.wetness * (1 - coldBlend * 0.7)
    );
    this.terrain.terrainMaterial.color
      .copy(this.baseTerrainColor)
      .lerp(this.snowTint, coldBlend * 0.55);

    // Foliage, bushes, grass and rocks subtly frost/snow over
    this.vegetation.foliageLowerMaterial.color
      .copy(this.baseFoliageLower)
      .lerp(this.snowTint, coldBlend * 0.58);
    this.vegetation.foliageUpperMaterial.color
      .copy(this.baseFoliageUpper)
      .lerp(this.snowTint, coldBlend * 0.7);
    this.vegetation.palmFrondMaterial.color
      .copy(this.baseFoliageUpper)
      .lerp(this.frostTint, coldBlend * 0.52);
    this.vegetation.bushMaterial.color
      .copy(this.baseBushColor)
      .lerp(this.frostTint, coldBlend * 0.55);
    this.vegetation.grassMaterial.color
      .copy(this.baseGrassColor)
      .lerp(this.snowTint, coldBlend * 0.65);

    this.landmarks.rockMaterial.roughness = THREE.MathUtils.lerp(0.92, 0.36, mods.wetness);
    this.landmarks.rockMaterial.color
      .copy(this.baseRockColor)
      .lerp(this.frostTint, coldBlend * 0.52);
    this.landmarks.mossyRockMaterial.roughness = THREE.MathUtils.lerp(0.9, 0.38, mods.wetness);
    this.landmarks.mossyRockMaterial.color
      .copy(this.baseMossRockColor)
      .lerp(this.frostTint, coldBlend * 0.55);

    // Stream transforms visually into crystalline pale ice during Frozen weather
    this.terrain.waterMaterial.color
      .copy(this.baseWaterColor)
      .lerp(this.iceColor, mods.frozenFactor * 0.88);
    this.terrain.waterMaterial.emissive
      .copy(this.baseWaterEmissive)
      .lerp(this.iceEmissive, mods.frozenFactor * 0.75);
    this.terrain.waterMaterial.roughness = THREE.MathUtils.lerp(0.18, 0.1, mods.frozenFactor);
    this.terrain.waterMaterial.opacity = THREE.MathUtils.lerp(0.86, 0.96, mods.frozenFactor);

    // Hide sunlit pollen during storms, snow, or night
    const hidePollen = mods.wetness > 0.35 || mods.snowCoverage > 0.25 || mods.nightFactor > 0.55;
    this.pollenPoints.visible = !hidePollen;
  }

  setActive(active: boolean, _scene: THREE.Scene, _quality: GraphicsQuality): void {
    this.root.visible = active;
  }

  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.vegetation.applyQuality(quality, isSoftwareGl);

    const allowShadows = preset.shadowsEnabled && !isSoftwareGl;
    this.sunLight.castShadow = allowShadows;
    if (allowShadows && this.sunLight.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    this.activePollenCount = POLLEN_COUNT_BY_QUALITY[quality];
    this.pollenPoints.geometry.setDrawRange(0, this.activePollenCount);
  }

  update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
    if (!this.root.visible) return;

    if (this.frozenFactor < 0.65) {
      this.terrain.update(elapsed);
    }

    if (!this.pollenPoints.visible) return;

    const groundY = getForestTerrainHeight(playerX, playerZ);
    const attr = this.pollenPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.activePollenCount; i++) {
      const idx = i * 3;
      const phase = this.pollenPhases[i];
      let px = this.pollenPositions[idx] + Math.sin(elapsed * 0.55 + phase) * dt * 0.45;
      let py = this.pollenPositions[idx + 1] + Math.cos(elapsed * 0.8 + phase) * dt * 0.18;
      let pz = this.pollenPositions[idx + 2] + Math.cos(elapsed * 0.48 + phase) * dt * 0.35;

      if (px - playerX > 22) px -= 44;
      if (px - playerX < -22) px += 44;
      if (pz - playerZ > 22) pz -= 44;
      if (pz - playerZ < -22) pz += 44;
      if (py < groundY + 0.6) py = groundY + 6.2;
      if (py > groundY + 7.2) py = groundY + 0.9;

      this.pollenPositions[idx] = px;
      this.pollenPositions[idx + 1] = py;
      this.pollenPositions[idx + 2] = pz;
    }
    attr.needsUpdate = true;
  }
}
