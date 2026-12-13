import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { CircleCollider } from '../../physics/CollisionSystem';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import {
  FOREST_LANDMARKS,
  getDistanceToForestPath,
  getForestTerrainHeight,
  getStreamCenterZ,
} from './TerrainManager';

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: number;
}

interface BushPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: number;
}

interface GrassPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
}

const QUALITY_COUNTS: Record<
  GraphicsQuality,
  { trees: number; bushes: number; grass: number; castShadows: boolean }
> = {
  high: { trees: 148, bushes: 105, grass: 210, castShadows: true },
  balanced: { trees: 92, bushes: 62, grass: 105, castShadows: true },
  performance: { trees: 48, bushes: 26, grass: 36, castShadows: false },
};

/**
 * Mobile-optimized instanced forest vegetation (only 5 draw calls for the entire forest!).
 * Scales tree, bush, grass density and shadow casting automatically across
 * HIGH, BALANCED, and PERFORMANCE presets.
 */
export class VegetationManager {
  readonly root = new THREE.Group();
  readonly trunkMaterial: THREE.MeshStandardMaterial;
  readonly foliageLowerMaterial: THREE.MeshStandardMaterial;
  readonly foliageUpperMaterial: THREE.MeshStandardMaterial;
  readonly bushMaterial: THREE.MeshStandardMaterial;
  readonly grassMaterial: THREE.MeshStandardMaterial;

  private readonly trunkMesh: THREE.InstancedMesh;
  private readonly canopyLowerMesh: THREE.InstancedMesh;
  private readonly canopyUpperMesh: THREE.InstancedMesh;
  private readonly bushMesh: THREE.InstancedMesh;
  private readonly grassMesh: THREE.InstancedMesh;

  private readonly trees: TreePlacement[] = [];
  private readonly bushes: BushPlacement[] = [];
  private readonly grassTufts: GrassPlacement[] = [];
  private readonly colliders: CircleCollider[] = [];

