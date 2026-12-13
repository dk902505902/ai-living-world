import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { ResourceTracker } from '../../core/ResourceTracker';
import { BoxCollider, CircleCollider } from '../../physics/CollisionSystem';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import { InteractableSceneObject } from '../DungeonBuilder';
import {
  VILLAGE_BUILDINGS,
  VILLAGE_INTERACTABLES,
  VILLAGE_SOUTH_GATE,
  VillageBuildingDef,
} from '../regions/VillageMapData';
import { OutdoorWeatherVisualModifiers } from '../weather/WeatherManager';

export interface BuiltVillageResult {
  root: THREE.Group;
  interactables: InteractableSceneObject[];
  boxes: BoxCollider[];
  circles: CircleCollider[];
  applyQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  applyWeatherAndNight: (mods: OutdoorWeatherVisualModifiers) => void;
}

/**
 * Builds the 3D medieval fantasy settlement of Oakridge Village:
 * cobblestone roads, Town Square fountain, Mayor's Town Hall, Commander HQ,
 * Marketplace stalls, Blacksmith forge, half-timbered houses, gates,
 * glowing night lanterns, and instanced trees/fences for 4 GB Android speed.
 */
export class VillageBuilder {
  private readonly groundMaterial: THREE.MeshStandardMaterial;
  private readonly cobbleMaterial: THREE.MeshStandardMaterial;
  private readonly roofMaterials: Array<{ mat: THREE.MeshStandardMaterial; baseColor: THREE.Color }> = [];
  private readonly windowMaterial: THREE.MeshStandardMaterial;
  private readonly lanternGlowMaterial: THREE.MeshStandardMaterial;
  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly treeCanopyMat: THREE.MeshStandardMaterial;
  private readonly fountainWaterMat: THREE.MeshStandardMaterial;

  private treeTrunkInst!: THREE.InstancedMesh;
  private treeCanopyInst!: THREE.InstancedMesh;
  private maxTrees = 0;

