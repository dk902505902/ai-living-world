import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { attachScultaModel } from '../../assets/ScultaModelLoader';
import { ResourceTracker } from '../../core/ResourceTracker';
import { BoxCollider, CircleCollider } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { createRadialGlowTexture } from '../../rendering/ProceduralTextures';
import { InteractableSceneObject } from '../DungeonBuilder';
import {
  VILLAGE_BUILDINGS,
  VILLAGE_EXPANSION_PLOTS,
  VILLAGE_INTERACTABLES,
  VILLAGE_STORAGE_ANNEX_DEF,
  VILLAGE_WAREHOUSE_DEF,
  VILLAGE_WORKSHOP_DEF,
  VillageBuildingDef,
} from '../regions/VillageMapData';
import { OutdoorWeatherVisualModifiers } from '../weather/WeatherManager';
import { CountrysideBuilder } from './CountrysideBuilder';
import { createOutdoorTextures, OutdoorTextureBundle } from './OutdoorMaterials';

export interface BuiltVillageResult {
  root: THREE.Group;
  interactables: InteractableSceneObject[];
  boxes: BoxCollider[];
  circles: CircleCollider[];
  getActiveBoxes: () => BoxCollider[];
  setBuiltHouseCount: (count: number) => void;
  setConstructionPlotIndex: (plotIdx: number | null) => void;
  setMarketplaceUpgraded: (upgraded: boolean) => void;
  setWorkshopBuilt: (built: boolean) => void;
  setStorageAnnexBuilt: (built: boolean) => void;
  setEconomicConstructionSite: (site: 'workshop' | 'storage_annex' | null) => void;
  setHarvestBoostActive: (active: boolean) => void;
  setTradeEventActive: (active: boolean) => void;
  setStormWatchActive: (active: boolean) => void;
  applyWeatherAndNight: (mods: OutdoorWeatherVisualModifiers) => void;
  applyQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  update: (elapsed: number) => void;
}

/**
 * Constructs Oakridge Village as a dense, hand-crafted cozy stylized dusk diorama town:
 * - Sculpted bumped mossy cobblestone town core framed by chunky ashlar stone retaining walls,
 *   carved stone staircases, thick cascading green ivy carpets, wrought-iron railings,
 *   and arched stone cellar alcoves stacked with tilted wooden crates & banded oak barrels
 * - Chunky mansard/gambrel terracotta-tiled taverns, cottages, Town Hall & Commander HQ with
 *   3D protruding corner stone quoins, rounded terracotta ridge beams, curved roof dormers,
 *   3D sculpted wavy striped fabric awnings, glowing diamond-mullion windows, iron bell sconces,
 *   glowing vertical shop signs, bulging banded oak barrels, wooden stools & chalkboard A-frames
 * - Glowing fruit & produce market stalls with wavy red-and-cream canopies & warm under-canopy glow
 * - Multi-puff fluffy stylized broadleaf shade trees, dark blue-teal layered conifer pines,
 *   potted patio trees, and ornate carved stone urns bursting with coral-pink & golden blossoms
 * - Wrought-iron hex-lantern streetlamps with warm amber point lights, golden cobblestone pools,
 *   and orbiting golden firefly sparkles
 * - Preserves all 5 dynamic World Owner expansion cottages, upgraded marketplace, Storm Watch
 *   braziers, Mayor Aldric, Commander Lyra, and villager navigation clearances.
 */
export class VillageBuilder {
  private readonly textures: OutdoorTextureBundle;

  private readonly meadowMaterial: THREE.MeshStandardMaterial;
  private readonly cobbleTownMaterial: THREE.MeshStandardMaterial;
  private readonly flagstoneMaterial: THREE.MeshStandardMaterial;
  private readonly stoneMasonryMaterial: THREE.MeshStandardMaterial;
  private readonly copingStoneMaterial: THREE.MeshStandardMaterial;
  private readonly woodPlankMaterial: THREE.MeshStandardMaterial;
  private readonly darkTimberMaterial: THREE.MeshStandardMaterial;
  private readonly awningRedStripeMat: THREE.MeshStandardMaterial;
  private readonly awningSlateStripeMat: THREE.MeshStandardMaterial;
  private readonly awningCreamStripeMat: THREE.MeshStandardMaterial;
  private readonly roofMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly baseRoofColors: THREE.Color[] = [];
  private readonly broadleafLowerMat: THREE.MeshStandardMaterial;
  private readonly broadleafMidMat: THREE.MeshStandardMaterial;
  private readonly broadleafTopMat: THREE.MeshStandardMaterial;
  private readonly coniferMat: THREE.MeshStandardMaterial;
  private readonly ivyDarkMat: THREE.MeshStandardMaterial;
  private readonly ivyLightMat: THREE.MeshStandardMaterial;
  private readonly waterMaterial: THREE.MeshStandardMaterial;
  private readonly lanternGlowMaterial: THREE.MeshStandardMaterial;
  private readonly windowGlowMaterial: THREE.MeshStandardMaterial;
  private readonly signGlowMaterial: THREE.MeshStandardMaterial;
  private readonly lampPoolMaterial: THREE.MeshBasicMaterial;
  private readonly stormFlameMaterial: THREE.MeshStandardMaterial;
  private readonly villagePointLights: THREE.PointLight[] = [];

  // --- Cozy street-life detail (all instanced: grass tufts, path slabs, pennants, produce) ---
  private readonly grassTuftMat: THREE.MeshStandardMaterial;
  private readonly grassTuftSunMat: THREE.MeshStandardMaterial;
  private readonly pathSlabMat: THREE.MeshStandardMaterial;
  private readonly pennantMat: THREE.MeshStandardMaterial;
  private readonly verdigrisMat: THREE.MeshStandardMaterial;
  private readonly produceMat: THREE.MeshStandardMaterial;

  private grassTufts: THREE.InstancedMesh | null = null;
  private grassTuftsSun: THREE.InstancedMesh | null = null;
  private pathSlabs: THREE.InstancedMesh | null = null;
  private pennants: THREE.InstancedMesh | null = null;
  private marketBarrels: THREE.InstancedMesh | null = null;
  private marketCrates: THREE.InstancedMesh | null = null;
  private marketProduce: THREE.InstancedMesh | null = null;
  private chimneySmoke: THREE.Points | null = null;
  private chimneySmokeBase: Float32Array = new Float32Array(0);
  private chimneySmokePhase: Float32Array = new Float32Array(0);
  private countryside: CountrysideBuilder | null = null;
  private villageWaterMesh: THREE.Mesh | null = null;

  private readonly maxGrassCount = 760;
  private readonly maxSlabCount = 130;
  private readonly maxPennantCount = 72;
  private grassLushBase = 0;
  private grassSunBase = 0;
  private slabBase = 0;
  private pennantBase = 0;

  private readonly baseMeadowColor = new THREE.Color(0x6fa45c);
  private readonly baseCobbleColor = new THREE.Color(0xbfb2a2);
  private readonly baseFlagstoneColor = new THREE.Color(0xdccbb6);
  private readonly snowTint = new THREE.Color(0xe6f0fb);
  private readonly frostTint = new THREE.Color(0xd4e6f8);

  private readonly staticBoxes: BoxCollider[] = [];
  private readonly expansionHouses: Array<{ group: THREE.Group; collider: BoxCollider }> = [];
  private readonly constructionScaffolds: THREE.Group[] = [];
  private workshopEntry: { group: THREE.Group; collider: BoxCollider } | null = null;
  private storageAnnexEntry: { group: THREE.Group; collider: BoxCollider } | null = null;
  private workshopScaffold: THREE.Group | null = null;
  private storageAnnexScaffold: THREE.Group | null = null;
  private workshopBuilt = false;
  private storageAnnexBuilt = false;
  private marketplaceUpgradeGroup: THREE.Group | null = null;
  private harvestBoostGroup: THREE.Group | null = null;
  private tradeEventGroup: THREE.Group | null = null;
  private stormWatchGroup: THREE.Group | null = null;
  private builtHouseCount = 0;
  private stormWatchActive = false;

  // Shared sculpted reusable geometries (minimizes memory & improves batching)
  private readonly barrelGeo: THREE.LatheGeometry;
  private readonly urnGeo: THREE.LatheGeometry;

  // Drifting warm golden firefly sparkles around street lamps (0 per-frame GC)
  private lampSparkles: THREE.Points | null = null;
  private lampSparkleBase: Float32Array = new Float32Array(0);
  private lampSparklePhase: Float32Array = new Float32Array(0);
  private lampSparkleMaterial: THREE.PointsMaterial | null = null;

