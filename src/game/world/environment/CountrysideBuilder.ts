import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { OutdoorTextureBundle } from './OutdoorMaterials';

export interface CountrysideMaterials {
  meadow: THREE.MeshStandardMaterial;
  stoneMasonry: THREE.MeshStandardMaterial;
  copingStone: THREE.MeshStandardMaterial;
  woodPlank: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
}

interface ScatterField {
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
}

/** Wheat & grain patch layouts sitting just beyond the village perimeter walls. */
const WHEAT_FIELDS: ScatterField[] = [
  { x: -52, z: 28, w: 32, d: 24, rot: 0.08 },
  { x: 52, z: 34, w: 28, d: 22, rot: -0.12 },
  { x: -54, z: -28, w: 30, d: 24, rot: 0.16 },
  { x: 54, z: -26, w: 28, d: 22, rot: -0.08 },
  { x: 10, z: 54, w: 28, d: 20, rot: 0.04 },
  { x: -14, z: -54, w: 30, d: 20, rot: -0.06 },
];

/**
 * Builds the cozy rolling countryside surrounding Oakridge Village:
 * - Winding sun-baked dirt cart paths with instanced split-rail wooden fences
 * - Golden wheat fields (one InstancedMesh of wheat tufts + tiled field beds)
 * - Rolling low-poly green hills, haystacks and farmstead cottages
 * - Two landmark windmills with slow-turning lattice sails
 * - Clusters of stylized low-poly broadleaf trees
 *
 * Everything repeated uses THREE.InstancedMesh with shared 256px procedural textures,
 * keeping the whole countryside under ~20 draw calls on 4 GB RAM Android devices.
 */
export class CountrysideBuilder {
  private readonly wheatMat: THREE.MeshStandardMaterial;
  private readonly wheatStalkMat: THREE.MeshStandardMaterial;
  private readonly dirtPathMat: THREE.MeshStandardMaterial;
  private readonly hayMat: THREE.MeshStandardMaterial;
  private readonly hillMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly sailMat: THREE.MeshStandardMaterial;
  private readonly cottagePlasterMat: THREE.MeshStandardMaterial;
  private readonly cottageRoofMat: THREE.MeshStandardMaterial;
  private readonly treeLeafMat: THREE.MeshStandardMaterial;
  private readonly treeLeafTopMat: THREE.MeshStandardMaterial;

  private readonly wheatInstances: THREE.InstancedMesh;
  private readonly wheatBedInstances: THREE.InstancedMesh;
  private readonly treeCounts: THREE.InstancedMesh[] = [];
  private readonly sailGroups: THREE.Group[] = [];
  private readonly windmillHubs: THREE.Group[] = [];

  private readonly maxWheatCount: number;
  private readonly maxTreeCount: number;
  private readonly shared: CountrysideMaterials;