  constructor(
    private materials: MaterialLibrary,
    private tracker: ResourceTracker
  ) {
    this.groundMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x567c44,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    this.cobbleMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x9b9ba6,
        map: materials.floorStone.map,
        normalMap: materials.floorStone.normalMap,
        roughness: 0.84,
        metalness: 0.06,
      })
    );
    this.windowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffe4a3,
        emissive: 0xffa73b,
        emissiveIntensity: 0.35,
        roughness: 0.3,
      })
    );
    this.lanternGlowMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xfff0c2,
        emissive: 0xff9b2f,
        emissiveIntensity: 0.7,
        roughness: 0.25,
      })
    );
    this.treeCanopyMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b7b41,
        roughness: 0.84,
        flatShading: true,
      })
    );
    this.fountainWaterMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x459ab5,
        roughness: 0.16,
        metalness: 0.22,
      })
    );
  }

  build(initialQuality: GraphicsQuality, isSoftwareGl: boolean): BuiltVillageResult {
    const root = new THREE.Group();
    root.name = 'OakridgeVillageWorld';

    const boxes: BoxCollider[] = [];
    const circles: CircleCollider[] = [];
    const interactables: InteractableSceneObject[] = [];

    this.buildGroundAndRoads(root);
    this.buildTownSquareFountain(root, circles);
    this.buildBuildings(root, boxes);
    this.buildMarketplaceStalls(root, boxes);
    this.buildBlacksmithDetails(root, circles);
    this.buildCommanderYardDetails(root, circles);
    this.buildGatheringWellAndBenches(root, circles);
    this.buildVillageGatesAndWalls(root, boxes);
    this.buildLanterns(root, circles);
    this.buildInstancedVillageTrees(root, circles);
    this.buildDistantHorizon(root);
    this.buildVillageInteractables(root, interactables, circles);

    const applyQuality = (quality: GraphicsQuality, swGl: boolean) => {
      const ratios: Record<GraphicsQuality, number> = {
        high: 1.0,
        balanced: 0.68,
        performance: 0.42,
      };
      const count = Math.max(12, Math.floor(this.maxTrees * ratios[quality]));
      this.treeTrunkInst.count = count;
      this.treeCanopyInst.count = count;
      const allowShadows = quality !== 'performance' && !swGl;
      this.treeTrunkInst.castShadow = allowShadows;
      this.treeCanopyInst.castShadow = allowShadows;

      const maxLights = quality === 'high' ? 4 : quality === 'balanced' ? 2 : 0;
      for (let i = 0; i < this.lanternLights.length; i++) {
        this.lanternLights[i].visible = i < maxLights;
      }
    };

    const tmpColor = new THREE.Color();
    const baseGrass = new THREE.Color(0x567c44);
    const snowGrass = new THREE.Color(0xd5e3ee);
    const frostGrass = new THREE.Color(0xa6c4d9);
    const baseTree = new THREE.Color(0x3b7b41);
    const snowTree = new THREE.Color(0xc8dceb);
    const baseWater = new THREE.Color(0x459ab5);
    const iceWater = new THREE.Color(0xbce0f5);

    const applyWeatherAndNight = (mods: OutdoorWeatherVisualModifiers) => {
      // Wet cobblestone & ground sheen during rain
      this.cobbleMaterial.roughness = THREE.MathUtils.lerp(0.84, 0.34, mods.wetness);
      this.groundMaterial.roughness = THREE.MathUtils.lerp(0.92, 0.52, mods.wetness);

      // Snow & frost tint on grass, trees, roofs, and fountain water
      tmpColor.copy(baseGrass).lerp(snowGrass, mods.snowCoverage * 0.72);
      if (mods.frozenFactor > 0.05) {
        tmpColor.lerp(frostGrass, mods.frozenFactor * 0.35);
      }
      this.groundMaterial.color.copy(tmpColor);

      this.treeCanopyMat.color.copy(baseTree).lerp(snowTree, mods.snowCoverage * 0.62);

      for (let i = 0; i < this.roofMaterials.length; i++) {
        const entry = this.roofMaterials[i];
        entry.mat.color.copy(entry.baseColor).lerp(snowGrass, mods.snowCoverage * 0.65);
      }

      this.fountainWaterMat.color.copy(baseWater).lerp(iceWater, mods.frozenFactor);
      this.fountainWaterMat.roughness = THREE.MathUtils.lerp(0.16, 0.42, mods.frozenFactor);

      // Warm village windows & street lanterns brighten smoothly at dusk/night
      const nightGlow = THREE.MathUtils.lerp(0.28, 1.85, mods.nightFactor);
      this.windowMaterial.emissiveIntensity = nightGlow;
      this.lanternGlowMaterial.emissiveIntensity = THREE.MathUtils.lerp(0.55, 2.2, mods.nightFactor);
      const pointIntensity = THREE.MathUtils.lerp(1.5, 16.0, mods.nightFactor);
      for (let i = 0; i < this.lanternLights.length; i++) {
        this.lanternLights[i].intensity = pointIntensity;
      }
    };

    applyQuality(initialQuality, isSoftwareGl);
    this.tracker.trackObject(root);

    return { root, interactables, boxes, circles, applyQuality, applyWeatherAndNight };
  }

  private buildGroundAndRoads(root: THREE.Group): void {
    // Broad lush meadow ground
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), this.groundMaterial);
    meadow.rotation.x = -Math.PI / 2;
    meadow.receiveShadow = true;
    root.add(meadow);

    // Central circular cobblestone Town Square plaza
    const square = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 11.8, 0.06, 24),
      this.cobbleMaterial
    );
    square.position.set(0, 0.02, 3.0);
    square.receiveShadow = true;
    root.add(square);

    // Cobblestone road network
    const roads: Array<{ x: number; z: number; w: number; d: number }> = [
      { x: 0, z: 22.5, w: 6.2, d: 42.0 }, // South Gate -> Town Square
      { x: 0, z: -19.0, w: 6.0, d: 34.0 }, // Town Square -> Town Hall & North Gate
      { x: -13.0, z: 2.0, w: 22.0, d: 5.2 }, // Square -> Marketplace
      { x: 13.5, z: -1.5, w: 22.0, d: 5.2 }, // Square -> Commander HQ
      { x: -12.0, z: 18.0, w: 22.0, d: 4.4 }, // Main Road -> Blacksmith
      { x: 11.0, z: 18.0, w: 20.0, d: 4.4 }, // Main Road -> East Gathering Well
    ];
    for (const r of roads) {
      const geo = new THREE.PlaneGeometry(r.w, r.d);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (r.w / 3.4), uv.getY(i) * (r.d / 3.4));
      }
      const mesh = new THREE.Mesh(geo, this.cobbleMaterial);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(r.x, 0.035, r.z);
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  private buildTownSquareFountain(root: THREE.Group, circles: CircleCollider[]): void {
    const g = new THREE.Group();
    g.position.set(0, 0, 3.0);

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.9, 0.85, 12),
      this.materials.pillarStone
    );
    basin.position.y = 0.425;
    basin.castShadow = true;
    basin.receiveShadow = true;
    g.add(basin);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.25, 2.25, 0.14, 12),
      this.fountainWaterMat
    );
    water.position.y = 0.78;
    g.add(water);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.58, 2.4, 8),
      this.materials.pillarStone
    );
    spire.position.y = 1.4;
    spire.castShadow = true;
    g.add(spire);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 0.42, 0.42, 10),
      this.materials.archStone
    );
    bowl.position.y = 2.4;
    g.add(bowl);

    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      this.materials.antiqueBrass
    );
    finial.position.y = 2.95;
    g.add(finial);

    circles.push({ x: 0, z: 3.0, radius: 2.95 });
    root.add(g);
  }

  private buildBuildings(root: THREE.Group, boxes: BoxCollider[]): void {
    const group = new THREE.Group();
    group.name = 'VillageBuildings';

    for (const def of VILLAGE_BUILDINGS) {
      const b = this.createBuilding(def);
      group.add(b);

      // Register axis-aligned collision footprint (conservatively accounts for rotation)
      const cos = Math.abs(Math.cos(def.rotationY));
      const sin = Math.abs(Math.sin(def.rotationY));
      const halfW = (def.width * cos + def.depth * sin) * 0.5 + 0.25;
      const halfD = (def.width * sin + def.depth * cos) * 0.5 + 0.25;
      boxes.push({
        minX: def.x - halfW,
        maxX: def.x + halfW,
        minZ: def.z - halfD,
        maxZ: def.z + halfD,
      });
    }

    root.add(group);
  }

  private createBuilding(def: VillageBuildingDef): THREE.Group {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);
    g.rotation.y = def.rotationY;

    const wallMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: def.wallTint,
        roughness: 0.88,
        metalness: 0.03,
      })
    );
    const roofMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: def.roofColor,
        roughness: 0.82,
        metalness: 0.06,
      })
    );
    this.roofMaterials.push({ mat: roofMat, baseColor: new THREE.Color(def.roofColor) });

    // Stone foundation plinth
    const stoneBaseH = def.style === 'commander_hq' ? def.wallHeight : 1.15;
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(def.width + 0.24, stoneBaseH, def.depth + 0.24),
      this.materials.wallStone
    );
    baseMesh.position.y = stoneBaseH * 0.5;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    g.add(baseMesh);

    if (def.style !== 'commander_hq') {
      // Upper plaster wall story
      const upperH = def.wallHeight - stoneBaseH;
      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(def.width, upperH, def.depth),
        wallMat
      );
      upper.position.y = stoneBaseH + upperH * 0.5;
      upper.castShadow = true;
      upper.receiveShadow = true;
      g.add(upper);

      // Timber corner & horizontal beams (classic medieval half-timber look)
      const cornerGeo = new THREE.BoxGeometry(0.32, def.wallHeight, 0.32);
      for (const sx of [-def.width * 0.5, def.width * 0.5]) {
        for (const sz of [-def.depth * 0.5, def.depth * 0.5]) {
          const beam = new THREE.Mesh(cornerGeo, this.materials.woodCrate);
          beam.position.set(sx, def.wallHeight * 0.5, sz);
          g.add(beam);
        }
      }

      const midBeam = new THREE.Mesh(
        new THREE.BoxGeometry(def.width + 0.28, 0.24, def.depth + 0.28),
        this.materials.woodCrate
      );
      midBeam.position.y = stoneBaseH + 0.12;
      g.add(midBeam);

      // Pitched 4-sided hipped roof
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(def.width, def.depth) * 0.78, def.roofHeight, 4),
        roofMat
      );
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(
        def.width / Math.max(def.width, def.depth),
        1,
        def.depth / Math.max(def.width, def.depth)
      );
      roof.position.y = def.wallHeight + def.roofHeight * 0.5 - 0.1;
      roof.castShadow = true;
      g.add(roof);
    } else {
      // Commander Headquarters battlements & garrison banners
      const merlonGeo = new THREE.BoxGeometry(1.1, 0.9, 0.7);
      for (let mx = -def.width * 0.42; mx <= def.width * 0.42; mx += 2.2) {
        for (const mz of [-def.depth * 0.48, def.depth * 0.48]) {
          const m = new THREE.Mesh(merlonGeo, this.materials.pillarStone);
          m.position.set(mx, def.wallHeight + 0.45, mz);
          g.add(m);
        }
      }

      const crimsonBannerMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x8b1e2d,
          roughness: 0.85,
          side: THREE.DoubleSide,
        })
      );
      for (const bx of [-2.8, 2.8]) {
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.8), crimsonBannerMat);
        banner.position.set(bx, 3.6, def.depth * 0.5 + 0.18);
        g.add(banner);
      }
    }

    // Town Hall grand entrance portico & clock crest
    if (def.style === 'town_hall') {
      const steps = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.45, 2.2),
        this.materials.pillarStone
      );
      steps.position.set(0, 0.225, def.depth * 0.5 + 0.9);
      steps.receiveShadow = true;
      g.add(steps);

      for (const px of [-2.3, 2.3]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 4.4, 8),
          this.materials.pillarStone
        );
        col.position.set(px, 2.4, def.depth * 0.5 + 1.4);
        col.castShadow = true;
        g.add(col);
      }

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.42, 2.4),
        roofMat
      );
      awning.position.set(0, 4.65, def.depth * 0.5 + 1.0);
      g.add(awning);

      // Civic blue-gold banners
      const civicBanner = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x1e3a6e,
          roughness: 0.84,
          side: THREE.DoubleSide,
        })
      );
      for (const bx of [-4.6, 4.6]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3.1), civicBanner);
        b.position.set(bx, 3.8, def.depth * 0.5 + 0.16);
        g.add(b);
      }
    }

    // Heavy oak door on front facade (+Z)
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(def.style === 'town_hall' ? 2.2 : 1.4, 2.5, 0.22),
      this.materials.woodBarrel
    );
    door.position.set(0, 1.25, def.depth * 0.5 + 0.12);
    g.add(door);

    // Warm illuminated medieval windows
    const winW = 1.05;
    const winH = 1.15;
    const winPositions =
      def.style === 'town_hall'
        ? [-4.6, -2.6, 2.6, 4.6]
        : [-def.width * 0.28, def.width * 0.28];
    for (const wx of winPositions) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.14), this.windowMaterial);
      win.position.set(wx, Math.min(def.wallHeight - 1.2, 2.65), def.depth * 0.5 + 0.11);
      g.add(win);
    }

    // Stone chimney on houses & blacksmith
    if (def.style === 'house' || def.style === 'blacksmith') {
      const chim = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, def.wallHeight + def.roofHeight * 0.85, 1.05),
        this.materials.pillarStone
      );
      chim.position.set(def.width * 0.3, (def.wallHeight + def.roofHeight * 0.85) * 0.5, -def.depth * 0.22);
      chim.castShadow = true;
      g.add(chim);
    }

    return g;
  }

  private buildMarketplaceStalls(root: THREE.Group, boxes: BoxCollider[]): void {
    const stalls = [
      { x: -19.5, z: -6.5, rotY: 0, color: 0xb53939 },
      { x: -24.5, z: -1.5, rotY: Math.PI / 2, color: 0x2f6899 },
      { x: -24.5, z: 4.5, rotY: Math.PI / 2, color: 0x3b7a48 },
      { x: -18.5, z: 7.5, rotY: Math.PI, color: 0xc28a2e },
    ];

    for (const s of stalls) {
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.z);
      g.rotation.y = s.rotY;

      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 1.0, 1.5),
        this.materials.woodBarrel
      );
      counter.position.y = 0.5;
      counter.castShadow = true;
      counter.receiveShadow = true;
      g.add(counter);

      for (const px of [-1.55, 1.55]) {
        for (const pz of [-0.62, 0.62]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6),
            this.materials.woodCrate
          );
          post.position.set(px, 1.35, pz);
          g.add(post);
        }
      }

      const canopyMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: s.color,
          roughness: 0.86,
        })
      );
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 2.2), canopyMat);
      canopy.position.set(0, 2.75, 0);
      canopy.rotation.x = 0.16;
      canopy.castShadow = true;
      g.add(canopy);

      // Decorative trade crates beside stall
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), this.materials.woodCrate);
      crate.position.set(1.1, 1.38, 0);
      g.add(crate);

      root.add(g);
      boxes.push({
        minX: s.x - 1.9,
        maxX: s.x + 1.9,
        minZ: s.z - 1.2,
        maxZ: s.z + 1.2,
      });
    }
  }

  private buildBlacksmithDetails(root: THREE.Group, circles: CircleCollider[]): void {
    // Glowing outdoor smithy forge & iron anvil beside Blacksmith building
    const fx = -17.2;
    const fz = 16.5;
    const g = new THREE.Group();
    g.position.set(fx, 0, fz);

    const hearth = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.1, 1.4),
      this.materials.pillarStone
    );
    hearth.position.y = 0.55;
    hearth.castShadow = true;
    g.add(hearth);

    const embers = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.2, 0.85),
      this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x5c1a08,
          emissive: 0xff5a12,
          emissiveIntensity: 1.5,
        })
      )
    );
    embers.position.y = 1.15;
    g.add(embers);

    const anvilBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.55, 8),
      this.materials.woodCrate
    );
    anvilBase.position.set(0.1, 0.28, 2.3);
    g.add(anvilBase);

    const anvil = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.36, 0.42),
      this.materials.forgedIron
    );
    anvil.position.set(0.1, 0.72, 2.3);
    anvil.castShadow = true;
    g.add(anvil);

    circles.push({ x: fx, z: fz, radius: 1.15 }, { x: fx + 0.1, z: fz + 2.3, radius: 0.65 });
    root.add(g);
  }

  private buildCommanderYardDetails(root: THREE.Group, circles: CircleCollider[]): void {
    // Training dummy & timber weapon rack outside Commander Headquarters
    const tx = 16.8;
    const tz = 1.8;
    const g = new THREE.Group();
    g.position.set(tx, 0, tz);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 2.1, 6),
      this.materials.woodCrate
    );
    pole.position.y = 1.05;
    pole.castShadow = true;
    g.add(pole);

    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.2, 0.2),
      this.materials.woodCrate
    );
    cross.position.y = 1.55;
    g.add(cross);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.85, 8),
      this.materials.woodBarrel
    );
    torso.position.y = 1.45;
    g.add(torso);

    circles.push({ x: tx, z: tz, radius: 0.75 });
    root.add(g);
  }

  private buildGatheringWellAndBenches(root: THREE.Group, circles: CircleCollider[]): void {
    const wx = 18.0;
    const wz = 18.0;
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.38, 1.05, 10),
      this.materials.pillarStone
    );
    rim.position.y = 0.525;
    rim.castShadow = true;
    g.add(rim);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 1.15, 4),
      this.materials.woodBarrel
    );
    roof.position.y = 2.85;
    roof.rotation.y = Math.PI / 4;
    g.add(roof);

    for (const sx of [-1.1, 1.1]) {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 1.9, 6),
        this.materials.woodCrate
      );
      p.position.set(sx, 1.65, 0);
      g.add(p);
    }

    // Timber benches facing the gathering well
    for (const ang of [0.6, 2.4, -1.6]) {
      const bx = Math.cos(ang) * 4.0;
      const bz = Math.sin(ang) * 4.0;
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.48, 0.68),
        this.materials.woodBarrel
      );
      bench.position.set(bx, 0.24, bz);
      bench.rotation.y = -ang + Math.PI / 2;
      bench.castShadow = true;
      g.add(bench);
      circles.push({ x: wx + bx, z: wz + bz, radius: 0.85 });
    }

    circles.push({ x: wx, z: wz, radius: 1.45 });
    root.add(g);
  }

  private buildVillageGatesAndWalls(root: THREE.Group, boxes: BoxCollider[]): void {
    const buildGate = (gx: number, gz: number, name: string) => {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(gx, 0, gz);

      for (const sx of [-3.1, 3.1]) {
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 5.4, 2.2),
          this.materials.wallStone
        );
        tower.position.set(sx, 2.7, 0);
        tower.castShadow = true;
        tower.receiveShadow = true;
        g.add(tower);

        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(1.9, 1.6, 4),
          this.materials.woodCrate
        );
        cap.position.set(sx, 6.2, 0);
        cap.rotation.y = Math.PI / 4;
        g.add(cap);
      }

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 0.95, 1.5),
        this.materials.woodBarrel
      );
      lintel.position.set(0, 4.8, 0);
      lintel.castShadow = true;
      g.add(lintel);

      root.add(g);
      boxes.push(
        { minX: gx - 4.3, maxX: gx - 2.0, minZ: gz - 1.2, maxZ: gz + 1.2 },
        { minX: gx + 2.0, maxX: gx + 4.3, minZ: gz - 1.2, maxZ: gz + 1.2 }
      );
    };

    buildGate(VILLAGE_SOUTH_GATE.x, VILLAGE_SOUTH_GATE.z, 'VillageSouthForestGate');
    buildGate(0, -37.5, 'VillageNorthWatchGate');

    // Low medieval wooden palisade fences along village perimeter
    const fenceSegments = [
      { x: -23.5, z: 43.0, w: 38, d: 0.7 },
      { x: 23.5, z: 43.0, w: 38, d: 0.7 },
      { x: -23.5, z: -37.5, w: 38, d: 0.7 },
      { x: 23.5, z: -37.5, w: 38, d: 0.7 },
      { x: -43.5, z: 2.5, w: 0.7, d: 81 },
      { x: 43.5, z: 2.5, w: 0.7, d: 81 },
    ];
    for (const seg of fenceSegments) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(seg.w, 1.65, seg.d),
        this.materials.woodCrate
      );
      mesh.position.set(seg.x, 0.825, seg.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  private buildLanterns(root: THREE.Group, circles: CircleCollider[]): void {
    const spots = [
      { x: -5.2, z: 9.8, withLight: true },
      { x: 5.2, z: 9.8, withLight: false },
      { x: -5.5, z: -7.5, withLight: true },
      { x: 5.5, z: -7.5, withLight: false },
      { x: 12.2, z: -3.5, withLight: true },
      { x: -14.2, z: -1.5, withLight: true },
      { x: -4.2, z: 28.0, withLight: false },
      { x: 4.2, z: 28.0, withLight: false },
    ];

    const poleGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.09, 0.13, 3.6, 6));
    const lampGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.34, 0.48, 0.34));

    for (const s of spots) {
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.z);

      const pole = new THREE.Mesh(poleGeo, this.materials.forgedIron);
      pole.position.y = 1.8;
      g.add(pole);

      const lamp = new THREE.Mesh(lampGeo, this.lanternGlowMaterial);
      lamp.position.y = 3.7;
      g.add(lamp);

      if (s.withLight) {
        const light = new THREE.PointLight(0xffa742, 2.0, 18, 1.6);
        light.position.set(0, 3.6, 0);
        g.add(light);
        this.lanternLights.push(light);
      }

      circles.push({ x: s.x, z: s.z, radius: 0.3 });
      root.add(g);
    }
  }

  private buildInstancedVillageTrees(root: THREE.Group, circles: CircleCollider[]): void {
    const spots: Array<{ x: number; z: number; scale: number }> = [
      // Scenic village perimeter & courtyard trees (clear of roads/buildings)
      { x: -11, z: 12, scale: 1.05 },
      { x: 11, z: 10, scale: 0.95 },
      { x: -12, z: -16, scale: 1.1 },
      { x: 12, z: -16, scale: 1.05 },
      { x: -34, z: 10, scale: 1.2 },
      { x: -36, z: 26, scale: 1.15 },
      { x: -34, z: -26, scale: 1.25 },
      { x: 35, z: -22, scale: 1.2 },
      { x: 36, z: 3, scale: 1.1 },
      { x: 34, z: 28, scale: 1.18 },
      { x: -29, z: 35, scale: 1.15 },
      { x: 29, z: 35, scale: 1.1 },
      { x: -12, z: -31, scale: 1.15 },
      { x: 12, z: -31, scale: 1.2 },
      { x: -36, z: -15, scale: 1.05 },
      { x: 37, z: -10, scale: 1.12 },
      { x: -8, z: 35, scale: 0.95 },
      { x: 8, z: 35, scale: 0.98 },
      // Outer woodland backdrop beyond village fences
      { x: -50, z: -30, scale: 1.4 },
      { x: -52, z: 0, scale: 1.45 },
      { x: -49, z: 28, scale: 1.35 },
      { x: 50, z: -28, scale: 1.4 },
      { x: 52, z: 4, scale: 1.38 },
      { x: 49, z: 30, scale: 1.42 },
      { x: -22, z: -48, scale: 1.45 },
      { x: 22, z: -48, scale: 1.4 },
      { x: -18, z: 51, scale: 1.35 },
      { x: 18, z: 51, scale: 1.4 },
    ];

    this.maxTrees = spots.length;
    const trunkGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.24, 0.38, 2.5, 6));
    trunkGeo.translate(0, 1.25, 0);
    const canopyGeo = this.tracker.trackGeometry(new THREE.DodecahedronGeometry(2.0, 0));
    canopyGeo.scale(1.0, 1.25, 1.0);
    canopyGeo.translate(0, 4.1, 0);

    const trunkMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92 })
    );

    this.treeTrunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    this.treeCanopyInst = new THREE.InstancedMesh(canopyGeo, this.treeCanopyMat, spots.length);
    this.treeCanopyInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      this.treeTrunkInst.setMatrixAt(i, dummy.matrix);
      this.treeCanopyInst.setMatrixAt(i, dummy.matrix);

      if (Math.abs(s.x) < 43 && s.z > -37 && s.z < 42) {
        circles.push({ x: s.x, z: s.z, radius: 0.45 * s.scale });
      }
    }
    this.treeTrunkInst.instanceMatrix.needsUpdate = true;
    this.treeCanopyInst.instanceMatrix.needsUpdate = true;
    root.add(this.treeTrunkInst, this.treeCanopyInst);
  }

  private buildDistantHorizon(root: THREE.Group): void {
    const rockMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x5b6a80,
        roughness: 0.95,
        flatShading: true,
      })
    );
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = 82 + (i % 3) * 14;
      const h = 22 + ((i * 9) % 18);
      const r = 15 + ((i * 5) % 10);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), rockMat);
      peak.position.set(Math.cos(ang) * dist, h * 0.42 - 3, Math.sin(ang) * dist);
      root.add(peak);
    }
  }

  private buildVillageInteractables(
    root: THREE.Group,
    out: InteractableSceneObject[],
    circles: CircleCollider[]
  ): void {
    for (const def of VILLAGE_INTERACTABLES) {
      const objGroup = new THREE.Group();
      objGroup.position.set(def.x, 0, def.z);
      if (def.rotationY) objGroup.rotation.y = def.rotationY;

      if (def.type === 'pedestal') {
        // Village wooden charter notice board
        const postL = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 2.2, 6),
          this.materials.woodCrate
        );
        postL.position.set(-0.65, 1.1, 0);
        const postR = postL.clone();
        postR.position.set(0.65, 1.1, 0);
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.55, 1.05, 0.14),
          this.materials.woodBarrel
        );
        board.position.set(0, 1.55, 0);
        board.castShadow = true;
        const paper = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, 0.72),
          this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({ color: 0xf4ead3, roughness: 0.9 })
          )
        );
        paper.position.set(0, 1.55, 0.08);
        objGroup.add(postL, postR, board, paper);
        circles.push({ x: def.x, z: def.z, radius: def.radius });
      }

      const highlightRing = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.8, 28),
        this.tracker.trackMaterial(
          new THREE.MeshBasicMaterial({
            color: def.type === 'door' ? 0x6ee7b7 : 0xf5b84c,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      highlightRing.rotation.x = -Math.PI / 2;
      highlightRing.position.y = 0.08;
      objGroup.add(highlightRing);

      root.add(objGroup);
      out.push({
        def,
        group: objGroup,
        activated: false,
        highlightRing,
      });
    }
  }
}