  constructor(tracker: ResourceTracker, initialQuality: GraphicsQuality, isSoftwareGl: boolean) {
    this.root.name = 'ForestVegetation';

    this.generateDeterministicPlacements();

    this.trunkMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x5c422c,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    this.foliageLowerMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x2f6838,
        roughness: 0.85,
        metalness: 0.02,
        flatShading: true,
      })
    );

    this.foliageUpperMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x458845,
        roughness: 0.82,
        metalness: 0.02,
        flatShading: true,
      })
    );

    this.bushMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b7a3d,
        roughness: 0.88,
        metalness: 0.01,
        flatShading: true,
      })
    );

    this.grassMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x6ba64c,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    );

    // Reusable low-poly stylized geometries
    const trunkGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.24, 0.42, 2.7, 6));
    trunkGeo.translate(0, 1.35, 0);

    const lowerCanopyGeo = tracker.trackGeometry(new THREE.ConeGeometry(2.05, 3.8, 7));
    lowerCanopyGeo.translate(0, 3.85, 0);

    const upperCanopyGeo = tracker.trackGeometry(new THREE.ConeGeometry(1.42, 3.1, 7));
    upperCanopyGeo.translate(0, 5.75, 0);

    const bushGeo = tracker.trackGeometry(new THREE.DodecahedronGeometry(0.76, 0));
    bushGeo.scale(1.25, 0.72, 1.25);
    bushGeo.translate(0, 0.45, 0);

    const grassGeo = tracker.trackGeometry(new THREE.ConeGeometry(0.32, 0.68, 4));
    grassGeo.translate(0, 0.34, 0);

    const maxTrees = this.trees.length;
    const maxBushes = this.bushes.length;
    const maxGrass = this.grassTufts.length;

    this.trunkMesh = new THREE.InstancedMesh(trunkGeo, this.trunkMaterial, maxTrees);
    this.canopyLowerMesh = new THREE.InstancedMesh(lowerCanopyGeo, this.foliageLowerMaterial, maxTrees);
    this.canopyUpperMesh = new THREE.InstancedMesh(upperCanopyGeo, this.foliageUpperMaterial, maxTrees);
    this.bushMesh = new THREE.InstancedMesh(bushGeo, this.bushMaterial, maxBushes);
    this.grassMesh = new THREE.InstancedMesh(grassGeo, this.grassMaterial, maxGrass);

    this.populateInstances();

    this.trunkMesh.receiveShadow = true;
    this.canopyLowerMesh.receiveShadow = true;
    this.canopyUpperMesh.receiveShadow = true;
    this.bushMesh.receiveShadow = true;

    this.root.add(
      this.trunkMesh,
      this.canopyLowerMesh,
      this.canopyUpperMesh,
      this.bushMesh,
      this.grassMesh
    );

    this.applyQuality(initialQuality, isSoftwareGl);
    tracker.trackObject(this.root);
  }

  private generateDeterministicPlacements(): void {
    let seed = 88321;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const isClearForTree = (x: number, z: number): boolean => {
      // Keep dungeon entrance courtyard open
      if (Math.hypot(x, z - 25.5) < 9.5) return false;
      // Keep exploration trails walkable
      if (getDistanceToForestPath(x, z) < 3.6) return false;
      // Keep stream bed and bridge clear
      if (Math.abs(z - getStreamCenterZ(x)) < 5.0) return false;
      if (Math.abs(x) < 5.2 && z > -18 && z < -6) return false;
      // Keep landmark clearings open
      for (const lm of FOREST_LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < Math.max(6.2, lm.radius * 0.65)) {
          return false;
        }
      }
      // Avoid crowding existing trees
      for (let i = 0; i < this.trees.length; i++) {
        const dx = this.trees[i].x - x;
        const dz = this.trees[i].z - z;
        if (dx * dx + dz * dz < 16.0) return false;
      }
      return true;
    };

    // Place up to 148 natural trees (sorted so core perimeter & scenic trees appear even in Performance mode)
    let attempts = 0;
    while (this.trees.length < QUALITY_COUNTS.high.trees && attempts < 2200) {
      attempts++;
      const x = (rand() * 2 - 1) * 53;
      const z = -56 + rand() * 83;
      if (!isClearForTree(x, z)) continue;

      const y = getForestTerrainHeight(x, z);
      const scale = 0.84 + rand() * 0.56;
      const rotY = rand() * Math.PI * 2;
      const tint = rand();
      this.trees.push({ x, y, z, scale, rotY, tint });
    }

    // Place bushes tucked near trees, boulders, and path edges
    attempts = 0;
    while (this.bushes.length < QUALITY_COUNTS.high.bushes && attempts < 1400) {
      attempts++;
      const x = (rand() * 2 - 1) * 50;
      const z = -54 + rand() * 79;
      if (getDistanceToForestPath(x, z) < 2.5) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 3.6) continue;
      if (Math.hypot(x, z - 26) < 7.5) continue;
      const y = getForestTerrainHeight(x, z);
      this.bushes.push({
        x,
        y,
        z,
        scale: 0.7 + rand() * 0.65,
        rotY: rand() * Math.PI * 2,
        tint: rand(),
      });
    }

    // Place grass tufts scattered across meadows
    attempts = 0;
    while (this.grassTufts.length < QUALITY_COUNTS.high.grass && attempts < 1600) {
      attempts++;
      const x = (rand() * 2 - 1) * 48;
      const z = -52 + rand() * 76;
      if (getDistanceToForestPath(x, z) < 1.9) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 3.2) continue;
      const y = getForestTerrainHeight(x, z);
      this.grassTufts.push({
        x,
        y,
        z,
        scale: 0.65 + rand() * 0.75,
        rotY: rand() * Math.PI * 2,
      });
    }
  }

  private populateInstances(): void {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      dummy.position.set(t.x, t.y - 0.12, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale * (0.94 + t.tint * 0.22), t.scale);
      dummy.updateMatrix();

      this.trunkMesh.setMatrixAt(i, dummy.matrix);
      this.canopyLowerMesh.setMatrixAt(i, dummy.matrix);
      this.canopyUpperMesh.setMatrixAt(i, dummy.matrix);

      // Subtle warm/cool woodland foliage tint variation per tree
      color.setHSL(0.32 + (t.tint - 0.5) * 0.06, 0.36, 0.42 + t.tint * 0.14);
      this.canopyLowerMesh.setColorAt(i, color);
      color.setHSL(0.3 + (t.tint - 0.5) * 0.06, 0.4, 0.48 + t.tint * 0.15);
      this.canopyUpperMesh.setColorAt(i, color);
    }

    for (let i = 0; i < this.bushes.length; i++) {
      const b = this.bushes[i];
      dummy.position.set(b.x, b.y - 0.08, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.setScalar(b.scale);
      dummy.updateMatrix();
      this.bushMesh.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.31 + (b.tint - 0.5) * 0.07, 0.38, 0.44 + b.tint * 0.12);
      this.bushMesh.setColorAt(i, color);
    }

    for (let i = 0; i < this.grassTufts.length; i++) {
      const g = this.grassTufts[i];
      dummy.position.set(g.x, g.y - 0.04, g.z);
      dummy.rotation.set(0, g.rotY, 0);
      dummy.scale.set(g.scale, g.scale * 0.9, g.scale);
      dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, dummy.matrix);
    }

    this.trunkMesh.instanceMatrix.needsUpdate = true;
    this.canopyLowerMesh.instanceMatrix.needsUpdate = true;
    this.canopyUpperMesh.instanceMatrix.needsUpdate = true;
    this.bushMesh.instanceMatrix.needsUpdate = true;
    this.grassMesh.instanceMatrix.needsUpdate = true;

    if (this.canopyLowerMesh.instanceColor) this.canopyLowerMesh.instanceColor.needsUpdate = true;
    if (this.canopyUpperMesh.instanceColor) this.canopyUpperMesh.instanceColor.needsUpdate = true;
    if (this.bushMesh.instanceColor) this.bushMesh.instanceColor.needsUpdate = true;
  }

  /**
   * Updates active instanced counts, shadow flags, and tree trunk colliders for the chosen preset.
   */
  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): CircleCollider[] {
    const cfg = QUALITY_COUNTS[quality];
    const treeCount = Math.min(this.trees.length, cfg.trees);
    const bushCount = Math.min(this.bushes.length, cfg.bushes);
    const grassCount = Math.min(this.grassTufts.length, cfg.grass);

    this.trunkMesh.count = treeCount;
    this.canopyLowerMesh.count = treeCount;
    this.canopyUpperMesh.count = treeCount;
    this.bushMesh.count = bushCount;
    this.grassMesh.count = grassCount;

    const allowShadows = cfg.castShadows && !isSoftwareGl;
    this.trunkMesh.castShadow = allowShadows;
    this.canopyLowerMesh.castShadow = allowShadows;
    this.canopyUpperMesh.castShadow = allowShadows;
    this.bushMesh.castShadow = false;
    this.grassMesh.castShadow = false;

    this.colliders.length = 0;
    for (let i = 0; i < treeCount; i++) {
      const t = this.trees[i];
      this.colliders.push({
        x: t.x,
        z: t.z,
        radius: 0.45 * t.scale,
      });
    }
    return this.colliders;
  }

  getActiveColliders(): CircleCollider[] {
    return this.colliders;
  }
}