  constructor(
    private readonly tracker: ResourceTracker,
    private readonly textures: OutdoorTextureBundle,
    shared: CountrysideMaterials,
    _quality: GraphicsQuality
  ) {
    this.shared = shared;
    this.wheatMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc9a04a,
        map: textures.wheatField ?? null,
        emissive: 0x2a1c03,
        emissiveIntensity: 0.16,
        roughness: 0.82,
        metalness: 0.02,
      })
    );

    this.wheatStalkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd6ae52,
        emissive: 0x2e2104,
        emissiveIntensity: 0.18,
        roughness: 0.74,
        metalness: 0.02,
        flatShading: true,
      })
    );

    this.dirtPathMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe0b98a,
        map: textures.dirtCartPath ?? null,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    this.hayMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xe8c069,
        map: textures.hayStraw ?? null,
        emissive: 0x2a1e04,
        emissiveIntensity: 0.18,
        roughness: 0.86,
      })
    );

    this.hillMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      })
    );

    // Weathered verdigris copper domes & windmill caps (screenshot's green roofs)
    this.copperMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4d9b7a,
        roughness: 0.58,
        metalness: 0.28,
        flatShading: true,
      })
    );

    this.sailMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf3e6c8,
        roughness: 0.76,
        metalness: 0.02,
        flatShading: true,
      })
    );

    this.cottagePlasterMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf0e4cc,
        map: textures.plasterTimber ?? null,
        bumpMap: textures.plasterTimberBump ?? null,
        bumpScale: 0.14,
        roughness: 0.86,
      })
    );

    this.cottageRoofMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x9a5238,
        map: textures.roofShingle ?? null,
        bumpMap: textures.roofShingleBump ?? null,
        bumpScale: 0.2,
        roughness: 0.72,
      })
    );

    this.treeLeafMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3f7a34, roughness: 0.88, flatShading: true })
    );
    this.treeLeafTopMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x74a844, roughness: 0.82, flatShading: true })
    );

    // Shared geometries for the repeated countryside props
    this.maxWheatCount = 1100;
    const stalkGeo = tracker.trackGeometry(this.createWheatTuftGeometry());
    this.wheatInstances = new THREE.InstancedMesh(stalkGeo, this.wheatStalkMat, this.maxWheatCount);
    this.wheatInstances.name = 'CountrysideWheatTufts';
    this.wheatInstances.castShadow = false;
    this.wheatInstances.receiveShadow = false;
    this.wheatInstances.frustumCulled = false;

    const bedGeo = tracker.trackGeometry(new THREE.PlaneGeometry(1, 1));
    this.wheatBedInstances = new THREE.InstancedMesh(
      bedGeo,
      this.wheatMat,
      WHEAT_FIELDS.length
    );
    this.wheatBedInstances.name = 'CountrysideWheatFields';

    this.maxTreeCount = 26;
    const trunkGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.3, 0.48, 3.0, 7));
    trunkGeo.translate(0, 1.5, 0);
    const puffGeo = tracker.trackGeometry(new THREE.IcosahedronGeometry(2.0, 1));
    const topGeo = tracker.trackGeometry(new THREE.IcosahedronGeometry(1.6, 1));

    const trunkInst = new THREE.InstancedMesh(trunkGeo, shared.darkTimber, this.maxTreeCount);
    const puffInst = new THREE.InstancedMesh(puffGeo, this.treeLeafMat, this.maxTreeCount);
    const topInst = new THREE.InstancedMesh(topGeo, this.treeLeafTopMat, this.maxTreeCount);
    for (const inst of [trunkInst, puffInst, topInst]) {
      inst.name = 'CountrysideTreeCluster';
      inst.frustumCulled = false;
    }
    this.treeCounts.push(trunkInst, puffInst, topInst);

    this.scatterTrees(puffGeo, topGeo);
  }

  build(root: THREE.Group, quality: GraphicsQuality): void {
    const group = new THREE.Group();
    group.name = 'OakridgeCountryside';

    this.buildHills(group);
    this.buildWheatFields(group);
    this.buildCartPathsAndFences(group);
    this.buildHaystacks(group);
    this.buildWindmills(group);
    this.buildFarmstead(group);
    group.add(this.wheatInstances, this.wheatBedInstances, ...this.treeCounts);

    root.add(group);
    this.applyQuality(quality);
  }

  setQuality(quality: GraphicsQuality): void {
    this.applyQuality(quality);
  }

  update(elapsed: number): void {
    for (let i = 0; i < this.sailGroups.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.sailGroups[i].rotation.z = elapsed * (0.26 + i * 0.045) * dir + i * 1.2;
    }
  }

  // ---------------------------------------------------------------- builders

  private buildHills(root: THREE.Group): void {
    const geo = this.tracker.trackGeometry(new THREE.IcosahedronGeometry(1, 1));
    const count = 34;
    const inst = new THREE.InstancedMesh(geo, this.hillMat, count);
    inst.name = 'CountrysideRollingHills';
    inst.receiveShadow = false;
    inst.castShadow = false;
    inst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let seed = 3317;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const near = i >= 22;
      // 22 far rolling hills + 12 low grassy mounds just beyond the walls that
      // break up the flat meadow band visible through the gate arches.
      const angle = (i / count) * Math.PI * 2 + rand() * 0.22;
      const radius = near ? 49 + rand() * 15 : 64 + rand() * 42;
      const sx = near ? 9 + rand() * 8 : 20 + rand() * 16;
      const sy = near ? 1.8 + rand() * 3.0 : 4 + rand() * 8;
      const sz = near ? 8 + rand() * 6 : 14 + rand() * 10;
      dummy.position.set(Math.cos(angle) * radius, -0.9, Math.sin(angle) * radius);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      // Varied lush-green hill tinting keeps the low-poly facets readable
      color.setHSL(0.245 + rand() * 0.05, 0.42 + rand() * 0.16, 0.26 + rand() * 0.1);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  private buildWheatFields(root: THREE.Group): void {
    const dummy = new THREE.Object3D();
    let seed = 7717;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Tiled field beds anchor the golden crop patches to the meadow
    WHEAT_FIELDS.forEach((field, i) => {
      dummy.position.set(field.x, 0.014, field.z);
      dummy.rotation.set(-Math.PI / 2, 0, field.rot);
      dummy.scale.set(field.w, field.d, 1);
      dummy.updateMatrix();
      this.wheatBedInstances.setMatrixAt(i, dummy.matrix);
    });
    this.wheatBedInstances.instanceMatrix.needsUpdate = true;
    this.wheatBedInstances.receiveShadow = true;
    this.wheatBedInstances.computeBoundingSphere();

    // Build the full instance field once; applyQuality() trims the visible budget
    const target = this.maxWheatCount;
    let n = 0;
    for (let i = 0; i < target; i++) {
      const field = WHEAT_FIELDS[i % WHEAT_FIELDS.length];
      const lx = (rand() - 0.5) * field.w * 0.94;
      const lz = (rand() - 0.5) * field.d * 0.94;
      const cos = Math.cos(field.rot);
      const sin = Math.sin(field.rot);
      const x = field.x + lx * cos - lz * sin;
      const z = field.z + lx * sin + lz * cos;
      dummy.position.set(x, 0.02, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.16);
      const s = 0.8 + rand() * 0.55;
      dummy.scale.set(s, s * (0.85 + rand() * 0.5), s);
      dummy.updateMatrix();
      this.wheatInstances.setMatrixAt(n++, dummy.matrix);
    }
    this.wheatInstances.count = n;
    this.wheatInstances.instanceMatrix.needsUpdate = true;
    this.wheatInstances.computeBoundingSphere();
    root.add(this.wheatInstances, this.wheatBedInstances);
  }

  private buildCartPathsAndFences(root: THREE.Group): void {
    const southPath = [
      new THREE.Vector3(0, 0, 45),
      new THREE.Vector3(5.5, 0, 52),
      new THREE.Vector3(-3, 0, 60),
      new THREE.Vector3(-15, 0, 67),
      new THREE.Vector3(-29, 0, 75),
      new THREE.Vector3(-42, 0, 86),
    ];
    const northPath = [
      new THREE.Vector3(0, 0, -39),
      new THREE.Vector3(9, 0, -47),
      new THREE.Vector3(24, 0, -53),
      new THREE.Vector3(38, 0, -62),
      new THREE.Vector3(52, 0, -72),
    ];

    const ribbons = [
      this.createPathRibbon(southPath, 4.4),
      this.createPathRibbon(northPath, 3.6),
    ];
    const merged = mergeGeometries(ribbons, false);
    for (const r of ribbons) r.dispose();
    if (merged) {
      const mesh = new THREE.Mesh(this.tracker.trackGeometry(merged), this.dirtPathMat);
      mesh.name = 'CountrysideDirtCartPaths';
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    // Split-rail fences line both cart paths (2 InstancedMesh draw calls total)
    const postGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.16, 1.16, 0.16));
    postGeo.translate(0, 0.58, 0);
    const railGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.14, 1.0));

    const postMatrices: THREE.Matrix4[] = [];
    const railMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (const points of [southPath, northPath]) {
      const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
      const width = points === southPath ? 4.4 : 3.6;
      const steps = points === southPath ? 26 : 20;
      for (const side of [-1, 1]) {
        let prev: THREE.Vector3 | null = null;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const p = curve.getPoint(t);
          const tangent = curve.getTangent(t);
          const nx = -tangent.z;
          const nz = tangent.x;
          const len = Math.hypot(nx, nz) || 1;
          const offset = width * 0.5 + 0.5;
          const x = p.x + (nx / len) * offset * side;
          const z = p.z + (nz / len) * offset * side;

          dummy.position.set(x, 0, z);
          dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          postMatrices.push(dummy.matrix.clone());

          const current = new THREE.Vector3(x, 0, z);
          if (prev) {
            const mid = prev.clone().add(current).multiplyScalar(0.5);
            const dx = current.x - prev.x;
            const dz = current.z - prev.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.01) {
              for (const railY of [0.42, 0.86]) {
                dummy.position.set(mid.x, railY, mid.z);
                dummy.rotation.set(0, Math.atan2(dx, dz), 0);
                dummy.scale.set(1, 1, dist);
                dummy.updateMatrix();
                railMatrices.push(dummy.matrix.clone());
              }
            }
          }
          prev = current;
        }
      }
    }

    const posts = new THREE.InstancedMesh(postGeo, this.darkTimber, postMatrices.length);
    posts.name = 'CountrysideFencePosts';
    const rails = new THREE.InstancedMesh(railGeo, this.woodPlank, railMatrices.length);
    rails.name = 'CountrysideFenceRails';
    postMatrices.forEach((m, i) => posts.setMatrixAt(i, m));
    railMatrices.forEach((m, i) => rails.setMatrixAt(i, m));
    posts.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    posts.computeBoundingSphere();
    rails.computeBoundingSphere();
    posts.castShadow = false;
    rails.castShadow = false;
    root.add(posts, rails);
  }

  private buildHaystacks(root: THREE.Group): void {
    const cylinder = new THREE.CylinderGeometry(1.15, 1.3, 1.5, 10);
    cylinder.translate(0, 0.75, 0);
    const cap = new THREE.ConeGeometry(1.34, 1.5, 10);
    cap.translate(0, 2.2, 0);
    const merged = mergeGeometries([cylinder, cap], false);
    cylinder.dispose();
    cap.dispose();
    if (!merged) return;
    const geo = this.tracker.trackGeometry(merged);

    const spots = [
      [-44, 40, 1.0],
      [-38, 34.5, 0.85],
      [46, 44, 1.1],
      [52, 38, 0.9],
      [-46, -18, 0.95],
      [48, -26, 1.0],
      [12, 54, 1.05],
      [-30, 60, 0.92],
    ];
    const inst = new THREE.InstancedMesh(geo, this.hayMat, spots.length);
    inst.name = 'CountrysideHaystacks';
    const dummy = new THREE.Object3D();
    spots.forEach(([x, z, s], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  private buildWindmills(root: THREE.Group): void {
    const windmills = [
      { x: -44, z: 46, scale: 1.35, yaw: Math.PI * 0.15 },
      { x: 40, z: -48, scale: 1.25, yaw: -Math.PI * 0.65 },
      { x: 56, z: 18, scale: 1.05, yaw: -Math.PI * 0.35 },
    ];

    // Tapered stone towers (single InstancedMesh across both windmills)
    const towerGeo = this.tracker.trackGeometry(
      new THREE.CylinderGeometry(2.0, 2.9, 17.0, 8)
    );
    towerGeo.translate(0, 8.5, 0);
    const towers = new THREE.InstancedMesh(towerGeo, this.stoneMasonry, windmills.length);
    towers.name = 'CountrysideWindmillTowers';
    towers.castShadow = false;
    towers.receiveShadow = true;

    // Wooden gallery & copper cap
    const capGeo = this.tracker.trackGeometry(new THREE.ConeGeometry(3.1, 3.4, 8));
    capGeo.translate(0, 18.7, 0);
    const caps = new THREE.InstancedMesh(capGeo, this.copperMat, windmills.length);
    caps.name = 'CountrysideWindmillCaps';

    const dummy = new THREE.Object3D();
    windmills.forEach((w, i) => {
      dummy.position.set(w.x, 0, w.z);
      dummy.rotation.set(0, w.yaw, 0);
      dummy.scale.setScalar(w.scale);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);
      caps.setMatrixAt(i, dummy.matrix);
    });
    towers.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    caps.computeBoundingSphere();
    root.add(towers, caps);

    // Shared lattice sail blade geometry (frame + cloth strips merged once)
    const bladeGeo = this.tracker.trackGeometry(this.createSailBladeGeometry());
    const hubGeo = this.tracker.trackGeometry(
      new THREE.CylinderGeometry(0.34, 0.34, 0.7, 8)
    );
    hubGeo.rotateX(Math.PI / 2);

    for (const w of windmills) {
      const hub = new THREE.Group();
      hub.position.set(w.x, 18.2 * w.scale, w.z);
      hub.rotation.y = w.yaw;
      hub.scale.setScalar(w.scale);
      root.add(hub);

      const hubCore = new THREE.Mesh(hubGeo, this.darkTimber);
      hub.add(hubCore);
      this.windmillHubs.push(hub);

      const sails = new THREE.Group();
      const blades = new THREE.InstancedMesh(bladeGeo, this.sailMat, 4);
      blades.name = 'CountrysideWindmillSails';
      const bladeDummy = new THREE.Object3D();
      for (let b = 0; b < 4; b++) {
        bladeDummy.position.set(0, 0, 0.18);
        bladeDummy.rotation.set(0, 0, (b / 4) * Math.PI * 2);
        bladeDummy.updateMatrix();
        blades.setMatrixAt(b, bladeDummy.matrix);
      }
      blades.instanceMatrix.needsUpdate = true;
      blades.computeBoundingSphere();
      sails.add(blades);
      hub.add(sails);
      this.sailGroups.push(sails);
    }
  }

  private buildFarmstead(root: THREE.Group): void {
    const g = new THREE.Group();
    g.name = 'CountrysideFarmstead';
    g.position.set(-44, 0, 38);
    g.rotation.y = 0.5;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 7), this.cottagePlasterMat);
    wall.position.y = 2.1;
    wall.castShadow = false;
    wall.receiveShadow = true;
    g.add(wall);

    // Gabled shingled roof (triangular prism)
    const roofGeo = new THREE.CylinderGeometry(3.05, 3.05, 10.4, 3, 1);
    roofGeo.rotateZ(Math.PI / 2);
    roofGeo.rotateY(Math.PI / 6);
    const roof = new THREE.Mesh(roofGeo, this.cottageRoofMat);
    roof.position.set(0, 5.65, 0);
    roof.scale.set(1, 1, 1.25);
    g.add(roof);

    // Chunky timber corner posts & lintel
    for (const sx of [-4.55, 4.55]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.3, 0.32), this.darkTimber);
      post.position.set(sx, 2.15, 3.55);
      g.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.34, 0.34), this.darkTimber);
    lintel.position.set(0, 3.95, 3.55);
    g.add(lintel);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.0, 5.6, 1.0), this.stoneMasonry);
    chimney.position.set(3.4, 5.4, -1.6);
    g.add(chimney);

    root.add(g);
  }

  // ----------------------------------------------------------------- helpers

  private scatterTrees(puffGeo: THREE.BufferGeometry, topGeo: THREE.BufferGeometry): void {
    let seed = 5279;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const dummy = new THREE.Object3D();
    const [trunkInst, puffInst, topInst] = this.treeCounts;

    for (let i = 0; i < this.maxTreeCount; i++) {
      const angle = (i / this.maxTreeCount) * Math.PI * 2 + rand() * 0.18;
      const radius = 50 + rand() * 30;
      const s = 0.85 + rand() * 0.65;
      dummy.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);
      puffInst.setMatrixAt(i, dummy.matrix);
      topInst.setMatrixAt(i, dummy.matrix);
    }
    for (const inst of [trunkInst, puffInst, topInst]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }

    // Canopy puffs are positioned in geometry space (cheap shared geometry trick)
    puffGeo.scale(1.35, 0.8, 1.25);
    puffGeo.translate(0, 3.8, 0);
    topGeo.scale(1.1, 0.78, 1.15);
    topGeo.translate(0.5, 5.0, 0.3);
  }

  private createWheatTuftGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const blade = new THREE.ConeGeometry(0.06, 1.15 + (i % 3) * 0.22, 3);
      const angle = (i / 5) * Math.PI * 2;
      blade.translate(Math.cos(angle) * 0.16, 0.6, Math.sin(angle) * 0.16);
      blade.rotateZ((i % 2 === 0 ? 1 : -1) * 0.08);
      parts.push(blade);
    }
    // Chunky wheat heads at the tips
    for (let i = 0; i < 3; i++) {
      const head = new THREE.ConeGeometry(0.085, 0.3, 4);
      head.translate((i - 1) * 0.14, 1.34, (i === 1 ? 0.12 : 0));
      parts.push(head);
    }
    const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    for (const p of parts) p.dispose();
    return merged;
  }

  private createSailBladeGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const spar = new THREE.BoxGeometry(0.3, 6.6, 0.14);
    spar.translate(0, 3.5, 0);
    parts.push(spar);

    const cross = new THREE.BoxGeometry(1.15, 0.12, 0.1);
    for (let i = 0; i < 6; i++) {
      const slat = cross.clone();
      slat.translate(0, 1.1 + i * 1.0, 0);
      parts.push(slat);
    }
    const cloth = new THREE.BoxGeometry(0.92, 5.4, 0.06);
    cloth.translate(0.55, 3.9, -0.03);
    parts.push(cloth);

    const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
    for (const p of parts) p.dispose();
    return merged;
  }

  private createPathRibbon(points: THREE.Vector3[], width: number): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
    const samples = 56;
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const nx = -tangent.z;
      const nz = tangent.x;
      const len = Math.hypot(nx, nz) || 1;
      const ox = (nx / len) * width * 0.5;
      const oz = (nz / len) * width * 0.5;

      vertices.push(p.x + ox, 0.022, p.z + oz, p.x - ox, 0.022, p.z - oz);
      uvs.push(0, t * 9, 1, t * 9);
      normals.push(0, 1, 0, 0, 1, 0);

      if (i < samples) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  private applyQuality(quality: GraphicsQuality): void {
    const preset = GRAPHICS_PRESETS[quality];
    const density = preset.propDensity;
    const wheatTarget = Math.floor(this.maxWheatCount * Math.max(0.22, density * 0.9));
    this.wheatInstances.count = Math.min(wheatTarget, this.maxWheatCount);
    this.wheatInstances.visible = preset.countrysideEnabled;

    const treeCount = Math.floor(this.maxTreeCount * Math.max(0.35, density));
    for (const inst of this.treeCounts) {
      inst.count = treeCount;
      inst.visible = preset.countrysideEnabled;
    }

    this.wheatBedInstances.visible = preset.countrysideEnabled;
  }

  // Shared village material aliases keep per-prop materials at a bare minimum
  private get darkTimber(): THREE.Material {
    return this.shared.darkTimber;
  }

  private get stoneMasonry(): THREE.Material {
    return this.shared.stoneMasonry;
  }

  private get woodPlank(): THREE.Material {
    return this.shared.woodPlank;
  }
}