  constructor(
    private materials: MaterialLibrary,
    private tracker: ResourceTracker
  ) {
    this.textures = createOutdoorTextures(tracker, 512);

    this.meadowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: this.baseMeadowColor.clone(),
        map: this.textures.meadowGrass ?? null,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    // Sculpted bumped & roughness-mapped cobblestone town floor
    this.cobbleTownMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: this.baseCobbleColor.clone(),
        map: this.textures.cobblestone ?? null,
        bumpMap: this.textures.cobblestoneBump ?? null,
        bumpScale: 0.22,
        roughnessMap: this.textures.cobblestoneRoughness ?? null,
        roughness: 0.88,
        metalness: 0.08,
      })
    );

    this.flagstoneMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: this.baseFlagstoneColor.clone(),
        map: this.textures.flagstone ?? null,
        bumpMap: this.textures.stoneMasonryBump ?? null,
        bumpScale: 0.14,
        roughness: 0.72,
        metalness: 0.06,
      })
    );

    // Chunky ashlar stone masonry with sculpted mortar bump depth
    this.stoneMasonryMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd9cfc4,
        map: this.textures.stoneMasonry ?? null,
        bumpMap: this.textures.stoneMasonryBump ?? null,
        bumpScale: 0.24,
        roughness: 0.86,
        metalness: 0.04,
      })
    );

    this.copingStoneMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc7bdb0,
        bumpMap: this.textures.stoneMasonryBump ?? null,
        bumpScale: 0.08,
        roughness: 0.8,
        metalness: 0.05,
      })
    );

    this.woodPlankMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd9a87a,
        map: this.textures.woodPlank ?? null,
        bumpMap: this.textures.woodPlankBump ?? null,
        bumpScale: 0.14,
        roughness: 0.78,
        metalness: 0.04,
      })
    );

    this.darkTimberMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x523523,
        map: this.textures.woodPlank ?? null,
        bumpMap: this.textures.woodPlankBump ?? null,
        bumpScale: 0.12,
        roughness: 0.84,
        metalness: 0.03,
      })
    );

    // 3D wavy awning stripe materials
    this.awningRedStripeMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb9322c, roughness: 0.72, metalness: 0.03 })
    );
    this.awningSlateStripeMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b4a46, roughness: 0.74, metalness: 0.04 })
    );
    this.awningCreamStripeMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.72, metalness: 0.02 })
    );

    // Lush layered foliage palette (deep forest base -> rich mid green -> sunlit olive-gold tops)
    this.broadleafLowerMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x2a6330, roughness: 0.86, metalness: 0.02 })
    );
    this.broadleafMidMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x47893a, roughness: 0.82, metalness: 0.02 })
    );
    this.broadleafTopMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x86b94c, roughness: 0.78, metalness: 0.02 })
    );
    this.coniferMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x2b6152, roughness: 0.84, metalness: 0.03 })
    );
    this.ivyDarkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x356b2a, roughness: 0.86, metalness: 0.02 })
    );
    this.ivyLightMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x5d9938, roughness: 0.8, metalness: 0.02 })
    );

    this.waterMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3ba4c4,
        emissive: 0x123e58,
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.14,
        transparent: true,
        opacity: 0.92,
      })
    );

    this.lanternGlowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xfff5cc,
        emissive: 0xffb33a,
        emissiveIntensity: 2.1,
        roughness: 0.18,
      })
    );

    this.windowGlowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xfff4cf,
        map: this.textures.windowGlass ?? null,
        emissive: 0xffa430,
        emissiveMap: this.textures.windowGlass ?? null,
        emissiveIntensity: 1.35,
        roughness: 0.22,
      })
    );

    this.signGlowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xff8b7c,
        emissive: 0xe64e44,
        emissiveIntensity: 0.95,
        roughness: 0.35,
      })
    );

    this.lampPoolMaterial = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xffc466,
        map: this.textures.lampGlowPool ?? null,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );

    this.stormFlameMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffcc6e,
        emissive: 0xff6e1f,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    );

    // Lush stylized grass tufts along path edges, curbs & stone crevices
    this.grassTuftMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3d752a,
        emissive: 0x0a1706,
        emissiveIntensity: 0.22,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      })
    );
    this.grassTuftSunMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x6f9c3a,
        emissive: 0x141f05,
        emissiveIntensity: 0.24,
        roughness: 0.86,
        metalness: 0.0,
        flatShading: true,
      })
    );

    // Chunky pale sandstone paving slabs scattered over the cobble lanes
    this.pathSlabMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xb3a48e,
        map: this.textures.flagstone ?? null,
        bumpMap: this.textures.stoneMasonryBump ?? null,
        bumpScale: 0.1,
        roughness: 0.7,
        metalness: 0.05,
        flatShading: true,
      })
    );

    // Colorful festival pennants strung overhead (per-instance color via instanceColor)
    this.pennantMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.02,
        side: THREE.DoubleSide,
        flatShading: true,
      })
    );

    // Weathered verdigris green copper domes for gate towers
    this.verdigrisMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4d9b7a,
        roughness: 0.56,
        metalness: 0.3,
        flatShading: true,
      })
    );

    this.produceMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x2a1a02,
        emissiveIntensity: 0.32,
        roughness: 0.46,
        metalness: 0.02,
        flatShading: true,
      })
    );

    // Sculpted bulging oak barrel profile (LatheGeometry)
    this.barrelGeo = tracker.trackGeometry(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.32, 0.0),
          new THREE.Vector2(0.39, 0.22),
          new THREE.Vector2(0.42, 0.46),
          new THREE.Vector2(0.39, 0.72),
          new THREE.Vector2(0.32, 0.92),
          new THREE.Vector2(0.0, 0.92),
        ],
        12
      )
    );

    // Sculpted fluted stone flower urn profile (LatheGeometry)
    this.urnGeo = tracker.trackGeometry(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.34, 0.0),
          new THREE.Vector2(0.24, 0.14),
          new THREE.Vector2(0.42, 0.42),
          new THREE.Vector2(0.5, 0.58),
          new THREE.Vector2(0.4, 0.64),
        ],
        12
      )
    );
  }

  build(initialQuality: GraphicsQuality, isSoftwareGl: boolean): BuiltVillageResult {
    const root = new THREE.Group();
    root.name = 'OakridgeVillageEnvironment';

    const interactables: InteractableSceneObject[] = [];
    const circles: CircleCollider[] = [];
    this.staticBoxes.length = 0;

    this.buildGroundAndCobbleTown(root);
    this.buildStoneTerracesAndAlcoves(root, this.staticBoxes);
    this.buildCentralTownSquare(root, circles);
    this.buildBuildings(root, this.staticBoxes);
    this.buildWarehouseAndEconomicBuildings(root, this.staticBoxes);
    this.buildSignatureApproachTavern(root, this.staticBoxes, circles);
    this.buildExpansionCottages(root);
    this.buildPhase6LivingWorkProps(root);
    this.buildMarketplace(root, this.staticBoxes);
    // Sculta-crafted town square archway monument & spoked wooden market carts
    attachScultaModel(root, '/models/plaza_monument.glb', {
      position: [-10.5, 0, -4.5],
      rotation: [0, Math.PI * 0.25, 0],
      scale: 1.05,
      castShadow: true,
      receiveShadow: true,
    });
    circles.push({ x: -10.5, z: -4.5, radius: 1.45 });

    attachScultaModel(root, '/models/market_cart.glb', {
      position: [-20.4, 0, -2.6],
      rotation: [0, 0.42, 0],
      scale: 1.15,
      castShadow: true,
    });
    attachScultaModel(root, '/models/market_cart.glb', {
      position: [-18.0, 0, 1.4],
      rotation: [0, -0.85, 0],
      scale: 1.1,
      castShadow: true,
    });
    this.buildBlacksmithArea(root, circles);
    this.buildGatheringHearth(root, circles);
    this.buildGatesAndPerimeter(root, this.staticBoxes);
    this.buildLanternsAndStormWatch(root, circles);
    this.buildStorybookFoliage(root, circles);
    this.buildCozyStreetDetails(root);
    this.buildMedievalRoadsAndWaters(root, this.staticBoxes);
    this.buildDomedGateTowers(root, this.staticBoxes);
    this.buildChimneySmoke(root);
    this.buildCountryside(root, initialQuality);
    this.buildVillageInteractables(root, interactables, circles);
    this.buildDistantMountains(root);

    // Batch static architectural & terrace meshes by material for smooth 60 FPS mobile WebGL
    this.batchStaticVillageMeshes(root, new Set(interactables.map((i) => i.group)));

    this.tracker.trackObject(root);

    const result: BuiltVillageResult = {
      root,
      interactables,
      boxes: this.staticBoxes,
      circles,
      getActiveBoxes: () => {
        const active = [...this.staticBoxes];
        for (let i = 0; i < this.builtHouseCount && i < this.expansionHouses.length; i++) {
          active.push(this.expansionHouses[i].collider);
        }
        if (this.workshopBuilt && this.workshopEntry) {
          active.push(this.workshopEntry.collider);
        }
        if (this.storageAnnexBuilt && this.storageAnnexEntry) {
          active.push(this.storageAnnexEntry.collider);
        }
        return active;
      },
      setBuiltHouseCount: (count: number) => {
        this.builtHouseCount = Math.max(
          0,
          Math.min(this.expansionHouses.length, Math.floor(count))
        );
        this.expansionHouses.forEach((entry, idx) => {
          entry.group.visible = idx < this.builtHouseCount;
        });
      },
      setConstructionPlotIndex: (plotIdx: number | null) => {
        this.constructionScaffolds.forEach((scaffold, idx) => {
          scaffold.visible = plotIdx !== null && idx === plotIdx && idx >= this.builtHouseCount;
        });
      },
      setMarketplaceUpgraded: (upgraded: boolean) => {
        if (this.marketplaceUpgradeGroup) {
          this.marketplaceUpgradeGroup.visible = upgraded;
        }
      },
      setWorkshopBuilt: (built: boolean) => {
        this.workshopBuilt = built;
        if (this.workshopEntry) {
          this.workshopEntry.group.visible = built;
        }
        if (built && this.workshopScaffold) {
          this.workshopScaffold.visible = false;
        }
      },
      setStorageAnnexBuilt: (built: boolean) => {
        this.storageAnnexBuilt = built;
        if (this.storageAnnexEntry) {
          this.storageAnnexEntry.group.visible = built;
        }
        if (built && this.storageAnnexScaffold) {
          this.storageAnnexScaffold.visible = false;
        }
      },
      setEconomicConstructionSite: (site: 'workshop' | 'storage_annex' | null) => {
        if (this.workshopScaffold) {
          this.workshopScaffold.visible = site === 'workshop' && !this.workshopBuilt;
        }
        if (this.storageAnnexScaffold) {
          this.storageAnnexScaffold.visible = site === 'storage_annex' && !this.storageAnnexBuilt;
        }
      },
      setHarvestBoostActive: (active: boolean) => {
        if (this.harvestBoostGroup) {
          this.harvestBoostGroup.visible = active;
        }
      },
      setTradeEventActive: (active: boolean) => {
        if (this.tradeEventGroup) {
          this.tradeEventGroup.visible = active;
        }
      },
      setStormWatchActive: (active: boolean) => {
        this.stormWatchActive = active;
        if (this.stormWatchGroup) {
          this.stormWatchGroup.visible = active;
        }
      },
      applyWeatherAndNight: (mods) => this.applyWeatherAndNight(mods),
      applyQuality: (q, sw) => this.applyQuality(q, sw),
      update: (elapsed) => this.updateAnimatedProps(elapsed),
    };

    result.applyQuality(initialQuality, isSoftwareGl);
    return result;
  }

  /**
   * Merges static architectural, prop, and terrace meshes that share a material into batched
   * draw calls while leaving dynamic groups (expansion cottages, construction scaffolds,
   * economic buildings, upgraded marketplace, harvest/trade event props, Storm Watch braziers,
   * interactables, instanced trees, point lights, fireflies) untouched.
   */
  private batchStaticVillageMeshes(root: THREE.Group, skipRoots: Set<THREE.Object3D>): void {
    const dynamicNames = new Set([
      'OakridgeExpansionHouses',
      'OakridgeConstructionScaffolds',
      'OakridgeWorkshopBuilding',
      'OakridgeStorageAnnex',
      'OakridgeEconomicScaffolds',
      'MarketplaceUpgradeProps',
      'HarvestAbundanceProps',
      'TradeEventFestivalProps',
      'StormWatchBraziers',
    ]);
    root.updateMatrixWorld(true);

    interface Bucket {
      material: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      geometries: THREE.BufferGeometry[];
      sources: THREE.Mesh[];
    }
    const buckets = new Map<string, Bucket>();

    const visit = (obj: THREE.Object3D) => {
      if (skipRoots.has(obj) || dynamicNames.has(obj.name)) return;
      if (obj instanceof THREE.InstancedMesh) return;

      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        const mat = obj.material;
        const geo = obj.geometry;
        if (geo && geo.attributes.position && geo.attributes.normal) {
          const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              material: mat,
              castShadow: obj.castShadow,
              receiveShadow: obj.receiveShadow,
              geometries: [],
              sources: [],
            };
            buckets.set(key, bucket);
          }

          const cloned = geo.index ? geo.toNonIndexed() : geo.clone();
          cloned.applyMatrix4(obj.matrixWorld);

          // Normalize attributes so mergeGeometries always succeeds cleanly
          const posCount = cloned.attributes.position.count;
          if (!cloned.attributes.uv) {
            cloned.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
          }
          for (const attrName of Object.keys(cloned.attributes)) {
            if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
              cloned.deleteAttribute(attrName);
            }
          }

          bucket.geometries.push(cloned);
          bucket.sources.push(obj);
        }
      }

      for (const child of [...obj.children]) {
        visit(child);
      }
    };

    visit(root);

    const batchedGroup = new THREE.Group();
    batchedGroup.name = 'BatchedStaticVillage';

    for (const bucket of buckets.values()) {
      if (bucket.geometries.length < 2) {
        for (const g of bucket.geometries) g.dispose();
        continue;
      }

      const merged = mergeGeometries(bucket.geometries, false);
      for (const g of bucket.geometries) g.dispose();
      if (!merged) continue;

      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      batchedGroup.add(mesh);

      for (const src of bucket.sources) {
        src.parent?.remove(src);
        if (src.geometry !== this.barrelGeo && src.geometry !== this.urnGeo) {
          src.geometry.dispose();
        }
      }
    }

    root.add(batchedGroup);
  }

  /**
   * Covers the entire playable town interior in sculpted bumped cobblestone paving
   * (no bare flat green void!) framed by stone curbs and outer twilight meadow hills.
   */
  private buildGroundAndCobbleTown(root: THREE.Group): void {
    // Outer lush meadow beyond the stone perimeter walls
    const outerMeadow = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), this.meadowMaterial);
    outerMeadow.rotation.x = -Math.PI / 2;
    outerMeadow.position.y = -0.02;
    outerMeadow.receiveShadow = true;
    root.add(outerMeadow);

    // Full sculpted cobblestone town core spanning all playable village streets & squares
    const townCobble = new THREE.Mesh(
      new THREE.PlaneGeometry(86, 80),
      this.cobbleTownMaterial
    );
    townCobble.rotation.x = -Math.PI / 2;
    townCobble.position.set(0, 0.005, 3.2);
    townCobble.receiveShadow = true;
    root.add(townCobble);

    // Subtle carved sandstone road border curbs guiding sightlines along main avenues
    const addCurbLine = (x: number, z: number, w: number, d: number) => {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.11, d),
        this.copingStoneMaterial
      );
      curb.position.set(x, 0.045, z);
      curb.receiveShadow = true;
      root.add(curb);
    };

    // Main North-South avenue curbs (South Gate -> Town Square)
    addCurbLine(-4.1, 25.5, 0.34, 23.0);
    addCurbLine(4.1, 25.5, 0.34, 23.0);

    // Town Hall Flagstone Forecourt (illuminated welcoming stone terrace for Mayor Aldric)
    const townHallPlaza = new THREE.Mesh(
      new THREE.BoxGeometry(15.6, 0.06, 9.6),
      this.flagstoneMaterial
    );
    townHallPlaza.position.set(0, 0.022, -11.2);
    townHallPlaza.receiveShadow = true;
    root.add(townHallPlaza);

    // Raised grassy park garden beds (curbed with chunky stone blocks — NEVER flat endless grass!)
    const gardenBeds = [
      { x: -29.0, z: 26.5, w: 9.5, d: 8.0 },
      { x: 29.0, z: 26.5, w: 9.5, d: 8.0 },
      { x: -33.5, z: -26.0, w: 10.5, d: 10.5 },
      { x: 33.5, z: -26.0, w: 10.5, d: 10.5 },
      { x: 35.5, z: 6.5, w: 6.5, d: 6.0 },
    ];
    for (const bed of gardenBeds) {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(bed.w + 0.65, 0.36, bed.d + 0.65),
        this.stoneMasonryMaterial
      );
      frame.position.set(bed.x, 0.18, bed.z);
      frame.castShadow = true;
      frame.receiveShadow = true;
      root.add(frame);

      const turf = new THREE.Mesh(
        new THREE.BoxGeometry(bed.w, 0.38, bed.d),
        this.meadowMaterial
      );
      turf.position.set(bed.x, 0.19, bed.z);
      turf.receiveShadow = true;
      root.add(turf);
    }
  }

  /**
   * Builds the signature chunky ashlar stone terrace walls, carved stone staircases,
   * cascading lush green ivy drapes, dark wrought-iron railings, ornate blossom urns,
   * and arched stone cellar alcoves stacked with wooden crates & banded oak barrels!
   */
  private buildStoneTerracesAndAlcoves(root: THREE.Group, boxes: BoxCollider[]): void {
    const group = new THREE.Group();
    group.name = 'CozyStoneTerracesAndAlcoves';

    // 1. South-West & South-East Entrance Stone Terraces (immediately visible from spawn!)
    this.addSculptedTerraceIsland(group, boxes, {
      x: -9.8,
      z: 32.8,
      w: 5.0,
      d: 5.8,
      h: 1.55,
      faceDir: 1, // Stairs & arched barrel alcove face east toward the central street
      hasAlcove: true,
      hasStairs: true,
      hasBench: true,
    });

    this.addSculptedTerraceIsland(group, boxes, {
      x: 9.8,
      z: 32.8,
      w: 5.0,
      d: 5.8,
      h: 1.55,
      faceDir: -1, // Faces west toward central street
      hasAlcove: true,
      hasStairs: true,
      hasBench: true,
    });

    // 2. East Mid-Promenade Ivy Stone Terrace + Glowing Fruit Stall (mirrors screenshot's iconic corner!)
    this.addSculptedTerraceIsland(group, boxes, {
      x: 11.4,
      z: 14.8,
      w: 5.4,
      d: 5.4,
      h: 1.65,
      faceDir: -1,
      hasAlcove: true,
      hasStairs: true,
      hasBench: false,
    });

    // Glowing Fruit & Berry Stall tucked snugly in front of the East Mid-Promenade Terrace!
    this.addMarketStall(group, 6.7, 15.2, -Math.PI * 0.42, true, true);
    boxes.push({
      minX: 5.2,
      maxX: 8.2,
      minZ: 13.4,
      maxZ: 17.0,
    });

    // 3. North-West & North-East Town Hall Approach Terraces flanking Mayor's Plaza
    this.addSculptedTerraceIsland(group, boxes, {
      x: -11.4,
      z: -12.0,
      w: 4.4,
      d: 5.6,
      h: 1.45,
      faceDir: 1,
      hasAlcove: true,
      hasStairs: false,
      hasBench: true,
    });

    this.addSculptedTerraceIsland(group, boxes, {
      x: 11.4,
      z: -12.0,
      w: 4.4,
      d: 5.6,
      h: 1.45,
      faceDir: -1,
      hasAlcove: true,
      hasStairs: false,
      hasBench: true,
    });

    root.add(group);
  }

  /**
   * Builds a multi-level chunky ashlar stone garden terrace with:
   * - Thick overhanging beveled stone coping slabs & lush top garden bed
   * - Cascading multi-cluster green ivy blankets draping down the masonry faces
   * - Carved stone staircase with flanking stepped stone parapets
   * - Dark arched stone cellar alcove stacked with wooden crates & bulging banded oak barrels
   * - Wrought-iron decorative railing + ornate carved stone flower urns with glowing blossoms
   */
  private addSculptedTerraceIsland(
    parent: THREE.Group,
    boxes: BoxCollider[],
    cfg: {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      faceDir: 1 | -1;
      hasAlcove: boolean;
      hasStairs: boolean;
      hasBench: boolean;
    }
  ): void {
    const g = new THREE.Group();
    g.position.set(cfg.x, 0, cfg.z);

    // Main chunky ashlar stone retaining block
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d),
      this.stoneMasonryMaterial
    );
    body.position.y = cfg.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Overhanging beveled stone coping cornice ledge
    const coping = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.w + 0.36, 0.22, cfg.d + 0.36),
      this.copingStoneMaterial
    );
    coping.position.y = cfg.h + 0.08;
    coping.castShadow = true;
    coping.receiveShadow = true;
    g.add(coping);

    // Lush mossy turf & flower garden bed crowning the terrace
    const topTurf = new THREE.Mesh(
      new THREE.BoxGeometry(cfg.w - 0.35, 0.14, cfg.d - 0.35),
      this.meadowMaterial
    );
    topTurf.position.y = cfg.h + 0.16;
    topTurf.receiveShadow = true;
    g.add(topTurf);

    // Sculpted fluffy garden shrub + golden/pink flowers on the upper terrace
    const topShrub = this.createMultiPuffBush(1.05);
    topShrub.position.set(-cfg.faceDir * 0.65, cfg.h + 0.2, 0.35);
    g.add(topShrub);

    // Thick cascading green ivy blankets draping over the front stone ledge (signature screenshot look!)
    const ivyFaceX = cfg.faceDir * (cfg.w * 0.5 + 0.12);
    for (let i = 0; i < 9; i++) {
      const t = (i / 8) - 0.5;
      const iz = t * (cfg.d - 0.8);
      const drop = 0.28 + ((i * 7) % 5) * 0.18;
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.36 + (i % 3) * 0.08, 1),
        i % 2 === 0 ? this.ivyDarkMat : this.ivyLightMat
      );
      puff.position.set(ivyFaceX, cfg.h + 0.14 - drop * 0.45, iz);
      puff.scale.set(0.72, 0.9 + drop * 0.55, 1.15);
      puff.castShadow = true;
      g.add(puff);
    }
    // Additional ivy cascade spilling down south edge
    for (let i = 0; i < 5; i++) {
      const ix = ((i / 4) - 0.5) * (cfg.w - 0.9);
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.34, 1),
        i % 2 === 0 ? this.ivyLightMat : this.ivyDarkMat
      );
      puff.position.set(ix, cfg.h + 0.06 - (i % 2) * 0.22, cfg.d * 0.5 + 0.12);
      puff.scale.set(1.1, 0.85, 0.72);
      g.add(puff);
    }

    // Ornate carved stone blossom urns on front terrace corners
    for (const sz of [-1, 1]) {
      const urn = this.createOrnateFlowerUrn(sz > 0);
      urn.position.set(cfg.faceDir * (cfg.w * 0.5 - 0.52), cfg.h + 0.18, sz * (cfg.d * 0.5 - 0.52));
      g.add(urn);
    }

    // Dark wrought-iron decorative railing along back/side edge of terrace
    const railGroup = this.createWroughtIronRailing(cfg.d - 1.2);
    railGroup.rotation.y = Math.PI / 2;
    railGroup.position.set(-cfg.faceDir * (cfg.w * 0.5 - 0.24), cfg.h + 0.18, 0);
    g.add(railGroup);

    // Arched stone cellar alcove tucked into the front masonry face with stacked crates & oak barrels!
    if (cfg.hasAlcove) {
      const alcoveZ = cfg.hasStairs ? -0.95 : 0;
      const alcove = this.createArchedBarrelAlcove();
      alcove.position.set(cfg.faceDir * (cfg.w * 0.5 + 0.02), 0, alcoveZ);
      alcove.rotation.y = cfg.faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(alcove);
    }

    // Carved stone staircase with flanking stepped parapets climbing the side of the terrace
    if (cfg.hasStairs) {
      const stairZ = 1.45;
      const stepCount = 5;
      for (let s = 0; s < stepCount; s++) {
        const sh = ((s + 1) / stepCount) * cfg.h;
        const sx = cfg.faceDir * (cfg.w * 0.5 + 1.35 - s * 0.27);
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, sh, 1.65),
          this.copingStoneMaterial
        );
        step.position.set(sx, sh * 0.5, stairZ);
        step.castShadow = true;
        step.receiveShadow = true;
        g.add(step);
      }
      // Flanking carved stone stair curb walls
      for (const side of [-0.94, 0.94]) {
        const cheek = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, cfg.h * 0.72, 0.28),
          this.stoneMasonryMaterial
        );
        cheek.position.set(cfg.faceDir * (cfg.w * 0.5 + 0.72), cfg.h * 0.36, stairZ + side);
        cheek.castShadow = true;
        g.add(cheek);
      }
    }

    // Cozy slatted park bench nestled right along the street-facing wall
    if (cfg.hasBench) {
      const bench = this.createWoodenParkBench();
      bench.position.set(cfg.faceDir * (cfg.w * 0.5 + 0.72), 0, cfg.hasStairs ? -1.45 : 0);
      bench.rotation.y = cfg.faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(bench);
    }

    parent.add(g);

    const extraFace = cfg.hasStairs ? 1.45 : 0.45;
    boxes.push({
      minX: cfg.x - cfg.w * 0.5 - (cfg.faceDir < 0 ? extraFace : 0.25),
      maxX: cfg.x + cfg.w * 0.5 + (cfg.faceDir > 0 ? extraFace : 0.25),
      minZ: cfg.z - cfg.d * 0.5 - 0.25,
      maxZ: cfg.z + cfg.d * 0.5 + 0.25,
    });
  }

  /**
   * Iconic dark recessed stone arch alcove filled with tilted wooden crates & banded oak barrels
   * (directly recreates the cozy cellar arch in the bottom-right of the reference screenshot!).
   */
  private createArchedBarrelAlcove(): THREE.Group {
    const g = new THREE.Group();

    const darkVoidMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x161626, roughness: 0.96 })
    );

    // Dark recessed arch opening backing
    const rectVoid = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.9, 0.14), darkVoidMat);
    rectVoid.position.set(0, 0.45, 0.04);
    g.add(rectVoid);

    const archVoid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 0.14, 14, 1, false, 0, Math.PI),
      darkVoidMat
    );
    archVoid.rotation.z = Math.PI / 2;
    archVoid.rotation.x = Math.PI / 2;
    archVoid.position.set(0, 0.9, 0.04);
    g.add(archVoid);

    // Chunky radiating stone arch voussoir ring framing the cellar opening
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI;
      const voussoir = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.38, 0.3),
        this.copingStoneMaterial
      );
      voussoir.position.set(Math.cos(a) * 0.98, 0.92 + Math.sin(a) * 0.98, 0.08);
      voussoir.rotation.z = a - Math.PI / 2;
      voussoir.castShadow = true;
      g.add(voussoir);
    }

    // Stacked wooden crates & bulging banded oak barrel tucked inside the arch!
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.58), this.woodPlankMaterial);
    crate1.position.set(-0.38, 0.31, 0.22);
    crate1.rotation.y = 0.24;
    crate1.castShadow = true;
    g.add(crate1);

    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.52), this.darkTimberMaterial);
    crate2.position.set(-0.24, 0.84, 0.18);
    crate2.rotation.y = -0.32;
    crate2.rotation.z = 0.12;
    crate2.castShadow = true;
    g.add(crate2);

    const barrel = this.createBandedOakBarrel(false);
    barrel.scale.setScalar(0.86);
    barrel.position.set(0.45, 0, 0.28);
    g.add(barrel);

    return g;
  }

  /**
   * Builds the iconic "Mossy Barrel Tavern" right beside the South Approach Avenue!
   * Directly echoes the hero foreground building in the screenshot:
   * - Chunky stone walls with corner quoins, stone chimney with bottle, mansard terracotta roof
   * - Curved barrel-vaulted dormer, 3D wavy slate-and-cream striped awning
   * - Glowing diamond-mullion tavern windows with open shutters, iron bell sconces
   * - Vertical glowing coral tavern sign, bulging oak barrels with bottles, wooden stools & chalkboard!
   */
  private buildSignatureApproachTavern(
    root: THREE.Group,
    boxes: BoxCollider[],
    circles: CircleCollider[]
  ): void {
    const tavernDef: VillageBuildingDef = {
      id: 'bldg_mossy_barrel_tavern',
      name: 'The Mossy Barrel Tavern',
      x: -10.8,
      z: 14.8,
      width: 6.4,
      depth: 5.4,
      wallHeight: 3.9,
      roofHeight: 2.9,
      rotationY: 0.48,
      style: 'house',
      roofColor: 0xa2443c,
      wallTint: 0xc8c2ce,
    };

    const built = this.createBuildingMesh(tavernDef, 1, true);
    root.add(built.mesh);
    boxes.push(built.collider);

    // Extra cozy tavern patio cluster right in front of the awning (clear of main road!)
    const patioX = -7.6;
    const patioZ = 16.9;
    const barrelA = this.createBandedOakBarrel(true);
    barrelA.position.set(patioX, 0, patioZ);
    root.add(barrelA);
    circles.push({ x: patioX, z: patioZ, radius: 0.5 });

    const stool1 = this.createWoodenTavernStool();
    stool1.position.set(patioX + 0.72, 0, patioZ - 0.18);
    root.add(stool1);

    const stool2 = this.createWoodenTavernStool();
    stool2.position.set(patioX + 0.15, 0, patioZ + 0.72);
    root.add(stool2);
  }

  /**
   * Sculpted bulging oak barrel with 3 forged-iron bands + optional emerald glass bottle on top.
   */
  private createBandedOakBarrel(withBottle: boolean): THREE.Group {
    const g = new THREE.Group();

    const body = new THREE.Mesh(this.barrelGeo, this.woodPlankMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    for (const [hy, hr] of [
      [0.18, 0.39],
      [0.46, 0.425],
      [0.74, 0.39],
    ]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(hr, 0.025, 6, 14),
        this.materials.forgedIron
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      g.add(hoop);
    }

    if (withBottle) {
      const bottleMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x3b8f3e,
          emissive: 0x103012,
          emissiveIntensity: 0.25,
          roughness: 0.16,
          metalness: 0.15,
        })
      );
      const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.26, 8), bottleMat);
      bBody.position.set(0.08, 1.04, -0.05);
      g.add(bBody);

      const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 0.16, 8), bottleMat);
      bNeck.position.set(0.08, 1.24, -0.05);
      g.add(bNeck);

      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.065, 0.14, 8),
        this.darkTimberMaterial
      );
      mug.position.set(-0.14, 0.99, 0.1);
      g.add(mug);
    }

    return g;
  }

  /**
   * Little 3-legged round wooden tavern stool (signature foreground detail from screenshot!).
   */
  private createWoodenTavernStool(): THREE.Group {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.26, 0.09, 10),
      this.woodPlankMaterial
    );
    seat.position.y = 0.46;
    seat.castShadow = true;
    g.add(seat);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.032, 0.46, 6),
        this.darkTimberMaterial
      );
      leg.position.set(Math.cos(a) * 0.16, 0.22, Math.sin(a) * 0.16);
      leg.rotation.z = -Math.cos(a) * 0.14;
      leg.rotation.x = Math.sin(a) * 0.14;
      g.add(leg);
    }
    return g;
  }

  /**
   * Slatted wooden park bench with dark cast-iron armrests & curved legs.
   */
  private createWoodenParkBench(): THREE.Group {
    const g = new THREE.Group();

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.62), this.woodPlankMaterial);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    for (const by of [0.72, 0.94]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.15, 0.09), this.woodPlankMaterial);
      slat.position.set(0, by, -0.25);
      slat.rotation.x = -0.15;
      slat.castShadow = true;
      g.add(slat);
    }

    for (const lx of [-1.02, 1.02]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.56), this.materials.forgedIron);
      leg.position.set(lx, 0.23, 0);
      g.add(leg);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.54), this.materials.forgedIron);
      arm.position.set(lx, 0.68, 0);
      g.add(arm);
    }

    return g;
  }

  /**
   * Ornate dark wrought-iron railing section for stone terrace parapets.
   */
  private createWroughtIronRailing(length: number): THREE.Group {
    const g = new THREE.Group();
    const railTop = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.07, 0.07),
      this.materials.forgedIron
    );
    railTop.position.y = 0.82;
    g.add(railTop);

    const railBot = new THREE.Mesh(
      new THREE.BoxGeometry(length, 0.06, 0.06),
      this.materials.forgedIron
    );
    railBot.position.y = 0.16;
    g.add(railBot);

    const pickets = Math.max(4, Math.floor(length / 0.42));
    for (let i = 0; i <= pickets; i++) {
      const px = (i / pickets - 0.5) * length;
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.84, 5),
        this.materials.forgedIron
      );
      bar.position.set(px, 0.42, 0);
      g.add(bar);
    }
    return g;
  }

  /**
   * Carved fluted stone urn overflowing with glowing coral-pink & sunny-gold blossoms
   * plus a sculpted golden-green cypress topiary cone (iconic screenshot accent!).
   */
  private createOrnateFlowerUrn(pinkDominant: boolean): THREE.Group {
    const g = new THREE.Group();

    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.84), this.copingStoneMaterial);
    ped.position.y = 0.12;
    ped.castShadow = true;
    g.add(ped);

    const urnMesh = new THREE.Mesh(this.urnGeo, this.copingStoneMaterial);
    urnMesh.position.y = 0.22;
    urnMesh.castShadow = true;
    g.add(urnMesh);

    const cypressMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x76b043,
        emissive: 0x1c3008,
        emissiveIntensity: 0.22,
        roughness: 0.72,
      })
    );
    const cypress = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.96, 8), cypressMat);
    cypress.position.y = 1.24;
    cypress.castShadow = true;
    g.add(cypress);

    const bloomA = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: pinkDominant ? 0xff6b9d : 0xfacc15,
        emissive: pinkDominant ? 0x8a1e46 : 0x6e4706,
        emissiveIntensity: 0.65,
        roughness: 0.48,
      })
    );
    const bloomB = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: pinkDominant ? 0xfde047 : 0xff759f,
        emissive: pinkDominant ? 0x6b4b08 : 0x7a1c3f,
        emissiveIntensity: 0.55,
        roughness: 0.48,
      })
    );

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const flower = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.145, 0),
        i % 2 === 0 ? bloomA : bloomB
      );
      flower.position.set(Math.cos(a) * 0.34, 0.88 + (i % 2) * 0.1, Math.sin(a) * 0.34);
      g.add(flower);
    }

    return g;
  }

  /**
   * Round bonsai-like potted patio tree in a chunky clay pot (matches the cozy tree beside the fruit stall in screenshot!).
   */
  private createPottedPatioTree(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    g.scale.setScalar(scale);

    const potMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x8f6b56, roughness: 0.82 })
    );
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.32, 0.58, 10), potMat);
    pot.position.y = 0.29;
    pot.castShadow = true;
    g.add(pot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.055, 6, 12), potMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.56;
    g.add(rim);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.13, 1.05, 7),
      this.darkTimberMaterial
    );
    trunk.position.y = 0.95;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    g.add(trunk);

    const puffs = [
      { x: 0, y: 1.65, z: 0, r: 0.62, mat: this.broadleafMidMat },
      { x: -0.38, y: 1.52, z: 0.2, r: 0.46, mat: this.broadleafLowerMat },
      { x: 0.38, y: 1.55, z: -0.16, r: 0.45, mat: this.broadleafLowerMat },
      { x: 0.12, y: 1.94, z: 0.1, r: 0.44, mat: this.broadleafTopMat },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(p.r, 1), p.mat);
      m.position.set(p.x, p.y, p.z);
      m.scale.set(1.1, 0.78, 1.05);
      m.castShadow = true;
      g.add(m);
    }

    return g;
  }

  /**
   * Lush multi-puff garden bush with shaded bottom & sunlit top leaves.
   */
  private createMultiPuffBush(scale = 1.0): THREE.Group {
    const g = new THREE.Group();
    g.scale.setScalar(scale);

    const clusters = [
      { x: 0, y: 0.46, z: 0, r: 0.66, mat: this.broadleafMidMat },
      { x: -0.45, y: 0.34, z: 0.22, r: 0.48, mat: this.broadleafLowerMat },
      { x: 0.46, y: 0.36, z: -0.18, r: 0.5, mat: this.broadleafLowerMat },
      { x: 0.08, y: 0.72, z: 0.12, r: 0.42, mat: this.broadleafTopMat },
    ];
    for (const c of clusters) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(c.r, 1), c.mat);
      m.position.set(c.x, c.y, c.z);
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }

  /**
   * Wooden A-frame chalkboard menu sign stand (featured beside tavern & fruit stall in screenshot!).
   */
  private createChalkboardAFrame(): THREE.Group {
    const g = new THREE.Group();
    const boardMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.9 })
    );
    const chalkMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xf0e9d8, roughness: 0.85 })
    );

    for (const tilt of [-0.22, 0.22]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.02, 0.06), this.woodPlankMaterial);
      frame.position.set(0, 0.5, tilt > 0 ? 0.13 : -0.13);
      frame.rotation.x = tilt;
      frame.castShadow = true;
      g.add(frame);
    }

    const slate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.07), boardMat);
    slate.position.set(0, 0.52, 0.14);
    slate.rotation.x = 0.22;
    g.add(slate);

    for (let i = 0; i < 3; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.38 - i * 0.05, 0.036, 0.02), chalkMat);
      line.position.set(0, 0.68 - i * 0.15, 0.18 + i * 0.032);
      line.rotation.x = 0.22;
      g.add(line);
    }

    return g;
  }

  /**
   * Builds a 3D SCULPTED WAVY STRIPED FABRIC AWNING with individual rounded alternating stripe ribs
   * and scalloped overhanging valance flaps (far richer & chunkier than a flat textured slab!).
   */
  private createWavyStripedAwning(
    width: number,
    depth: number,
    redStriped: boolean
  ): THREE.Group {
    const g = new THREE.Group();
    const stripeCount = Math.max(6, Math.round(width / 0.52));
    const stripeW = width / stripeCount;
    const colorMat = redStriped ? this.awningRedStripeMat : this.awningSlateStripeMat;

    const ribGeo = new THREE.CylinderGeometry(stripeW * 0.48, stripeW * 0.48, depth, 8, 1, false, 0, Math.PI);
    ribGeo.rotateX(Math.PI / 2);

    const valanceGeo = new THREE.CylinderGeometry(stripeW * 0.48, stripeW * 0.48, 0.12, 8);
    valanceGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < stripeCount; i++) {
      const sx = (i + 0.5 - stripeCount * 0.5) * stripeW;
      const mat = i % 2 === 0 ? colorMat : this.awningCreamStripeMat;

      // Sloped rounded rib panel
      const rib = new THREE.Mesh(ribGeo, mat);
      rib.position.set(sx, 0, 0);
      rib.scale.set(1.04, 0.42, 1.0);
      rib.castShadow = true;
      rib.receiveShadow = true;
      g.add(rib);

      // Scalloped hanging valance tab along front edge
      const flap = new THREE.Mesh(
        new THREE.BoxGeometry(stripeW * 1.01, 0.28, 0.11),
        mat
      );
      flap.position.set(sx, -0.14, depth * 0.5 - 0.03);
      g.add(flap);

      const scallop = new THREE.Mesh(valanceGeo, mat);
      scallop.position.set(sx, -0.28, depth * 0.5 - 0.03);
      g.add(scallop);
    }

    // Dark iron side awning support brackets
    for (const bx of [-width * 0.46, width * 0.46]) {
      const strut = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, depth * 0.85),
        this.materials.forgedIron
      );
      strut.position.set(bx, -0.16, -0.08);
      g.add(strut);
    }

    return g;
  }

  /**
   * Builds a chunky stylized mansard/gambrel terracotta-tiled roof with steep lower slope,
   * pitched upper crown, overhanging timber eaves, and thick rounded terracotta ridge beams!
   */
  private createMansardTerracottaRoof(
    width: number,
    depth: number,
    roofHeight: number,
    roofMat: THREE.MeshStandardMaterial
  ): THREE.Group {
    const g = new THREE.Group();

    const overW = width + 1.0;
    const overD = depth + 1.0;
    const lowerH = roofHeight * 0.58;
    const upperH = roofHeight * 0.48;

    // Dark oak overhanging eaves cornice board
    const eave = new THREE.Mesh(
      new THREE.BoxGeometry(overW + 0.16, 0.24, overD + 0.16),
      this.darkTimberMaterial
    );
    eave.position.y = 0.05;
    eave.castShadow = true;
    g.add(eave);

    // Lower steep mansard skirt (4-sided frustum scaled cleanly to rectangle)
    const lowerR = Math.SQRT1_2;
    const lowerGeo = new THREE.CylinderGeometry(lowerR * 0.72, lowerR * 1.0, lowerH, 4);
    lowerGeo.rotateY(Math.PI / 4);
    const lower = new THREE.Mesh(lowerGeo, roofMat);
    lower.scale.set(overW, 1, overD);
    lower.position.y = lowerH * 0.5 + 0.12;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    // Upper gentler terracotta hipped crown
    const upperGeo = new THREE.CylinderGeometry(lowerR * 0.16, lowerR * 0.75, upperH, 4);
    upperGeo.rotateY(Math.PI / 4);
    const upper = new THREE.Mesh(upperGeo, roofMat);
    upper.scale.set(overW * 1.01, 1, overD * 1.01);
    upper.position.y = lowerH + upperH * 0.5 + 0.08;
    upper.castShadow = true;
    upper.receiveShadow = true;
    g.add(upper);

    // Chunky horizontal terracotta ridge beam along top crest (exact screenshot silhouette!)
    const ridgeMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: roofMat.color.clone().offsetHSL(0, 0.04, 0.08),
        roughness: 0.66,
      })
    );
    const ridgeLen = Math.max(overW * 0.24, Math.abs(overW - overD) * 0.55 + 0.9);
    const ridgeBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, ridgeLen, 8),
      ridgeMat
    );
    ridgeBeam.rotation.z = Math.PI / 2;
    ridgeBeam.position.y = lowerH + upperH + 0.12;
    ridgeBeam.castShadow = true;
    g.add(ridgeBeam);

    // Chunky terracotta collar belt separating lower mansard and upper hip slope
    const belt = new THREE.Mesh(
      new THREE.BoxGeometry(overW * 0.75, 0.2, overD * 0.75),
      ridgeMat
    );
    belt.position.y = lowerH + 0.12;
    g.add(belt);

    return g;
  }

  private buildCentralTownSquare(root: THREE.Group, circles: CircleCollider[]): void {
    const sq = new THREE.Group();
    sq.name = 'OakridgeTownSquare';
    sq.position.set(0, 0, 4.0);

    // Decorative circular sandstone border inlay around the central fountain plaza
    const compassRing = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.1, 32),
      this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xcabca8,
          roughness: 0.78,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    compassRing.rotation.x = -Math.PI / 2;
    compassRing.position.y = 0.025;
    sq.add(compassRing);

    // Tiered carved stone village fountain at heart of Town Square
    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.82, 0.86, 16),
      this.stoneMasonryMaterial
    );
    basinOuter.position.y = 0.43;
    basinOuter.castShadow = true;
    basinOuter.receiveShadow = true;
    sq.add(basinOuter);

    const basinRim = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.16, 8, 24),
      this.copingStoneMaterial
    );
    basinRim.rotation.x = Math.PI / 2;
    basinRim.position.y = 0.86;
    sq.add(basinRim);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 2.32, 0.1, 18), this.waterMaterial);
    water.position.y = 0.78;
    sq.add(water);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.6, 2.25, 10),
      this.copingStoneMaterial
    );
    spire.position.y = 1.52;
    spire.castShadow = true;
    sq.add(spire);

    const upperBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 0.48, 0.38, 14),
      this.copingStoneMaterial
    );
    upperBowl.position.y = 2.16;
    upperBowl.castShadow = true;
    sq.add(upperBowl);

    const crownOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.3, 0),
      this.materials.antiqueBrass
    );
    crownOrb.position.y = 2.78;
    sq.add(crownOrb);

    circles.push({ x: 0, z: 4.0, radius: 2.82 });

    // 4 slatted wooden park benches + ornate stone blossom urn planters framing the square
    const benchAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    benchAngles.forEach((ang, idx) => {
      const bx = Math.cos(ang) * 6.8;
      const bz = Math.sin(ang) * 6.8;

      const bench = this.createWoodenParkBench();
      bench.position.set(bx, 0, bz);
      bench.rotation.y = -ang + Math.PI / 2;
      sq.add(bench);
      circles.push({ x: bx, z: 4.0 + bz, radius: 0.95 });

      const px = Math.cos(ang) * 8.65;
      const pz = Math.sin(ang) * 8.65;
      const ped = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.56, 0.96),
        this.stoneMasonryMaterial
      );
      ped.position.set(px, 0.28, pz);
      ped.castShadow = true;
      sq.add(ped);

      const urn = this.createOrnateFlowerUrn(idx % 2 === 0);
      urn.position.set(px, 0.56, pz);
      sq.add(urn);
    });

    // Clear directional Town Square signpost pointing North (Town Hall) & East (Commander HQ)
    const signGroup = new THREE.Group();
    signGroup.position.set(3.8, 0, -4.6);
    const signPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 3.05, 8),
      this.darkTimberMaterial
    );
    signPost.position.y = 1.52;
    signPost.castShadow = true;
    signGroup.add(signPost);

    const northBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, 1.25),
      this.woodPlankMaterial
    );
    northBoard.position.set(0, 2.55, -0.5);
    signGroup.add(northBoard);
    const goldTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.28, 4),
      this.materials.antiqueBrass
    );
    goldTip.rotation.x = -Math.PI / 2;
    goldTip.position.set(0, 2.55, -1.24);
    signGroup.add(goldTip);

    const eastBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.28, 0.14),
      this.woodPlankMaterial
    );
    eastBoard.position.set(0.5, 2.15, 0);
    signGroup.add(eastBoard);
    const crimsonTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.28, 4),
      this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0xb91c26, roughness: 0.5 })
      )
    );
    crimsonTip.rotation.z = -Math.PI / 2;
    crimsonTip.position.set(1.24, 2.15, 0);
    signGroup.add(crimsonTip);

    const signLantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.32),
      this.lanternGlowMaterial
    );
    signLantern.position.y = 3.24;
    signGroup.add(signLantern);
    sq.add(signGroup);
    circles.push({ x: 3.8, z: -0.6, radius: 0.42 });

    root.add(sq);
  }

  private buildBuildings(root: THREE.Group, boxes: BoxCollider[]): void {
    const group = new THREE.Group();
    group.name = 'OakridgeBuildings';

    VILLAGE_BUILDINGS.forEach((def, idx) => {
      const built = this.createBuildingMesh(def, idx, false);
      group.add(built.mesh);
      boxes.push(built.collider);
    });

    root.add(group);
  }

  /**
   * Phase 7 Visible 3D Oakridge Village Warehouse (always present & batched for mobile FPS)
   * plus World Owner-constructible Oakridge Craft Workshop & Warehouse Storage Annex
   * and their active timber construction scaffolds.
   */
  private buildWarehouseAndEconomicBuildings(root: THREE.Group, boxes: BoxCollider[]): void {
    // 1. Always-visible 3D Village Warehouse with loading canopy & exterior resource stockpiles
    const whGroup = new THREE.Group();
    whGroup.name = 'OakridgeVillageWarehouse';

    const whBuilt = this.createBuildingMesh(VILLAGE_WAREHOUSE_DEF, 2, false);
    whGroup.add(whBuilt.mesh);
    boxes.push(whBuilt.collider);

    // Exterior timber loading canopy & stocked resource bay on the west front facing Town Square
    const depot = new THREE.Group();
    depot.position.set(VILLAGE_WAREHOUSE_DEF.x, 0, VILLAGE_WAREHOUSE_DEF.z);
    depot.rotation.y = VILLAGE_WAREHOUSE_DEF.rotationY;

    // Timber cargo overhang jutting over the loading bay
    const canopyRoof = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.22, 2.2),
      this.darkTimberMaterial
    );
    canopyRoof.position.set(0, 3.15, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.05);
    canopyRoof.rotation.x = 0.14;
    canopyRoof.castShadow = true;
    depot.add(canopyRoof);

    for (const px of [-2.4, 2.4]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7),
        this.darkTimberMaterial
      );
      post.position.set(px, 1.52, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.85);
      post.castShadow = true;
      depot.add(post);
    }

    // Warm loading-bay lantern & ground glow pool
    const bayLantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.44, 0.36),
      this.lanternGlowMaterial
    );
    bayLantern.position.set(0, 2.75, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.82);
    depot.add(bayLantern);

    const bayPool = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), this.lampPoolMaterial);
    bayPool.rotation.x = -Math.PI / 2;
    bayPool.position.set(0, 0.055, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.9);
    depot.add(bayPool);

    // Exterior resource stockpile #1: Stacked timber logs (north side of loading bay)
    for (let row = 0; row < 3; row++) {
      const count = 3 - row;
      for (let c = 0; c < count; c++) {
        const log = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.17, 1.85, 8),
          this.darkTimberMaterial
        );
        log.rotation.z = Math.PI / 2;
        log.position.set(
          -2.1,
          0.18 + row * 0.27,
          VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 0.55 + (c - (count - 1) * 0.5) * 0.34
        );
        log.castShadow = true;
        depot.add(log);
      }
    }

    // Exterior resource stockpile #2: Hewn ashlar stone blocks & dark iron ore nuggets
    for (let i = 0; i < 3; i++) {
      const stoneBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.44, 0.58),
        this.stoneMasonryMaterial
      );
      stoneBlock.position.set(
        2.15 + (i % 2) * 0.34,
        0.22 + (i === 2 ? 0.44 : 0),
        VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 0.65 + (i % 2) * 0.25
      );
      stoneBlock.castShadow = true;
      depot.add(stoneBlock);
    }

    const oreMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x5c6678,
        roughness: 0.45,
        metalness: 0.62,
      })
    );
    for (let i = 0; i < 4; i++) {
      const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), oreMat);
      ore.position.set(
        1.45 + (i % 2) * 0.32,
        0.18 + (i >= 2 ? 0.2 : 0),
        VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.25 + (i >= 2 ? 0.12 : 0)
      );
      depot.add(ore);
    }

    // Exterior resource stockpile #3: Grain sacks, supply crates & banded oak barrels
    const sackMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xd8bd8a, roughness: 0.9 })
    );
    for (const [sx, sz] of [
      [-1.15, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.35],
      [-0.72, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.5],
      [-0.95, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.05],
    ]) {
      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 8), sackMat);
      sack.position.set(sx, 0.36, sz);
      sack.castShadow = true;
      depot.add(sack);
    }

    const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.78), this.woodPlankMaterial);
    crateA.position.set(2.5, 0.34, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.55);
    crateA.rotation.y = 0.22;
    crateA.castShadow = true;
    depot.add(crateA);

    const barrelW = this.createBandedOakBarrel(false);
    barrelW.position.set(-2.6, 0, VILLAGE_WAREHOUSE_DEF.depth * 0.5 + 1.55);
    depot.add(barrelW);

    whGroup.add(depot);
    root.add(whGroup);

    // 2. Constructible Oakridge Craft Workshop (hidden until World Owner approves & Garrick finishes)
    const workshopRoot = new THREE.Group();
    workshopRoot.name = 'OakridgeWorkshopBuilding';
    const wsBuilt = this.createBuildingMesh(VILLAGE_WORKSHOP_DEF, 4, false);
    // Add an exterior craftsman workbench + wooden tool rack so the workshop feels distinct
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.88, 0.8), this.woodPlankMaterial);
    bench.position.set(0, 0.44, VILLAGE_WORKSHOP_DEF.depth * 0.5 + 1.15);
    bench.castShadow = true;
    wsBuilt.mesh.add(bench);
    const anvilTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.32, 0.38),
      this.materials.forgedIron
    );
    anvilTop.position.set(0.65, 1.04, VILLAGE_WORKSHOP_DEF.depth * 0.5 + 1.15);
    wsBuilt.mesh.add(anvilTop);
    wsBuilt.mesh.visible = false;
    workshopRoot.add(wsBuilt.mesh);
    this.workshopEntry = { group: wsBuilt.mesh, collider: wsBuilt.collider };
    root.add(workshopRoot);

    // 3. Constructible Warehouse Storage Annex (hidden until World Owner approves & Garrick finishes)
    const annexRoot = new THREE.Group();
    annexRoot.name = 'OakridgeStorageAnnex';
    const annexBuilt = this.createBuildingMesh(VILLAGE_STORAGE_ANNEX_DEF, 5, false);
    for (const [bx, bz] of [
      [-1.4, VILLAGE_STORAGE_ANNEX_DEF.depth * 0.5 + 1.15],
      [1.4, VILLAGE_STORAGE_ANNEX_DEF.depth * 0.5 + 1.15],
    ]) {
      const b = this.createBandedOakBarrel(false);
      b.position.set(bx, 0, bz);
      annexBuilt.mesh.add(b);
    }
    annexBuilt.mesh.visible = false;
    annexRoot.add(annexBuilt.mesh);
    this.storageAnnexEntry = { group: annexBuilt.mesh, collider: annexBuilt.collider };
    root.add(annexRoot);

    // 4. Construction scaffolds for Workshop & Storage Annex while Garrick is actively building
    const econScaffolds = new THREE.Group();
    econScaffolds.name = 'OakridgeEconomicScaffolds';
    this.workshopScaffold = this.createConstructionScaffold(VILLAGE_WORKSHOP_DEF);
    this.storageAnnexScaffold = this.createConstructionScaffold(VILLAGE_STORAGE_ANNEX_DEF);
    econScaffolds.add(this.workshopScaffold, this.storageAnnexScaffold);
    root.add(econScaffolds);
  }

  private createConstructionScaffold(def: VillageBuildingDef): THREE.Group {
    const site = new THREE.Group();
    site.position.set(def.x, 0, def.z);
    site.rotation.y = def.rotationY;
    site.visible = false;

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.4, 0.42, def.depth + 0.4),
      this.stoneMasonryMaterial
    );
    base.position.y = 0.21;
    base.receiveShadow = true;
    site.add(base);

    const halfW = def.width * 0.46;
    const halfD = def.depth * 0.46;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 3.5, 0.24),
          this.woodPlankMaterial
        );
        post.position.set(sx * halfW, 1.75, sz * halfD);
        post.castShadow = true;
        site.add(post);
      }
    }

    for (const sz of [-halfD, halfD]) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(def.width * 0.96, 0.2, 0.22),
        this.woodPlankMaterial
      );
      beam.position.set(0, 3.25, sz);
      site.add(beam);
    }

    const workLantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.32),
      this.lanternGlowMaterial
    );
    workLantern.position.set(halfW, 1.85, halfD + 0.25);
    site.add(workLantern);

    return site;
  }

  private buildExpansionCottages(root: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'OakridgeExpansionHouses';

    VILLAGE_EXPANSION_PLOTS.forEach((plot, idx) => {
      const built = this.createBuildingMesh(plot, idx + 10, false);
      built.mesh.visible = false;
      group.add(built.mesh);
      this.expansionHouses.push({
        group: built.mesh,
        collider: built.collider,
      });
    });

    root.add(group);
  }

  /**
   * Phase 6 visible 3D civilization work props:
   * - Active timber construction scaffolding on expansion plots while Garrick builds
   * - Harvest abundance grain sacks & fruit crates when farmers boost food production
   * - Festive market banners & golden garlands when merchants host a Trade Fair
   */
  private buildPhase6LivingWorkProps(root: THREE.Group): void {
    // 1. Timber framing scaffolds for each of the 5 expansion plots (hidden unless actively being built)
    const scaffoldRoot = new THREE.Group();
    scaffoldRoot.name = 'OakridgeConstructionScaffolds';
    this.constructionScaffolds.length = 0;

    for (const plot of VILLAGE_EXPANSION_PLOTS) {
      const site = new THREE.Group();
      site.position.set(plot.x, 0, plot.z);
      site.rotation.y = plot.rotationY;
      site.visible = false;

      // Stone foundation footprint being laid
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(plot.width + 0.4, 0.42, plot.depth + 0.4),
        this.stoneMasonryMaterial
      );
      base.position.y = 0.21;
      base.receiveShadow = true;
      site.add(base);

      // Four vertical corner timber framing posts
      const halfW = plot.width * 0.46;
      const halfD = plot.depth * 0.46;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 3.6, 0.24),
            this.woodPlankMaterial
          );
          post.position.set(sx * halfW, 1.8, sz * halfD);
          post.castShadow = true;
          site.add(post);
        }
      }

      // Upper framing tie-beams & diagonal scaffold bracing
      for (const sz of [-halfD, halfD]) {
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(plot.width * 0.96, 0.2, 0.22),
          this.woodPlankMaterial
        );
        beam.position.set(0, 3.35, sz);
        site.add(beam);
      }
      for (const sx of [-halfW, halfW]) {
        const sideBeam = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.2, plot.depth * 0.96),
          this.woodPlankMaterial
        );
        sideBeam.position.set(sx, 3.35, 0);
        site.add(sideBeam);
      }

      // Stacked lumber planks & work lantern beside the site
      for (let i = 0; i < 3; i++) {
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.14, 0.36),
          this.woodPlankMaterial
        );
        plank.position.set(-0.6, 0.5 + i * 0.16, halfD + 0.55);
        plank.rotation.y = 0.08 * (i - 1);
        site.add(plank);
      }
      const workLantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.38, 0.32),
        this.lanternGlowMaterial
      );
      workLantern.position.set(halfW, 1.85, halfD + 0.25);
      site.add(workLantern);

      scaffoldRoot.add(site);
      this.constructionScaffolds.push(site);
    }
    root.add(scaffoldRoot);

    // 2. Harvest abundance props (overflowing grain sacks & apple/pumpkin crates near garden & market)
    const harvestGroup = new THREE.Group();
    harvestGroup.name = 'HarvestAbundanceProps';
    harvestGroup.visible = false;
    const sackMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xd8bd8a, roughness: 0.9 })
    );
    const fruitMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.55 })
    );
    const spots = [
      { x: -13.2, z: 25.0 },
      { x: -10.8, z: 25.6 },
      { x: -15.4, z: -0.6 },
      { x: -15.8, z: 2.2 },
    ];
    for (const s of spots) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.64, 0.72),
        this.woodPlankMaterial
      );
      crate.position.set(s.x, 0.32, s.z);
      crate.castShadow = true;
      harvestGroup.add(crate);

      const produce = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), fruitMat);
      produce.scale.set(1.2, 0.65, 1.0);
      produce.position.set(s.x, 0.68, s.z);
      harvestGroup.add(produce);

      const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.72, 8), sackMat);
      sack.position.set(s.x + 0.72, 0.36, s.z + 0.18);
      sack.castShadow = true;
      harvestGroup.add(sack);
    }
    this.harvestBoostGroup = harvestGroup;
    root.add(harvestGroup);

    // 3. Festive Trade Event banners & hanging lanterns in Marketplace + Town Square
    const tradeGroup = new THREE.Group();
    tradeGroup.name = 'TradeEventFestivalProps';
    tradeGroup.visible = false;
    const goldBannerMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x92400e,
        emissiveIntensity: 0.35,
        roughness: 0.62,
      })
    );
    const crimsonBannerMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc82d35,
        emissive: 0x6b141b,
        emissiveIntensity: 0.25,
        roughness: 0.65,
      })
    );
    const poles = [
      { x: -13.5, z: -4.2, gold: true },
      { x: -13.5, z: 5.4, gold: false },
      { x: -5.6, z: 2.0, gold: true },
      { x: 5.6, z: 2.0, gold: false },
    ];
    for (const p of poles) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4.1, 7),
        this.darkTimberMaterial
      );
      pole.position.set(p.x, 2.05, p.z);
      pole.castShadow = true;
      tradeGroup.add(pole);

      const pennant = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 1.35, 0.06),
        p.gold ? goldBannerMat : crimsonBannerMat
      );
      pennant.position.set(p.x + 0.52, 3.15, p.z);
      tradeGroup.add(pennant);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        this.lanternGlowMaterial
      );
      orb.position.set(p.x, 4.18, p.z);
      tradeGroup.add(orb);
    }
    this.tradeEventGroup = tradeGroup;
    root.add(tradeGroup);
  }

  private createBuildingMesh(
    def: VillageBuildingDef,
    variantIndex: number,
    isHeroTavern = false
  ): {
    mesh: THREE.Group;
    collider: BoxCollider;
  } {
    const bGroup = new THREE.Group();
    bGroup.name = def.id;
    bGroup.position.set(def.x, 0, def.z);
    bGroup.rotation.y = def.rotationY;

    const useStoneWall = def.style === 'commander_hq' || isHeroTavern || variantIndex % 3 === 1;
    const wallMat = useStoneWall
      ? this.stoneMasonryMaterial
      : this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: def.wallTint,
            map: this.textures.plasterTimber ?? null,
            bumpMap: this.textures.plasterTimberBump ?? null,
            bumpScale: 0.16,
            roughness: 0.84,
            metalness: 0.03,
          })
        );

    const terracottaPalette = [0xa8433b, 0x9b3e3e, 0x8e4838, 0x455874];
    const chosenRoofColor =
      def.style === 'house'
        ? terracottaPalette[variantIndex % terracottaPalette.length]
        : def.roofColor;

    const roofMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: chosenRoofColor,
        map: this.textures.roofShingle ?? null,
        bumpMap: this.textures.roofShingleBump ?? null,
        bumpScale: 0.24,
        roughness: 0.68,
        metalness: 0.06,
      })
    );
    this.roofMaterials.push(roofMat);
    this.baseRoofColors.push(roofMat.color.clone());

    // Chunky mossy ashlar stone foundation plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.62, 0.86, def.depth + 0.62),
      this.stoneMasonryMaterial
    );
    plinth.position.y = 0.43;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    // Main wall body
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(def.width, def.wallHeight, def.depth),
      wallMat
    );
    walls.position.y = 0.8 + def.wallHeight * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    bGroup.add(walls);

    // 3D Protruding Alternating Corner Stone Quoins (signature chunky detail from screenshot!)
    const quoinCourses = Math.max(4, Math.floor(def.wallHeight / 0.72));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let q = 0; q < quoinCourses; q++) {
          const isWideX = q % 2 === 0;
          const qW = isWideX ? 0.54 : 0.36;
          const qD = isWideX ? 0.36 : 0.54;
          const quoin = new THREE.Mesh(
            new THREE.BoxGeometry(qW, 0.52, qD),
            this.copingStoneMaterial
          );
          quoin.position.set(
            sx * (def.width * 0.5 - qW * 0.32),
            1.12 + q * 0.68,
            sz * (def.depth * 0.5 - qD * 0.32)
          );
          quoin.castShadow = true;
          bGroup.add(quoin);
        }
      }
    }

    // Horizontal dark timber mid-belt molding
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.3, 0.24, def.depth + 0.3),
      this.darkTimberMaterial
    );
    fascia.position.y = 0.8 + def.wallHeight * 0.56;
    bGroup.add(fascia);

    // Signature Architecture by Role
    if (def.style === 'commander_hq') {
      const parapetY = 0.8 + def.wallHeight + 0.45;
      const capRoof = new THREE.Mesh(
        new THREE.BoxGeometry(def.width + 0.4, 0.48, def.depth + 0.4),
        this.copingStoneMaterial
      );
      capRoof.position.y = 0.8 + def.wallHeight + 0.14;
      capRoof.castShadow = true;
      bGroup.add(capRoof);

      const merlonGeo = new THREE.BoxGeometry(1.15, 0.9, 0.68);
      for (let i = -2; i <= 2; i++) {
        for (const sz of [-1, 1]) {
          const m = new THREE.Mesh(merlonGeo, this.stoneMasonryMaterial);
          m.position.set(i * 2.15, parapetY, sz * (def.depth * 0.5 - 0.1));
          m.castShadow = true;
          bGroup.add(m);
        }
      }

      // 4 chunky stone watch turrets with terracotta shingled spires
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const turret = new THREE.Mesh(
            new THREE.CylinderGeometry(1.18, 1.3, def.wallHeight + 2.4, 10),
            this.stoneMasonryMaterial
          );
          turret.position.set(
            sx * (def.width * 0.5 + 0.14),
            (def.wallHeight + 2.4) * 0.5,
            sz * (def.depth * 0.5 + 0.14)
          );
          turret.castShadow = true;
          bGroup.add(turret);

          const spire = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.4, 8), roofMat);
          spire.position.set(
            sx * (def.width * 0.5 + 0.14),
            def.wallHeight + 3.45,
            sz * (def.depth * 0.5 + 0.14)
          );
          spire.castShadow = true;
          bGroup.add(spire);
        }
      }

      const bannerMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0xb91c26, roughness: 0.68 })
      );
      for (const sx of [-2.5, 2.5]) {
        const banner = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 0.08), bannerMat);
        banner.position.set(sx, 3.85, def.depth * 0.5 + 0.22);
        bGroup.add(banner);
      }

      for (const sx of [-2.9, 2.9]) {
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.3, 1.15, 8),
          this.materials.forgedIron
        );
        stand.position.set(sx, 0.58, def.depth * 0.5 + 1.55);
        stand.castShadow = true;
        bGroup.add(stand);

        const fire = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.68, 6),
          this.stormFlameMaterial
        );
        fire.position.set(sx, 1.44, def.depth * 0.5 + 1.55);
        bGroup.add(fire);
      }
    } else if (def.style === 'town_hall') {
      // Cozy Storybook Grand Town Hall with Chunky Mansard Roof, Dormers & Glowing Bell Belfry
      const roofBaseY = 0.8 + def.wallHeight;
      const mansard = this.createMansardTerracottaRoof(def.width, def.depth, 4.1, roofMat);
      mansard.position.y = roofBaseY;
      bGroup.add(mansard);

      // Twin curved dormers projecting from Town Hall front roof
      for (const dx of [-3.4, 3.4]) {
        const dormer = this.createBarrelRoofDormer(roofMat);
        dormer.position.set(dx, roofBaseY + 1.35, def.depth * 0.34);
        bGroup.add(dormer);
      }

      // Central Glowing Civic Bell Tower Belfry rising above the mansard ridge
      const belfryY = roofBaseY + 3.8;
      const belfryBase = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 3.2, 4.4),
        this.stoneMasonryMaterial
      );
      belfryBase.position.y = belfryY + 1.4;
      belfryBase.castShadow = true;
      bGroup.add(belfryBase);

      for (let side = 0; side < 4; side++) {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(1.55, 1.95, 0.16),
          this.windowGlowMaterial
        );
        const ang = (side * Math.PI) / 2;
        win.position.set(Math.sin(ang) * 2.24, belfryY + 1.45, Math.cos(ang) * 2.24);
        win.rotation.y = ang;
        bGroup.add(win);
      }

      const belfryCap = new THREE.Mesh(new THREE.ConeGeometry(3.5, 3.1, 4), roofMat);
      belfryCap.rotation.y = Math.PI / 4;
      belfryCap.position.y = belfryY + 4.55;
      belfryCap.castShadow = true;
      bGroup.add(belfryCap);

      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.14, 1.8, 8),
        this.materials.antiqueBrass
      );
      spire.position.y = belfryY + 6.7;
      bGroup.add(spire);

      // Carved stone entrance stairs & portico flanking Mayor Aldric
      for (let s = 0; s < 3; s++) {
        const step = new THREE.Mesh(
          new THREE.BoxGeometry(6.8 - s * 0.4, 0.22, 0.72),
          this.copingStoneMaterial
        );
        step.position.set(0, 0.11 + s * 0.22, def.depth * 0.5 + 2.35 - s * 0.62);
        step.receiveShadow = true;
        bGroup.add(step);
      }

      for (const px of [-2.8, -1.25, 1.25, 2.8]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 4.4, 10),
          this.copingStoneMaterial
        );
        col.position.set(px, 2.55, def.depth * 0.5 + 1.75);
        col.castShadow = true;
        bGroup.add(col);
      }

      const porticoRoof = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 0.52, 2.9),
        this.copingStoneMaterial
      );
      porticoRoof.position.set(0, 4.95, def.depth * 0.5 + 1.3);
      porticoRoof.castShadow = true;
      bGroup.add(porticoRoof);

      // Hanging iron lanterns & glowing coral/gold blossom urns flanking Town Hall steps
      for (const lx of [-2.8, 2.8]) {
        const lantern = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.54, 0.42),
          this.lanternGlowMaterial
        );
        lantern.position.set(lx, 3.9, def.depth * 0.5 + 2.15);
        bGroup.add(lantern);
      }
      for (const ux of [-3.9, 3.9]) {
        const urn = this.createOrnateFlowerUrn(ux < 0);
        urn.position.set(ux, 0, def.depth * 0.5 + 2.15);
        bGroup.add(urn);
      }

      const mayorBannerMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0x1e3f73, roughness: 0.68 })
      );
      for (const bx of [-4.6, 4.6]) {
        const banner = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.85, 0.08), mayorBannerMat);
        banner.position.set(bx, 4.2, def.depth * 0.5 + 0.2);
        bGroup.add(banner);
      }

      // Warm golden entrance glow pool over Mayor Aldric's plaza
      const mayorPool = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.5), this.lampPoolMaterial);
      mayorPool.rotation.x = -Math.PI / 2;
      mayorPool.position.set(0, 0.07, def.depth * 0.5 + 3.4);
      bGroup.add(mayorPool);
    } else {
      // COZY STORYBOOK TAVERNS, SHOPS & COTTAGES (Exact screenshot architecture!)
      const roofBaseY = 0.8 + def.wallHeight;
      const mansard = this.createMansardTerracottaRoof(def.width, def.depth, def.roofHeight, roofMat);
      mansard.position.y = roofBaseY;
      bGroup.add(mansard);

      // Chunky mossy ashlar stone chimney rising along side wall
      const chimX = -def.width * 0.5 - 0.12;
      const chimH = def.wallHeight + def.roofHeight + 1.35;
      const chimney = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, chimH, 1.24),
        this.stoneMasonryMaterial
      );
      chimney.position.set(chimX, chimH * 0.5 + 0.2, -def.depth * 0.14);
      chimney.castShadow = true;
      bGroup.add(chimney);

      const chimCrown = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.26, 1.48),
        this.copingStoneMaterial
      );
      chimCrown.position.set(chimX, chimH + 0.28, -def.depth * 0.14);
      bGroup.add(chimCrown);

      // Curved barrel-vaulted roof dormer projecting from roof slope (screenshot hero detail!)
      const dormer = this.createBarrelRoofDormer(roofMat);
      dormer.position.set(0, roofBaseY + def.roofHeight * 0.34, def.depth * 0.32);
      bGroup.add(dormer);

      // 3D Sculpted Wavy Striped Awning Canopy!
      const awningW = Math.min(def.width - 0.8, 5.2);
      const redStriped = !isHeroTavern && variantIndex % 2 === 0;
      const awning = this.createWavyStripedAwning(awningW, 1.68, redStriped);
      awning.position.set(0, 0.8 + def.wallHeight * 0.64, def.depth * 0.5 + 0.82);
      awning.rotation.x = 0.28;
      bGroup.add(awning);

      // Hanging wrought-iron bell wall sconces right above the awning (exact screenshot detail!)
      for (const sx of [-awningW * 0.34, awningW * 0.34]) {
        const sconce = this.createIronBellSconce();
        sconce.position.set(sx, 0.8 + def.wallHeight * 0.82, def.depth * 0.5 + 0.14);
        bGroup.add(sconce);
      }

      // Glowing vertical tavern/shop corner sign on hero tavern & alternating shopfronts!
      if (isHeroTavern || variantIndex % 2 === 1) {
        const signBoard = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 1.85, 0.18),
          this.signGlowMaterial
        );
        signBoard.position.set(
          def.width * 0.5 + 0.34,
          0.8 + def.wallHeight * 0.78,
          def.depth * 0.5 - 0.15
        );
        signBoard.rotation.y = 0.3;
        bGroup.add(signBoard);
      }

      // Cozy street-front props tucked cleanly along shop plinth
      const barrel = this.createBandedOakBarrel(true);
      barrel.position.set(def.width * 0.32, 0, def.depth * 0.5 + 0.72);
      bGroup.add(barrel);

      const stool = this.createWoodenTavernStool();
      stool.position.set(def.width * 0.16, 0, def.depth * 0.5 + 0.85);
      bGroup.add(stool);

      const chalkboard = this.createChalkboardAFrame();
      chalkboard.position.set(-def.width * 0.35, 0, def.depth * 0.5 + 0.88);
      chalkboard.rotation.y = 0.26;
      bGroup.add(chalkboard);

      const patioTree = this.createPottedPatioTree(0.86);
      patioTree.position.set(-def.width * 0.44, 0, def.depth * 0.5 + 0.42);
      bGroup.add(patioTree);

      // Warm golden light spill pool in front of tavern/shopfront windows!
      const frontPool = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 4.2), this.lampPoolMaterial);
      frontPool.rotation.x = -Math.PI / 2;
      frontPool.position.set(0, 0.055, def.depth * 0.5 + 1.65);
      bGroup.add(frontPool);

      // Cascading green ivy clinging along the side wall & chimney
      for (let iv = 0; iv < 5; iv++) {
        const leaf = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.35 + (iv % 2) * 0.08, 1),
          iv % 2 === 0 ? this.ivyDarkMat : this.ivyLightMat
        );
        leaf.position.set(
          -def.width * 0.5 - 0.12,
          0.8 + def.wallHeight - 0.18 - iv * 0.62,
          def.depth * 0.3 - iv * 0.26
        );
        bGroup.add(leaf);
      }
    }

    // Warm timber entrance doorway with glowing leaded transom pane
    const doorW = def.style === 'town_hall' ? 2.5 : 1.5;
    const doorH = def.style === 'town_hall' ? 3.3 : 2.3;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, doorH, 0.24),
      this.darkTimberMaterial
    );
    door.position.set(0, 0.8 + doorH * 0.5, def.depth * 0.5 + 0.06);
    bGroup.add(door);

    const doorGlass = new THREE.Mesh(
      new THREE.BoxGeometry(doorW * 0.62, doorH * 0.44, 0.08),
      this.windowGlowMaterial
    );
    doorGlass.position.set(0, 0.8 + doorH * 0.66, def.depth * 0.5 + 0.16);
    bGroup.add(doorGlass);

    // Glowing diamond-mullion windows + open 3D wooden louver shutters + flower boxes
    const winOffsets =
      def.width >= 11 ? [-def.width * 0.34, def.width * 0.34] : [-def.width * 0.3, def.width * 0.3];
    const bloomMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: variantIndex % 2 === 0 ? 0xff6b9d : 0xfacc15,
        emissive: variantIndex % 2 === 0 ? 0x6b1433 : 0x5c3c05,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      })
    );

    for (const wx of winOffsets) {
      const winY = 0.8 + def.wallHeight * 0.42;
      const winFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.36, 1.44, 0.18),
        this.darkTimberMaterial
      );
      winFrame.position.set(wx, winY, def.depth * 0.5 + 0.04);
      bGroup.add(winFrame);

      const win = new THREE.Mesh(
        new THREE.BoxGeometry(1.16, 1.24, 0.12),
        this.windowGlowMaterial
      );
      win.position.set(wx, winY, def.depth * 0.5 + 0.11);
      bGroup.add(win);

      // Angled open wooden louver shutters
      for (const sSide of [-0.78, 0.78]) {
        const shutter = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 1.32, 0.08),
          this.woodPlankMaterial
        );
        shutter.position.set(wx + sSide, winY, def.depth * 0.5 + 0.16);
        shutter.rotation.y = sSide < 0 ? 0.25 : -0.25;
        bGroup.add(shutter);
      }

      if (def.style === 'house' || def.style === 'town_hall') {
        const sillBox = new THREE.Mesh(
          new THREE.BoxGeometry(1.38, 0.24, 0.36),
          this.darkTimberMaterial
        );
        sillBox.position.set(wx, winY - 0.78, def.depth * 0.5 + 0.22);
        bGroup.add(sillBox);

        const greenery = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.26), this.ivyLightMat);
        greenery.position.set(wx, winY - 0.6, def.depth * 0.5 + 0.22);
        bGroup.add(greenery);

        for (const fx of [-0.36, 0, 0.36]) {
          const blossom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 0), bloomMat);
          blossom.position.set(wx + fx, winY - 0.45, def.depth * 0.5 + 0.24);
          bGroup.add(blossom);
        }
      }
    }

    // World-aligned bounding box collider
    const cosR = Math.abs(Math.cos(def.rotationY));
    const sinR = Math.abs(Math.sin(def.rotationY));
    const halfX = (def.width * cosR + def.depth * sinR) * 0.5 + 0.35;
    const halfZ = (def.width * sinR + def.depth * cosR) * 0.5 + 0.35;

    return {
      mesh: bGroup,
      collider: {
        minX: def.x - halfX,
        maxX: def.x + halfX,
        minZ: def.z - halfZ,
        maxZ: def.z + halfZ,
      },
    };
  }

  /**
   * Curved barrel-vaulted terracotta roof dormer (direct match to screenshot's tavern roof!).
   */
  private createBarrelRoofDormer(roofMat: THREE.MeshStandardMaterial): THREE.Group {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 1.35), this.stoneMasonryMaterial);
    box.castShadow = true;
    g.add(box);

    const barrelTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 1.52, 10, 1, false, 0, Math.PI),
      roofMat
    );
    barrelTop.rotation.z = Math.PI / 2;
    barrelTop.rotation.x = Math.PI / 2;
    barrelTop.position.set(0, 0.54, 0.05);
    barrelTop.scale.set(1.0, 0.68, 1.0);
    barrelTop.castShadow = true;
    g.add(barrelTop);

    const win = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.72, 0.14),
      this.windowGlowMaterial
    );
    win.position.set(0, 0.02, 0.68);
    g.add(win);

    return g;
  }

  /**
   * Hanging wrought-iron bell-shaped wall sconce with glowing amber bulb underneath.
   */
  private createIronBellSconce(): THREE.Group {
    const g = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.48), this.materials.forgedIron);
    arm.position.set(0, 0.1, 0.22);
    g.add(arm);

    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.28, 0.3, 10),
      this.materials.forgedIron
    );
    shade.position.set(0, -0.06, 0.42);
    g.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.lanternGlowMaterial);
    bulb.position.set(0, -0.22, 0.42);
    g.add(bulb);

    return g;
  }

  private buildMarketplace(root: THREE.Group, boxes: BoxCollider[]): void {
    const market = new THREE.Group();
    market.name = 'OakridgeMarketplace';

    const stallConfigs = [
      { x: -23.5, z: -4.2, rotY: Math.PI / 2, redStriped: true },
      { x: -23.5, z: 2.2, rotY: Math.PI / 2, redStriped: false },
      { x: -16.8, z: -5.8, rotY: 0, redStriped: true },
    ];

    for (const s of stallConfigs) {
      this.addMarketStall(market, s.x, s.z, s.rotY, s.redStriped, true);
      boxes.push({
        minX: s.x - 1.9,
        maxX: s.x + 1.9,
        minZ: s.z - 1.3,
        maxZ: s.z + 1.3,
      });
    }

    // Dynamic World Owner upgradeable marketplace expansion group
    const upgradeGroup = new THREE.Group();
    upgradeGroup.name = 'MarketplaceUpgradeProps';
    upgradeGroup.visible = false;

    this.addMarketStall(upgradeGroup, -15.5, 4.4, Math.PI, false, false);
    this.addMarketStall(upgradeGroup, -22.5, -8.5, 0.25, true, false);

    const festiveBannerColors = [0xf59e0b, 0xef4444, 0x3b82f6, 0x10b981];
    for (let i = 0; i < 4; i++) {
      const px = -24.5 + i * 3.4;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6),
        this.darkTimberMaterial
      );
      pole.position.set(px, 1.8, -8.2);
      upgradeGroup.add(pole);

      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.42, 0.32),
        this.lanternGlowMaterial
      );
      lantern.position.set(px, 3.55, -8.2);
      upgradeGroup.add(lantern);

      const pennant = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.45, 0.06),
        this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: festiveBannerColors[i % festiveBannerColors.length],
            roughness: 0.7,
          })
        )
      );
      pennant.position.set(px, 3.0, -8.0);
      upgradeGroup.add(pennant);
    }

    for (const [cx, cz] of [
      [-19.5, -1.0],
      [-18.2, -1.6],
      [-20.8, 4.2],
    ]) {
      const barrel = this.createBandedOakBarrel(false);
      barrel.position.set(cx, 0, cz);
      upgradeGroup.add(barrel);
    }

    this.marketplaceUpgradeGroup = upgradeGroup;
    market.add(upgradeGroup);
    root.add(market);
  }

  /**
   * Iconic glowing fruit & berry market stall with 3D wavy striped canopy, blazing warm under-canopy glow,
   * overflowing golden oranges & crimson berries, chalkboard A-frame & potted patio tree!
   */
  private addMarketStall(
    parent: THREE.Group,
    x: number,
    z: number,
    rotY: number,
    redStriped: boolean,
    withPatioTree: boolean
  ): void {
    const stall = new THREE.Group();
    stall.position.set(x, 0, z);
    stall.rotation.y = rotY;

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 1.02, 1.48),
      this.woodPlankMaterial
    );
    counter.position.y = 0.51;
    counter.castShadow = true;
    counter.receiveShadow = true;
    stall.add(counter);

    for (const px of [-1.58, 1.58]) {
      for (const pz of [-0.58, 0.58]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.09, 2.78, 6),
          this.darkTimberMaterial
        );
        post.position.set(px, 1.39, pz);
        stall.add(post);
      }
    }

    // 3D Sculpted Wavy Striped Canopy Roof!
    const canopy = this.createWavyStripedAwning(3.95, 2.38, redStriped);
    canopy.position.set(0, 2.82, 0.14);
    canopy.rotation.x = 0.2;
    stall.add(canopy);

    // Warm blazing under-canopy light strip making the fruit crates glow vividly!
    const fruitGoldMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffcf40,
        emissive: 0xc26e0c,
        emissiveIntensity: 0.95,
        roughness: 0.36,
      })
    );
    const fruitRedMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf23847,
        emissive: 0x9c1824,
        emissiveIntensity: 0.85,
        roughness: 0.38,
      })
    );
    const produceGreenMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x74c746,
        emissive: 0x265214,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      })
    );

    const trays = [
      { tx: -1.0, mat: fruitGoldMat },
      { tx: 0.0, mat: fruitRedMat },
      { tx: 1.0, mat: produceGreenMat },
    ];
    for (const tray of trays) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.24, 0.78),
        this.darkTimberMaterial
      );
      crate.position.set(tray.tx, 1.14, 0.08);
      crate.rotation.x = 0.2;
      stall.add(crate);

      for (let f = 0; f < 6; f++) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), tray.mat);
        fruit.position.set(
          tray.tx + ((f % 3) - 1) * 0.22,
          1.31 + (f >= 3 ? 0.11 : 0),
          0.02 + (f >= 3 ? -0.1 : 0.14)
        );
        stall.add(fruit);
      }
    }

    // Glowing stall header bulbs + bright golden cobblestone light pool in front
    for (const lx of [-1.15, 0, 1.15]) {
      const stallLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        this.lanternGlowMaterial
      );
      stallLight.position.set(lx, 2.48, 0.72);
      stall.add(stallLight);
    }

    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 4.8), this.lampPoolMaterial);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.055, 1.15);
    stall.add(pool);

    // Chalkboard A-frame menu standing beside stall
    const board = this.createChalkboardAFrame();
    board.position.set(-2.22, 0, 0.65);
    board.rotation.y = 0.35;
    stall.add(board);

    if (withPatioTree) {
      const tree = this.createPottedPatioTree(0.92);
      tree.position.set(2.22, 0, -0.15);
      stall.add(tree);
    }

    parent.add(stall);
  }

  private buildBlacksmithArea(root: THREE.Group, circles: CircleCollider[]): void {
    const g = new THREE.Group();
    g.name = 'IronhearthBlacksmithProps';
    g.position.set(-18.2, 0, 18.0);

    const hearth = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.3, 1.7),
      this.stoneMasonryMaterial
    );
    hearth.position.set(-1.0, 0.65, -2.2);
    hearth.castShadow = true;
    g.add(hearth);

    const coals = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.24, 0.9),
      this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0xff6b2b,
          emissive: 0xff4500,
          emissiveIntensity: 2.0,
          roughness: 0.35,
        })
      )
    );
    coals.position.set(-1.0, 1.34, -2.2);
    g.add(coals);

    const anvil = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.72, 0.48),
      this.materials.forgedIron
    );
    anvil.position.set(0.8, 0.36, 0.2);
    anvil.castShadow = true;
    g.add(anvil);

    const trough = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.62, 0.7),
      this.woodPlankMaterial
    );
    trough.position.set(1.2, 0.31, -1.7);
    g.add(trough);

    circles.push(
      { x: -19.2, z: 15.8, radius: 1.35 },
      { x: -17.4, z: 18.2, radius: 0.72 }
    );
    root.add(g);
  }

  private buildGatheringHearth(root: THREE.Group, circles: CircleCollider[]): void {
    const g = new THREE.Group();
    g.name = 'EastGatheringHearth';
    g.position.set(17.5, 0, 18.2);

    const wellWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.3, 1.0, 12),
      this.stoneMasonryMaterial
    );
    wellWall.position.y = 0.5;
    wellWall.castShadow = true;
    g.add(wellWall);

    const wellWater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.08, 12),
      this.waterMaterial
    );
    wellWater.position.y = 0.75;
    g.add(wellWater);

    for (const sx of [-0.95, 0.95]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.09, 2.25, 6),
        this.darkTimberMaterial
      );
      post.position.set(sx, 1.7, 0);
      g.add(post);
    }

    const roofMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xa8433b,
        map: this.textures.roofShingle ?? null,
        bumpMap: this.textures.roofShingleBump ?? null,
        bumpScale: 0.2,
        roughness: 0.72,
      })
    );
    this.roofMaterials.push(roofMat);
    this.baseRoofColors.push(new THREE.Color(0xa8433b));

    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.78, 1.18, 4), roofMat);
    wellRoof.rotation.y = Math.PI / 4;
    wellRoof.position.y = 3.25;
    wellRoof.castShadow = true;
    g.add(wellRoof);

    circles.push({ x: 17.5, z: 18.2, radius: 1.4 });
    root.add(g);
  }

  private buildGatesAndPerimeter(root: THREE.Group, boxes: BoxCollider[]): void {
    const perim = new THREE.Group();
    perim.name = 'VillageGatesAndStonePerimeter';

    const buildGateArch = (z: number, bannerColor: number) => {
      const g = new THREE.Group();
      g.position.set(0, 0, z);
      for (const sx of [-3.6, 3.6]) {
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(2.0, 5.4, 2.0),
          this.stoneMasonryMaterial
        );
        tower.position.set(sx, 2.7, 0);
        tower.castShadow = true;
        tower.receiveShadow = true;
        g.add(tower);

        const cornice = new THREE.Mesh(
          new THREE.CylinderGeometry(1.42, 1.3, 0.32, 10),
          this.copingStoneMaterial
        );
        cornice.position.set(sx, 5.92, 0);
        g.add(cornice);

        // Weathered verdigris copper dome (storybook green-roofed gatehouse)
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
          this.verdigrisMat
        );
        dome.position.set(sx, 6.05, 0);
        dome.castShadow = true;
        g.add(dome);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), this.verdigrisMat);
        finial.position.set(sx, 7.4, 0);
        g.add(finial);

        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.62, 6), this.verdigrisMat);
        spire.position.set(sx, 7.78, 0);
        g.add(spire);

        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 0.5, 0.38),
          this.lanternGlowMaterial
        );
        lamp.position.set(sx * 0.72, 3.7, 0.85);
        g.add(lamp);
      }

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(9.0, 0.88, 1.3),
        this.darkTimberMaterial
      );
      lintel.position.set(0, 5.1, 0);
      lintel.castShadow = true;
      g.add(lintel);

      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.95, 0.08),
        this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.7 })
        )
      );
      banner.position.set(0, 4.3, 0.68);
      g.add(banner);
      perim.add(g);
    };

    buildGateArch(42.4, 0x1e3f73);
    buildGateArch(-35.8, 0xb91c26);

    const addStoneHedgeSegment = (x: number, z: number, w: number, d: number) => {
      const stoneWall = new THREE.Mesh(
        new THREE.BoxGeometry(w, 1.38, d),
        this.stoneMasonryMaterial
      );
      stoneWall.position.set(x, 0.69, z);
      stoneWall.castShadow = true;
      stoneWall.receiveShadow = true;
      perim.add(stoneWall);

      const coping = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.16, 0.18, d + 0.16),
        this.copingStoneMaterial
      );
      coping.position.set(x, 1.44, z);
      perim.add(coping);

      const hedge = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.98, 0.82, d * 1.18),
        this.ivyDarkMat
      );
      hedge.position.set(x, 1.82, z);
      hedge.castShadow = true;
      perim.add(hedge);

      boxes.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
      });
    };

    addStoneHedgeSegment(-23.2, 42.4, 38.0, 1.0);
    addStoneHedgeSegment(23.2, 42.4, 38.0, 1.0);
    addStoneHedgeSegment(-23.2, -35.8, 38.0, 1.0);
    addStoneHedgeSegment(23.2, -35.8, 38.0, 1.0);
    addStoneHedgeSegment(-42.5, 3.2, 1.0, 79.0);
    addStoneHedgeSegment(42.5, 3.2, 1.0, 79.0);

    root.add(perim);
  }

  private buildLanternsAndStormWatch(root: THREE.Group, circles: CircleCollider[]): void {
    const group = new THREE.Group();
    group.name = 'VillageLanterns';

    // Warm wrought-iron hex-lantern streetlamps bathing every plaza & approach in golden pools
    const lanternSpots = [
      { x: -4.4, z: 36.2, hasLight: false },
      { x: 4.4, z: 36.2, hasLight: true }, // Welcome gate golden glow right at spawn!
      { x: -4.4, z: 25.4, hasLight: true }, // Approach & Mossy Barrel Tavern glow
      { x: 4.4, z: 25.4, hasLight: false },
      { x: -4.6, z: 15.8, hasLight: false },
      { x: 4.6, z: 15.8, hasLight: true }, // East Fruit Stall & Ivy Terrace golden glow
      { x: -4.8, z: 9.6, hasLight: false },
      { x: 4.8, z: 9.6, hasLight: true }, // Town Square warm dusk pool
      { x: -5.2, z: -4.6, hasLight: false },
      { x: 5.2, z: -4.6, hasLight: false },
      { x: -5.2, z: -10.2, hasLight: true }, // Mayor Aldric & Town Hall forecourt key light
      { x: 5.2, z: -10.2, hasLight: false },
      { x: 11.4, z: -6.2, hasLight: true }, // Commander Lyra & HQ courtyard key light
      { x: 11.4, z: 3.0, hasLight: false },
      { x: -13.6, z: -2.0, hasLight: true }, // Oakridge Marketplace warm dusk light
      { x: -14.2, z: 15.0, hasLight: false },
      { x: 13.8, z: 15.6, hasLight: false },
    ];

    const baseGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.62, 8);
    const poleGeo = new THREE.CylinderGeometry(0.075, 0.115, 3.1, 8);
    const collarGeo = new THREE.CylinderGeometry(0.18, 0.12, 0.2, 8);
    const housingGeo = new THREE.CylinderGeometry(0.25, 0.17, 0.52, 6);
    const capGeo = new THREE.ConeGeometry(0.32, 0.28, 6);
    const poolGeo = new THREE.PlaneGeometry(6.6, 6.6);

    const sparkleCoords: number[] = [];
    const sparklePhases: number[] = [];

    lanternSpots.forEach((l, idx) => {
      const base = new THREE.Mesh(baseGeo, this.materials.forgedIron);
      base.position.set(l.x, 0.31, l.z);
      group.add(base);

      const pole = new THREE.Mesh(poleGeo, this.materials.forgedIron);
      pole.position.set(l.x, 1.95, l.z);
      pole.castShadow = true;
      group.add(pole);

      const collar = new THREE.Mesh(collarGeo, this.materials.forgedIron);
      collar.position.set(l.x, 3.45, l.z);
      group.add(collar);

      // Upright hexagonal glowing amber globe (exact match to screenshot's streetlamps!)
      const housing = new THREE.Mesh(housingGeo, this.lanternGlowMaterial);
      housing.position.set(l.x, 3.76, l.z);
      group.add(housing);

      const cap = new THREE.Mesh(capGeo, this.materials.forgedIron);
      cap.position.set(l.x, 4.12, l.z);
      group.add(cap);

      // Warm golden cobblestone glow pool under EVERY street lamp
      const pool = new THREE.Mesh(poolGeo, this.lampPoolMaterial);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(l.x, 0.058, l.z);
      group.add(pool);

      if (l.hasLight) {
        const pt = new THREE.PointLight(0xffb44c, 16.0, 20.0, 1.45);
        pt.position.set(l.x, 3.7, l.z);
        group.add(pt);
        this.villagePointLights.push(pt);
      }

      // 5 warm golden firefly/ember sparkles orbiting each streetlamp (screenshot signature!)
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + idx * 0.7;
        sparkleCoords.push(
          l.x + Math.cos(a) * (0.48 + (s % 2) * 0.32),
          3.45 + (s % 3) * 0.3,
          l.z + Math.sin(a) * (0.48 + (s % 2) * 0.32)
        );
        sparklePhases.push(idx * 1.3 + s * 1.25);
      }

      circles.push({ x: l.x, z: l.z, radius: 0.26 });
    });

    const sparkleGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    this.lampSparkleBase = new Float32Array(sparkleCoords);
    this.lampSparklePhase = new Float32Array(sparklePhases);
    sparkleGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(sparkleCoords), 3)
    );
    this.lampSparkleMaterial = this.tracker.trackMaterial(
      new THREE.PointsMaterial({
        color: 0xffdf86,
        map: this.tracker.trackTexture(
          createRadialGlowTexture('rgba(255, 246, 214, 1)', 'rgba(255, 196, 102, 0.45)')
        ),
        size: 0.3,
        transparent: true,
        opacity: 0.82,
        alphaTest: 0.01,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.lampSparkles = new THREE.Points(sparkleGeo, this.lampSparkleMaterial);
    this.lampSparkles.frustumCulled = false;
    group.add(this.lampSparkles);

    // Storm Watch Defensive Braziers
    const stormGroup = new THREE.Group();
    stormGroup.name = 'StormWatchBraziers';
    stormGroup.visible = false;

    const stormSpots = [
      { x: -4.2, z: -33.2 },
      { x: 4.2, z: -33.2 },
      { x: -4.2, z: 38.2 },
      { x: 4.2, z: 38.2 },
      { x: -7.5, z: 4.0 },
      { x: 7.5, z: 4.0 },
      { x: 10.2, z: -2.0 },
    ];
    for (const s of stormSpots) {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.32, 1.15, 8),
        this.materials.forgedIron
      );
      bowl.position.set(s.x, 0.58, s.z);
      bowl.castShadow = true;
      stormGroup.add(bowl);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.95, 6),
        this.stormFlameMaterial
      );
      flame.position.set(s.x, 1.55, s.z);
      stormGroup.add(flame);
    }

    this.stormWatchGroup = stormGroup;
    group.add(stormGroup);
    root.add(group);
  }

  /**
   * Builds cohesive storybook foliage matching the reference screenshot (ZERO desert palms!):
   * - Chunky multi-puff fluffy broadleaf shade trees (deep forest lower puffs + warm sunlit olive tops)
   * - Sculpted dark blue-teal tiered conifer/pine trees
   * - Cozy rounded garden shrubs tucking into courtyard corners
   */
  private buildStorybookFoliage(root: THREE.Group, circles: CircleCollider[]): void {
    const broadleafPositions = [
      { x: -7.8, z: 25.0, s: 1.05 },
      { x: 8.2, z: 25.2, s: 1.08 },
      { x: -13.5, z: 23.0, s: 1.12 },
      { x: 13.8, z: 23.2, s: 1.1 },
      { x: -29.5, z: 10.5, s: 1.18 },
      { x: 34.5, z: 4.5, s: 1.14 },
      { x: -35.5, z: -17.5, s: 1.24 },
      { x: 35.5, z: -17.5, s: 1.2 },
      { x: -12.0, z: -22.5, s: 1.06 },
      { x: 12.2, z: -22.5, s: 1.06 },
      { x: -28.5, z: 35.5, s: 1.15 },
      { x: 28.5, z: 35.5, s: 1.16 },
      { x: -37.0, z: 23.5, s: 1.22 },
      { x: 37.0, z: 22.0, s: 1.18 },
      { x: -16.8, z: 9.2, s: 0.96 },
      { x: 23.5, z: 8.5, s: 1.08 },
      { x: -6.8, z: -28.0, s: 1.16 },
      { x: 6.8, z: -28.0, s: 1.16 },
    ];

    const trunkGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.26, 0.42, 2.7, 8));
    trunkGeo.translate(0, 1.35, 0);

    // 4-cluster lush fluffy canopy per tree (deep base + 2 side puffs + sunlit golden-green crown!)
    const basePuffGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(1.75, 2));
    basePuffGeo.scale(1.22, 0.72, 1.18);
    basePuffGeo.translate(0, 3.2, 0);

    const midLeftGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(1.38, 2));
    midLeftGeo.scale(1.12, 0.8, 1.1);
    midLeftGeo.translate(-0.78, 3.68, 0.45);

    const midRightGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(1.35, 2));
    midRightGeo.scale(1.1, 0.82, 1.12);
    midRightGeo.translate(0.75, 3.74, -0.38);

    const crownPuffGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(1.42, 2));
    crownPuffGeo.scale(1.14, 0.74, 1.12);
    crownPuffGeo.translate(0.06, 4.52, 0.08);

    const count = broadleafPositions.length;
    const trunkInst = new THREE.InstancedMesh(trunkGeo, this.darkTimberMaterial, count);
    const baseInst = new THREE.InstancedMesh(basePuffGeo, this.broadleafLowerMat, count);
    const midLInst = new THREE.InstancedMesh(midLeftGeo, this.broadleafMidMat, count);
    const midRInst = new THREE.InstancedMesh(midRightGeo, this.broadleafMidMat, count);
    const crownInst = new THREE.InstancedMesh(crownPuffGeo, this.broadleafTopMat, count);

    const dummy = new THREE.Object3D();
    broadleafPositions.forEach((t, i) => {
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, i * 1.37, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      baseInst.setMatrixAt(i, dummy.matrix);
      midLInst.setMatrixAt(i, dummy.matrix);
      midRInst.setMatrixAt(i, dummy.matrix);
      crownInst.setMatrixAt(i, dummy.matrix);

      circles.push({ x: t.x, z: t.z, radius: 0.46 * t.s });
    });

    for (const inst of [trunkInst, baseInst, midLInst, midRInst, crownInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
    }

    // 2. Iconic Dark Blue-Teal Tiered Conifer Pine Trees (exact match to screenshot top-center!)
    const coniferPositions = [
      { x: -13.8, z: 36.6, s: 1.12 },
      { x: 13.8, z: 36.6, s: 1.16 },
      { x: -7.6, z: -17.5, s: 1.02 },
      { x: 7.6, z: -17.5, s: 1.04 },
      { x: -21.2, z: -12.5, s: 1.15 },
      { x: 21.8, z: -13.5, s: 1.18 },
      { x: -35.8, z: -31.0, s: 1.32 },
      { x: 35.8, z: -31.0, s: 1.3 },
      { x: -27.2, z: 24.5, s: 1.14 },
      { x: 27.2, z: 24.5, s: 1.14 },
      { x: -6.8, z: -32.6, s: 1.18 },
      { x: 6.8, z: -32.6, s: 1.18 },
      { x: 34.5, z: 6.5, s: 1.12 },
      { x: -34.5, z: 14.5, s: 1.2 },
    ];

    const pineTrunkGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 7));
    pineTrunkGeo.translate(0, 1.1, 0);
    const tier1Geo = this.tracker.trackGeometry(new THREE.ConeGeometry(2.15, 2.5, 8));
    tier1Geo.translate(0, 2.7, 0);
    const tier2Geo = this.tracker.trackGeometry(new THREE.ConeGeometry(1.7, 2.35, 8));
    tier2Geo.translate(0, 4.15, 0);
    const tier3Geo = this.tracker.trackGeometry(new THREE.ConeGeometry(1.18, 2.0, 8));
    tier3Geo.translate(0, 5.45, 0);

    const pCount = coniferPositions.length;
    const pTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, this.darkTimberMaterial, pCount);
    const pTier1Inst = new THREE.InstancedMesh(tier1Geo, this.coniferMat, pCount);
    const pTier2Inst = new THREE.InstancedMesh(tier2Geo, this.coniferMat, pCount);
    const pTier3Inst = new THREE.InstancedMesh(tier3Geo, this.coniferMat, pCount);

    coniferPositions.forEach((p, i) => {
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, i * 0.85, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(i, dummy.matrix);
      pTier1Inst.setMatrixAt(i, dummy.matrix);
      pTier2Inst.setMatrixAt(i, dummy.matrix);
      pTier3Inst.setMatrixAt(i, dummy.matrix);
      circles.push({ x: p.x, z: p.z, radius: 0.42 * p.s });
    });

    for (const inst of [pTrunkInst, pTier1Inst, pTier2Inst, pTier3Inst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.computeBoundingSphere();
    }

    // 3. Rounded lush courtyard shrubs tucked along buildings & walls
    const bushGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(0.76, 1));
    bushGeo.scale(1.28, 0.72, 1.16);
    bushGeo.translate(0, 0.42, 0);
    const bushSpots = [
      [-9.4, -17.2],
      [9.4, -17.2],
      [18.8, -9.8],
      [18.8, 2.6],
      [-11.2, 36.8],
      [11.2, 36.8],
      [-28.0, 14.5],
      [25.5, 14.5],
      [-27.0, -16.5],
      [28.5, -16.5],
      [-6.8, 21.8],
      [6.8, 21.8],
      [-14.2, 9.6],
      [15.2, 9.6],
    ];
    const bushInst = new THREE.InstancedMesh(bushGeo, this.broadleafMidMat, bushSpots.length);
    bushSpots.forEach(([bx, bz], i) => {
      dummy.position.set(bx, 0, bz);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.setScalar(0.88 + (i % 3) * 0.22);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
    });
    bushInst.instanceMatrix.needsUpdate = true;
    bushInst.castShadow = true;
    bushInst.computeBoundingSphere();

    root.add(
      trunkInst,
      baseInst,
      midLInst,
      midRInst,
      crownInst,
      pTrunkInst,
      pTier1Inst,
      pTier2Inst,
      pTier3Inst,
      bushInst
    );
  }

  /**
   * Cozy street-level detail pass — every repeated element is a THREE.InstancedMesh so the
   * whole upgrade costs just a handful of draw calls on mobile:
   * - Lush grass tufts along curbs, garden beds, wall bases & stone crevices
   * - Chunky pale sandstone paving slabs scattered across lanes & plazas
   * - Colorful festival pennant strings strung overhead through the marketplace
   * - Banded barrels, wooden crates & glowing produce clustered around the stalls
   */
  private buildCozyStreetDetails(root: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'CozyStreetDetails';

    let seed = 4931;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // ---- Grass tufts -------------------------------------------------------
    const tuftGeo = this.tracker.trackGeometry(this.createGrassTuftGeometry());
    const tuftSpots: Array<[number, number, number]> = [];

    // Along both sides of the main north-south avenue & spawn approach
    for (let z = 12.5; z <= 38.5; z += 0.82) {
      for (const side of [-1, 1]) {
        tuftSpots.push([side * (4.15 + rand() * 0.55), z + (rand() - 0.5) * 0.5, 0.72 + rand() * 0.7]);
      }
    }
    // Garden bed stone rims
    const gardenBeds = [
      [-29.0, 26.5, 9.5, 8.0],
      [29.0, 26.5, 9.5, 8.0],
      [-33.5, -26.0, 10.5, 10.5],
      [33.5, -26.0, 10.5, 10.5],
      [35.5, 6.5, 6.5, 6.0],
    ];
    for (const [bx, bz, bw, bd] of gardenBeds) {
      const perimeter = Math.floor((bw + bd) * 1.4);
      for (let i = 0; i < perimeter; i++) {
        const edge = i % 4;
        const t = rand();
        const x = edge < 2 ? bx + (t - 0.5) * bw : bx + (edge === 2 ? -0.42 : 0.42) * bw;
        const z = edge >= 2 ? bz + (t - 0.5) * bd : bz + (edge === 0 ? -0.42 : 0.42) * bd;
        tuftSpots.push([x + (rand() - 0.5) * 0.3, z + (rand() - 0.5) * 0.3, 0.7 + rand() * 0.65]);
      }
    }
    // Base of the perimeter stone walls & terraces
    for (let z = -33; z <= 41; z += 1.35) {
      tuftSpots.push([-41.5 + rand() * 0.5, z + (rand() - 0.5) * 0.6, 0.75 + rand() * 0.7]);
      tuftSpots.push([41.5 - rand() * 0.5, z + (rand() - 0.5) * 0.6, 0.75 + rand() * 0.7]);
    }
    // Tucked into the terrace alcoves & town square ring
    for (let i = 0; i < 90; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = 6.5 + rand() * 9.5;
      tuftSpots.push([
        Math.cos(angle) * radius,
        4.0 + Math.sin(angle) * radius * 0.82,
        0.6 + rand() * 0.6,
      ]);
    }

    const totalGrass = Math.min(this.maxGrassCount, tuftSpots.length);
    const lushCount = Math.ceil(totalGrass * 0.62);
    const sunCount = totalGrass - lushCount;

    this.grassTufts = new THREE.InstancedMesh(tuftGeo, this.grassTuftMat, lushCount);
    this.grassTuftsSun = new THREE.InstancedMesh(tuftGeo, this.grassTuftSunMat, sunCount);
    this.grassTufts.name = 'GrassTuftsLush';
    this.grassTuftsSun.name = 'GrassTuftsSunlit';
    for (const inst of [this.grassTufts, this.grassTuftsSun]) {
      inst.castShadow = false;
      inst.receiveShadow = false;
      inst.frustumCulled = false;
    }

    const dummy = new THREE.Object3D();
    let lushIdx = 0;
    let sunIdx = 0;
    for (let i = 0; i < totalGrass; i++) {
      const [x, z, s] = tuftSpots[i];
      dummy.position.set(x, 0.02, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s * 0.8, s * (0.6 + rand() * 0.5), s * 0.8);
      dummy.updateMatrix();
      if (i % 3 === 0) {
        this.grassTuftsSun.setMatrixAt(sunIdx++, dummy.matrix);
      } else {
        this.grassTufts.setMatrixAt(lushIdx++, dummy.matrix);
      }
    }
    this.grassTufts.count = lushIdx;
    this.grassTuftsSun.count = sunIdx;
    this.grassLushBase = lushIdx;
    this.grassSunBase = sunIdx;
    this.grassTufts.instanceMatrix.needsUpdate = true;
    this.grassTuftsSun.instanceMatrix.needsUpdate = true;
    this.grassTufts.computeBoundingSphere();
    this.grassTuftsSun.computeBoundingSphere();
    group.add(this.grassTufts, this.grassTuftsSun);

    // ---- Embedded sandstone flagstones (subtle repairs in the cobbles) ----
    const slabGeo = this.tracker.trackGeometry(
      new THREE.CylinderGeometry(0.34, 0.4, 0.055, 8)
    );
    this.pathSlabs = new THREE.InstancedMesh(slabGeo, this.pathSlabMat, this.maxSlabCount);
    this.pathSlabs.name = 'PlazaPathSlabs';
    this.pathSlabs.castShadow = false;
    this.pathSlabs.receiveShadow = true;
    this.pathSlabs.frustumCulled = false;
    for (let i = 0; i < this.maxSlabCount; i++) {
      let x: number;
      let z: number;
      if (i % 3 === 0) {
        // Main avenue
        x = (rand() - 0.5) * 6.6;
        z = -6 + rand() * 45;
      } else if (i % 3 === 1) {
        // Town square & town hall forecourt
        const angle = rand() * Math.PI * 2;
        const radius = rand() * 11.5;
        x = Math.cos(angle) * radius;
        z = 4 + Math.sin(angle) * radius * 0.8;
      } else {
        // Marketplace plaza
        x = -26 + rand() * 15;
        z = -10 + rand() * 17;
      }
      dummy.position.set(x, 0.048, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const sx = 0.9 + rand() * 0.8;
      const sz = 0.85 + rand() * 0.75;
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      this.pathSlabs.setMatrixAt(i, dummy.matrix);
    }
    this.pathSlabs.instanceMatrix.needsUpdate = true;
    this.slabBase = this.maxSlabCount;
    this.pathSlabs.computeBoundingSphere();
    group.add(this.pathSlabs);

    // ---- Festival pennants ------------------------------------------------
    const pennantGeo = this.tracker.trackGeometry(this.createPennantGeometry());
    this.pennants = new THREE.InstancedMesh(pennantGeo, this.pennantMat, this.maxPennantCount);
    this.pennants.name = 'MarketPennantStrings';
    this.pennants.castShadow = false;
    this.pennants.frustumCulled = false;

    const pennantColors = [0xf59e0b, 0xef4444, 0x3b82f6, 0x10b981, 0xe879f9, 0xfacc15];
    const strings = [
      { ax: -26.4, az: -8.8, bx: -26.4, bz: 7.0, y: 5.4, sag: 0.9, count: 12 },
      { ax: -27.0, az: -1.0, bx: -12.6, bz: -1.0, y: 5.15, sag: 0.7, count: 11 },
      { ax: -4.4, az: 23.6, bx: 4.4, bz: 23.6, y: 5.9, sag: 0.5, count: 8 },
      { ax: -4.4, az: 15.6, bx: 4.4, bz: 15.6, y: 5.7, sag: 0.5, count: 8 },
      { ax: -10.2, az: -9.9, bx: 10.2, bz: -9.9, y: 6.1, sag: 0.8, count: 11 },
    ];

    const ropeVertices: number[] = [];
    const color = new THREE.Color();
    let pIdx = 0;
    for (let sIdx = 0; sIdx < strings.length; sIdx++) {
      const str = strings[sIdx];
      const dx = str.bx - str.ax;
      const dz = str.bz - str.az;
      const len = Math.hypot(dx, dz) || 1;
      const yaw = Math.atan2(-dz, dx);

      let prevX = 0;
      let prevY = 0;
      let prevZ = 0;
      for (let k = 0; k <= str.count; k++) {
        const t = k / str.count;
        const x = str.ax + dx * t;
        const z = str.az + dz * t;
        const y = str.y - str.sag * 4 * t * (1 - t);
        if (k > 0) {
          ropeVertices.push(prevX, prevY, prevZ, x, y, z);
        }
        prevX = x;
        prevY = y;
        prevZ = z;
        if (k === 0 || k === str.count) continue;

        dummy.position.set(x, y - 0.03, z);
        dummy.rotation.set(0, yaw, 0);
        const s = 0.8 + rand() * 0.24;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        this.pennants.setMatrixAt(pIdx, dummy.matrix);
        color.setHex(pennantColors[(pIdx + sIdx) % pennantColors.length]);
        this.pennants.setColorAt(pIdx, color);
        pIdx++;
      }
    }
    this.pennants.count = pIdx;
    this.pennantBase = pIdx;
    this.pennants.instanceMatrix.needsUpdate = true;
    if (this.pennants.instanceColor) this.pennants.instanceColor.needsUpdate = true;
    this.pennants.computeBoundingSphere();
    group.add(this.pennants);

    const ropeGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropeVertices, 3));
    const ropeMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x6a5238 })
    );
    const ropes = new THREE.LineSegments(ropeGeo, ropeMat);
    ropes.name = 'PennantRopes';
    group.add(ropes);

    // ---- Instanced barrels, crates & glowing produce ----------------------
    const barrelSpots: Array<[number, number, number]> = [
      [-25.6, -6.5, 0.98], [-24.4, -7.1, 0.86], [-22.4, 4.4, 1.02],
      [-19.0, 5.7, 0.9], [-16.1, -6.9, 0.95], [-14.9, 8.2, 0.88],
      [19.4, 10.7, 0.94], [20.7, 10.2, 1.04], [-11.8, 16.2, 0.9],
      [12.6, 16.0, 0.96], [-12.7, 25.5, 0.92], [13.5, 25.2, 0.9],
      [-6.9, 34.6, 0.88], [7.1, 34.4, 0.9],
    ];
    this.marketBarrels = new THREE.InstancedMesh(
      this.barrelGeo,
      this.woodPlankMaterial,
      barrelSpots.length
    );
    this.marketBarrels.name = 'MarketBarrelCluster';
    barrelSpots.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, i * 1.13, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.marketBarrels!.setMatrixAt(i, dummy.matrix);
    });
    this.marketBarrels.instanceMatrix.needsUpdate = true;
    this.marketBarrels.castShadow = false;
    this.marketBarrels.receiveShadow = true;
    this.marketBarrels.computeBoundingSphere();
    group.add(this.marketBarrels);

    const crateSpots: Array<[number, number, number]> = [
      [-22.9, -6.2, 0.9], [-21.7, 3.5, 0.82], [-17.5, 5.0, 0.94],
      [-16.3, -7.5, 0.86], [19.8, 9.6, 0.9], [-12.9, 15.4, 0.84],
      [13.9, 15.8, 0.88], [-13.6, 24.7, 0.82], [14.2, 24.6, 0.86],
      [-19.7, -7.3, 0.8], [-15.2, -1.8, 0.76], [16.9, 11.4, 0.8],
    ];
    const crateGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.78, 0.6, 0.78));
    this.marketCrates = new THREE.InstancedMesh(
      crateGeo,
      this.woodPlankMaterial,
      crateSpots.length
    );
    this.marketCrates.name = 'MarketCrateCluster';
    crateSpots.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0.3 * s, z);
      dummy.rotation.set(0, i * 0.77, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.marketCrates!.setMatrixAt(i, dummy.matrix);
    });
    this.marketCrates.instanceMatrix.needsUpdate = true;
    this.marketCrates.castShadow = false;
    this.marketCrates.receiveShadow = true;
    this.marketCrates.computeBoundingSphere();
    group.add(this.marketCrates);

    const produceGeo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(0.16, 0));
    const produceCount = crateSpots.length * 4;
    this.marketProduce = new THREE.InstancedMesh(produceGeo, this.produceMat, produceCount);
    this.marketProduce.name = 'MarketProduceCluster';
    const produceColors = [0xf5c518, 0xe8442f, 0x7fc341, 0xf08a2e];
    for (let i = 0; i < produceCount; i++) {
      const [cx, cz, cs] = crateSpots[i % crateSpots.length];
      const ring = i % 4;
      const angle = (ring / 4) * Math.PI * 2 + (i * 0.7) % 1;
      dummy.position.set(
        cx + Math.cos(angle) * 0.22 * cs,
        0.62 * cs + (ring % 2) * 0.05,
        cz + Math.sin(angle) * 0.22 * cs
      );
      dummy.rotation.set(i * 0.6, i * 0.9, 0);
      const ps = 0.86 + ((i * 13) % 7) * 0.05;
      dummy.scale.setScalar(ps);
      dummy.updateMatrix();
      this.marketProduce.setMatrixAt(i, dummy.matrix);
      color.setHex(produceColors[i % produceColors.length]);
      this.marketProduce.setColorAt(i, color);
    }
    this.marketProduce.instanceMatrix.needsUpdate = true;
    if (this.marketProduce.instanceColor) this.marketProduce.instanceColor.needsUpdate = true;
    this.marketProduce.castShadow = false;
    this.marketProduce.frustumCulled = false;
    group.add(this.marketProduce);

    // ---- Wooden hand carts loaded with market goods ----------------------
    const sackMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc7a878,
        roughness: 0.96,
        flatShading: true,
      })
    );
    const cartSpots: Array<[number, number, number]> = [
      [-21.2, -2.4, 0.9],
      [17.6, 7.6, -0.7],
      [-6.4, 13.2, 2.4],
    ];
    for (const [cx, cz, yaw] of cartSpots) {
      const cart = new THREE.Group();
      cart.position.set(cx, 0, cz);
      cart.rotation.y = yaw;

      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.12), this.woodPlankMaterial);
      bed.position.y = 0.62;
      bed.castShadow = true;
      cart.add(bed);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 0.08), this.woodPlankMaterial);
        rail.position.set(0, 0.82, side * 0.54);
        cart.add(rail);
        const end = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 1.12), this.woodPlankMaterial);
        end.position.set(side * 1.02, 0.82, 0);
        cart.add(end);

        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.46, 0.12, 10),
          this.darkTimberMaterial
        );
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(0.18, 0.46, side * 0.66);
        wheel.castShadow = true;
        cart.add(wheel);

        const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.09), this.woodPlankMaterial);
        shaft.position.set(1.55, 0.5, side * 0.3);
        shaft.rotation.z = -0.12;
        cart.add(shaft);
      }

      // A few sacks & produce baskets riding in the cart bed
      const sack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.5), sackMat);
      sack.position.set(-0.4, 0.86, 0.1);
      sack.rotation.y = 0.4;
      cart.add(sack);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.3, 8), this.woodPlankMaterial);
      basket.position.set(0.45, 0.83, -0.05);
      cart.add(basket);

      group.add(cart);
    }

    root.add(group);
  }

  private createGrassTuftGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const blade = new THREE.ConeGeometry(0.032, 0.4 + (i % 3) * 0.13, 3);
      const angle = (i / 7) * Math.PI * 2;
      blade.translate(Math.cos(angle) * 0.1, 0.2, Math.sin(angle) * 0.1);
      blade.rotateZ((i % 2 === 0 ? 1 : -1) * 0.19);
      parts.push(blade);
    }
    const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    for (const p of parts) p.dispose();
    return merged;
  }

  private createPennantGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 0.3, 0, 0, 0.15, -0.46, 0], 3)
    );
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * Round stone gate towers capped with weathered verdigris copper domes
   * (matches the green-domed medieval towers in the reference art).
   */
  private buildDomedGateTowers(root: THREE.Group, boxes: BoxCollider[]): void {
    const group = new THREE.Group();
    group.name = 'GreenDomedGateTowers';

    const towerSpots = [
      { x: -10.6, z: 40.6 },
      { x: 10.6, z: 40.6 },
      { x: -10.6, z: -33.9 },
      { x: 10.6, z: -33.9 },
    ];

    for (const spot of towerSpots) {
      const g = new THREE.Group();
      g.position.set(spot.x, 0, spot.z);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(2.05, 2.35, 7.4, 10),
        this.stoneMasonryMaterial
      );
      shaft.position.y = 3.7;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      g.add(shaft);

      const cornice = new THREE.Mesh(
        new THREE.CylinderGeometry(2.42, 2.28, 0.4, 10),
        this.copingStoneMaterial
      );
      cornice.position.y = 7.5;
      cornice.castShadow = true;
      g.add(cornice);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(2.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        this.verdigrisMat
      );
      dome.position.y = 7.62;
      dome.castShadow = true;
      g.add(dome);

      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 6),
        this.verdigrisMat
      );
      finial.position.y = 10.05;
      g.add(finial);

      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.95, 6),
        this.verdigrisMat
      );
      spire.position.y = 10.72;
      g.add(spire);

      // Arched timber door + glowing transom facing the plaza
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 2.1, 0.3),
        this.darkTimberMaterial
      );
      door.position.set(0, 1.15, 2.2);
      g.add(door);

      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.42, 0.24),
        this.lanternGlowMaterial
      );
      lamp.position.set(0, 3.0, 2.32);
      g.add(lamp);

      for (const wy of [4.4, 5.9]) {
        const window = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.62, 0.2),
          this.windowGlowMaterial
        );
        window.position.set(0, wy, 2.25);
        g.add(window);
      }

      const pool = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 4.6), this.lampPoolMaterial);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.06, 3.1);
      g.add(pool);

      group.add(g);
      boxes.push({
        minX: spot.x - 2.3,
        maxX: spot.x + 2.3,
        minZ: spot.z - 2.3,
        maxZ: spot.z + 2.3,
      });
    }

    root.add(group);
  }

  /**
   * Soft chimney smoke: a single Points draw call drifting above the town chimneys.
   */
  private buildChimneySmoke(root: THREE.Group): void {
    const base: number[] = [];
    const phase: number[] = [];

    for (const def of VILLAGE_BUILDINGS) {
      if (def.style === 'commander_hq') continue;
      const chimX = -def.width * 0.5 - 0.12;
      const chimZ = -def.depth * 0.14;
      const cos = Math.cos(def.rotationY);
      const sin = Math.sin(def.rotationY);
      const wx = def.x + chimX * cos + chimZ * sin;
      const wz = def.z - chimX * sin + chimZ * cos;
      const topY = 0.8 + def.wallHeight + def.roofHeight + 1.55;
      for (let p = 0; p < 3; p++) {
        base.push(wx, topY, wz);
        phase.push(p / 3 + (def.x + def.z) * 0.01);
      }
    }

    if (base.length === 0) return;
    this.chimneySmokeBase = new Float32Array(base);
    this.chimneySmokePhase = new Float32Array(phase);

    const geo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base), 3));
    const mat = this.tracker.trackMaterial(
      new THREE.PointsMaterial({
        color: 0xe6e0d6,
        map: this.textures.smokePuff ?? null,
        size: 0.72,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        sizeAttenuation: true,
      })
    );
    this.chimneySmoke = new THREE.Points(geo, mat);
    this.chimneySmoke.name = 'ChimneySmoke';
    this.chimneySmoke.frustumCulled = false;
    root.add(this.chimneySmoke);
  }

  private buildCountryside(root: THREE.Group, initialQuality: GraphicsQuality): void {
    this.countryside = new CountrysideBuilder(
      this.tracker,
      this.textures,
      {
        meadow: this.meadowMaterial,
        stoneMasonry: this.stoneMasonryMaterial,
        copingStone: this.copingStoneMaterial,
        woodPlank: this.woodPlankMaterial,
        darkTimber: this.darkTimberMaterial,
      },
      initialQuality
    );
    this.countryside.build(root, initialQuality);
  }

  private buildVillageInteractables(
    root: THREE.Group,
    out: InteractableSceneObject[],
    circles: CircleCollider[]
  ): void {
    for (const def of VILLAGE_INTERACTABLES) {
      const obj = new THREE.Group();
      obj.position.set(def.x, 0, def.z);
      if (def.rotationY) obj.rotation.y = def.rotationY;

      if (def.id === 'village_notice_board') {
        for (const sx of [-0.62, 0.62]) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 2.25, 0.14),
            this.darkTimberMaterial
          );
          post.position.set(sx, 1.12, 0);
          post.castShadow = true;
          obj.add(post);
        }
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 1.05, 0.12),
          this.woodPlankMaterial
        );
        board.position.set(0, 1.55, 0);
        board.castShadow = true;
        obj.add(board);

        const paper = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.68, 0.04),
          this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.85 })
          )
        );
        paper.position.set(0, 1.55, 0.07);
        obj.add(paper);
        circles.push({ x: def.x, z: def.z, radius: def.radius });
      } else if (def.id === 'village_warehouse_door') {
        // Wooden Quartermaster's Ledger Pedestal beside the Warehouse loading bay
        const stand = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 1.05, 0.56),
          this.darkTimberMaterial
        );
        stand.position.y = 0.525;
        stand.castShadow = true;
        obj.add(stand);

        const ledger = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.1, 0.42),
          this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.78 })
          )
        );
        ledger.position.set(0, 1.08, 0.04);
        ledger.rotation.x = 0.24;
        obj.add(ledger);

        const coinLamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 8, 8),
          this.lanternGlowMaterial
        );
        coinLamp.position.set(0, 1.48, -0.18);
        obj.add(coinLamp);
        circles.push({ x: def.x, z: def.z, radius: def.radius });
      } else if (def.id === 'village_marketplace_board') {
        // Marketplace Trade & Price Ledger Stand
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, 1.65, 8),
          this.darkTimberMaterial
        );
        post.position.y = 0.825;
        post.castShadow = true;
        obj.add(post);

        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.18, 0.82, 0.1),
          this.woodPlankMaterial
        );
        board.position.set(0, 1.45, 0);
        board.castShadow = true;
        obj.add(board);

        const plaque = new THREE.Mesh(
          new THREE.BoxGeometry(0.92, 0.58, 0.04),
          this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.88 })
          )
        );
        plaque.position.set(0, 1.45, 0.06);
        obj.add(plaque);

        const marketLantern = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.28, 0.24),
          this.lanternGlowMaterial
        );
        marketLantern.position.set(0, 2.02, 0);
        obj.add(marketLantern);
        circles.push({ x: def.x, z: def.z, radius: def.radius });
      }

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.84, 24),
        this.tracker.trackMaterial(
          new THREE.MeshBasicMaterial({
            color: def.type === 'door' ? 0x6ee7b7 : 0xfbbf24,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          })
        )
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.085;
      obj.add(ring);

      root.add(obj);
      out.push({
        def,
        group: obj,
        activated: false,
        highlightRing: ring,
      });
    }
  }

  private buildDistantMountains(root: THREE.Group): void {
    const group = new THREE.Group();
    group.name = 'VillageHorizonMountains';

    const farMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x92a8c6,
        roughness: 0.96,
        flatShading: true,
      })
    );
    const midMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x7a9c86,
        roughness: 0.94,
        flatShading: true,
      })
    );
    const snowCapMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe4ebf5,
        roughness: 0.88,
        flatShading: true,
      })
    );

    const peaks = [
      { x: -92, z: -132, r: 30, h: 26, snow: true },
      { x: -34, z: -144, r: 34, h: 30, snow: true },
      { x: 34, z: -148, r: 36, h: 32, snow: true },
      { x: 96, z: -128, r: 32, h: 26, snow: true },
      { x: -124, z: -26, r: 28, h: 20, snow: false },
      { x: 124, z: -20, r: 28, h: 21, snow: false },
      { x: -120, z: 62, r: 26, h: 18, snow: false },
      { x: 120, z: 62, r: 26, h: 19, snow: false },
      { x: -56, z: -112, r: 24, h: 14, snow: false },
      { x: 60, z: -110, r: 24, h: 15, snow: false },
    ];

    for (const p of peaks) {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(p.r, p.h, 7),
        p.snow ? farMat : midMat
      );
      m.position.set(p.x, p.h * 0.45 - 2.0, p.z);
      group.add(m);

      if (p.snow) {
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(p.r * 0.34, p.h * 0.32, 7),
          snowCapMat
        );
        cap.position.set(p.x, p.h * 0.8 - 2.0, p.z);
        group.add(cap);
      }
    }

    root.add(group);
  }

  private buildMedievalRoadsAndWaters(root: THREE.Group, boxes: BoxCollider[]): void {
    // 1. Sketchfab Medieval Tavern landmarks (1.46 MB cached .glb)
    for (const cfg of [
      { x: -21.5, z: 13.5, rotY: Math.PI * 0.5 },
      { x: 21.5, z: 13.5, rotY: -Math.PI * 0.5 },
    ]) {
      attachScultaModel(root, '/models/medieval_tavern.glb', {
        position: [cfg.x, 0, cfg.z],
        rotation: [0, cfg.rotY, 0],
        targetHeight: 7.4,
        castShadow: true,
        receiveShadow: true,
      });
      boxes.push({
        minX: cfg.x - 3.6,
        maxX: cfg.x + 3.6,
        minZ: cfg.z - 3.6,
        maxZ: cfg.z + 3.6,
      });
    }

    // 2. Instanced 3D stone road curbstones along main N-S & E-W avenues
    const curbGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.42, 0.16, 1.35));
    const curbMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x7b756b, roughness: 0.9, metalness: 0.04 })
    );
    const curbPositions: Array<{ x: number; z: number; rotY: number }> = [];
    for (let z = -34; z <= 34; z += 1.6) {
      if (Math.abs(z) < 7.5) continue;
      curbPositions.push({ x: -3.2, z, rotY: 0 }, { x: 3.2, z, rotY: 0 });
    }
    for (let x = -30; x <= 30; x += 1.6) {
      if (Math.abs(x) < 7.5) continue;
      curbPositions.push({ x, z: -3.2, rotY: Math.PI / 2 }, { x, z: 3.2, rotY: Math.PI / 2 });
    }
    const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbPositions.length);
    curbInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    curbPositions.forEach((pos, idx) => {
      dummy.position.set(pos.x, 0.08, pos.z);
      dummy.rotation.set(0, pos.rotY, 0);
      dummy.updateMatrix();
      curbInst.setMatrixAt(idx, dummy.matrix);
    });
    curbInst.instanceMatrix.needsUpdate = true;
    root.add(curbInst);

    // 3. Stone-lined Medieval Village Stream / Canal + Wooden Footbridge (at z = 23.5)
    const canalZ = 23.5;
    const bedGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(54, 3.4));
    const bedMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1e3545, roughness: 0.95 })
    );
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, 0.015, canalZ);
    root.add(bed);

    const waterGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(54, 3.0));
    const waterMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x2d95c4,
        emissive: 0x104c6b,
        emissiveIntensity: 0.16,
        roughness: 0.1,
        metalness: 0.35,
        transparent: true,
        opacity: 0.86,
      })
    );
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.04, canalZ);
    root.add(water);
    this.villageWaterMesh = water;

    // Stone embankment walls along canal
    const bankGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(54, 0.24, 0.36));
    for (const dz of [-1.75, 1.75]) {
      const bank = new THREE.Mesh(bankGeo, curbMat);
      bank.position.set(0, 0.12, canalZ + dz);
      bank.receiveShadow = true;
      root.add(bank);
    }

    // Wooden footbridge over the canal at x = 0 so the player walks right across
    const bridgeMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.84 })
    );
    const bridgeDeck = new THREE.Mesh(
      this.tracker.trackGeometry(new THREE.BoxGeometry(6.6, 0.18, 4.2)),
      bridgeMat
    );
    bridgeDeck.position.set(0, 0.14, canalZ);
    bridgeDeck.receiveShadow = true;
    bridgeDeck.castShadow = true;
    root.add(bridgeDeck);

    for (const bx of [-3.15, 3.15]) {
      const rail = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.16, 0.85, 4.2)),
        bridgeMat
      );
      rail.position.set(bx, 0.56, canalZ);
      rail.castShadow = true;
      root.add(rail);
    }
  }

  private updateAnimatedProps(elapsed: number): void {
    this.countryside?.update(elapsed);
    if (this.villageWaterMesh) {
      const mat = this.villageWaterMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.14 + Math.sin(elapsed * 2.1) * 0.05;
      this.villageWaterMesh.position.y = 0.04 + Math.sin(elapsed * 1.6) * 0.012;
    }

    if (this.lampSparkles && this.lampSparkles.visible) {
      const attr = this.lampSparkles.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = this.lampSparklePhase.length;
      for (let i = 0; i < count; i++) {
        const p = this.lampSparklePhase[i];
        const bx = this.lampSparkleBase[i * 3];
        const by = this.lampSparkleBase[i * 3 + 1];
        const bz = this.lampSparkleBase[i * 3 + 2];
        attr.setXYZ(
          i,
          bx + Math.sin(elapsed * 1.4 + p) * 0.24,
          by + Math.sin(elapsed * 1.9 + p * 1.3) * 0.3,
          bz + Math.cos(elapsed * 1.3 + p) * 0.24
        );
      }
      attr.needsUpdate = true;
    }

    // Gentle chimney smoke rising and dissolving above the rooftops (1 draw call)
    if (this.chimneySmoke && this.chimneySmoke.visible) {
      const attr = this.chimneySmoke.geometry.getAttribute('position') as THREE.BufferAttribute;
      const count = this.chimneySmokePhase.length;
      for (let i = 0; i < count; i++) {
        const phase = this.chimneySmokePhase[i];
        const bx = this.chimneySmokeBase[i * 3];
        const by = this.chimneySmokeBase[i * 3 + 1];
        const bz = this.chimneySmokeBase[i * 3 + 2];
        const cycle = (elapsed * 0.11 + phase) % 1;
        attr.setXYZ(
          i,
          bx + Math.sin(elapsed * 0.7 + phase * 9) * 0.32 * cycle,
          by + cycle * 2.6,
          bz + Math.cos(elapsed * 0.55 + phase * 7) * 0.3 * cycle
        );
      }
      attr.needsUpdate = true;
    }
  }

  private applyWeatherAndNight(mods: OutdoorWeatherVisualModifiers): void {
    const coldBlend = Math.min(1, mods.snowCoverage * 0.85 + mods.frozenFactor * 0.55);

    this.meadowMaterial.roughness = THREE.MathUtils.lerp(
      0.92,
      0.46,
      mods.wetness * (1 - coldBlend * 0.7)
    );
    this.meadowMaterial.color.copy(this.baseMeadowColor).lerp(this.snowTint, coldBlend * 0.65);

    this.cobbleTownMaterial.roughness = THREE.MathUtils.lerp(0.88, 0.32, mods.wetness);
    this.cobbleTownMaterial.color.copy(this.baseCobbleColor).lerp(this.frostTint, coldBlend * 0.52);

    this.flagstoneMaterial.roughness = THREE.MathUtils.lerp(0.72, 0.26, mods.wetness);
    this.flagstoneMaterial.color
      .copy(this.baseFlagstoneColor)
      .lerp(this.frostTint, coldBlend * 0.48);

    for (let i = 0; i < this.roofMaterials.length; i++) {
      this.roofMaterials[i].color
        .copy(this.baseRoofColors[i])
        .lerp(this.snowTint, coldBlend * 0.68);
      this.roofMaterials[i].roughness = THREE.MathUtils.lerp(0.68, 0.32, mods.wetness);
    }

    // Rich cozy golden-amber twilight glow on streetlamps, windows, signs, pools & fireflies
    const stormBoost = this.stormWatchActive ? 0.55 : 0;
    const duskGlow = Math.min(1, mods.nightFactor + stormBoost * 0.35);

    this.lanternGlowMaterial.emissiveIntensity = THREE.MathUtils.clamp(
      1.35 + duskGlow * 1.85 + mods.wetness * 0.3,
      1.35,
      3.3
    );
    this.windowGlowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.85, 2.25, duskGlow);
    this.signGlowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.55, 1.45, duskGlow);
    this.lampPoolMaterial.opacity = THREE.MathUtils.lerp(0.16, 0.74, duskGlow);

    if (this.lampSparkleMaterial) {
      this.lampSparkleMaterial.opacity = THREE.MathUtils.lerp(0.38, 0.94, duskGlow);
    }

    const lightPower = THREE.MathUtils.lerp(
      this.stormWatchActive ? 12 : 8,
      30,
      duskGlow
    );
    for (const pt of this.villagePointLights) {
      pt.intensity = lightPower;
    }
  }

  private applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    const allowLights = quality !== 'performance' && !isSoftwareGl;
    const maxLights = quality === 'high' ? this.villagePointLights.length : 4;
    this.villagePointLights.forEach((pt, idx) => {
      pt.visible = allowLights && idx < maxLights;
    });
    if (this.lampSparkles) {
      this.lampSparkles.visible = quality !== 'performance';
    }

    // Scale instanced street-life detail with the adaptive mobile preset
    const density = THREE.MathUtils.clamp(preset.propDensity, 0.25, 1);
    if (this.grassTufts) {
      this.grassTufts.count = Math.max(24, Math.floor(this.grassLushBase * density));
      this.grassTufts.visible = true;
    }
    if (this.grassTuftsSun) {
      this.grassTuftsSun.count = Math.max(12, Math.floor(this.grassSunBase * density));
      this.grassTuftsSun.visible = true;
    }
    if (this.pathSlabs) {
      this.pathSlabs.count = Math.max(32, Math.floor(this.slabBase * density));
      this.pathSlabs.visible = true;
    }
    if (this.pennants) {
      this.pennants.count = Math.max(10, Math.floor(this.pennantBase * Math.max(0.45, density)));
      this.pennants.visible = true;
    }
    if (this.chimneySmoke) {
      this.chimneySmoke.visible = quality !== 'performance';
    }
    this.countryside?.setQuality(quality);
  }
}
