import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { CircleCollider } from '../../physics/CollisionSystem';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import {
  FOREST_LANDMARKS,
  getForestTerrainHeight,
  getStreamCenterZ,
  isOnForestPath,
} from './TerrainManager';

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: THREE.Color;
  radius: number;
}

interface PalmPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  lean: number;
  tint: THREE.Color;
  radius: number;
}

interface ScatterPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: THREE.Color;
}

const QUALITY_COUNTS: Record<
  GraphicsQuality,
  { trees: number; palms: number; bushes: number; ferns: number; grass: number }
> = {
  high: { trees: 135, palms: 36, bushes: 95, ferns: 110, grass: 320 },
  balanced: { trees: 95, palms: 24, bushes: 65, ferns: 72, grass: 195 },
  performance: { trees: 58, palms: 14, bushes: 38, ferns: 40, grass: 90 },
};

/**
 * High-performance instanced lush fantasy forest vegetation manager.
 * Combines layered broadleaf/pine canopy trees, curved tropical palms with radiating frond crowns,
 * broadleaf fern clusters, flowering shrubs, and dense meadow grass tufts across 3 quality presets.
 */
export class VegetationManager {
  readonly root = new THREE.Group();

  // Exposed materials for smooth weather frost/snow/wetness tinting
  readonly foliageLowerMaterial: THREE.MeshStandardMaterial;
  readonly foliageUpperMaterial: THREE.MeshStandardMaterial;
  readonly palmFrondMaterial: THREE.MeshStandardMaterial;
  readonly bushMaterial: THREE.MeshStandardMaterial;
  readonly grassMaterial: THREE.MeshStandardMaterial;

  private readonly trunkInst: THREE.InstancedMesh;
  private readonly foliageLowerInst: THREE.InstancedMesh;
  private readonly foliageUpperInst: THREE.InstancedMesh;
  private readonly palmTrunkInst: THREE.InstancedMesh;
  private readonly palmCrownInst: THREE.InstancedMesh;
  private readonly bushInst: THREE.InstancedMesh;
  private readonly fernInst: THREE.InstancedMesh;
  private readonly grassInst: THREE.InstancedMesh;

  private readonly treePlacements: TreePlacement[] = [];
  private readonly palmPlacements: PalmPlacement[] = [];
  private readonly bushPlacements: ScatterPlacement[] = [];
  private readonly fernPlacements: ScatterPlacement[] = [];
  private readonly grassPlacements: ScatterPlacement[] = [];
  private activeTreeCount = 135;
  private activePalmCount = 36;

  constructor(
    tracker: ResourceTracker,
    initialQuality: GraphicsQuality,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'ForestVegetation';

    this.generatePlacements();

    // Shared vegetation PBR materials with rich lush tropical-fantasy emerald tones
    const trunkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x5c402c,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    const palmTrunkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x7b5c3e,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    this.foliageLowerMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.02,
        flatShading: true,
      })
    );
    this.foliageUpperMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.02,
        flatShading: true,
      })
    );
    this.palmFrondMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.03,
        side: THREE.DoubleSide,
        flatShading: true,
      })
    );
    this.bushMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.02,
        flatShading: true,
      })
    );
    this.grassMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x589844,
        roughness: 0.88,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );

    // 1. Broadleaf & fantasy conifer canopy trees
    const trunkGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.24, 0.42, 3.1, 7));
    trunkGeo.translate(0, 1.55, 0);

    const lowerCanopyGeo = tracker.trackGeometry(new THREE.DodecahedronGeometry(2.15, 1));
    lowerCanopyGeo.scale(1.12, 0.76, 1.12);
    lowerCanopyGeo.translate(0, 4.15, 0);

    const upperCanopyGeo = tracker.trackGeometry(new THREE.DodecahedronGeometry(1.52, 1));
    upperCanopyGeo.scale(1.05, 0.84, 1.05);
    upperCanopyGeo.translate(0.18, 5.75, -0.1);

    const maxTrees = this.treePlacements.length;
    this.trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
    this.foliageLowerInst = new THREE.InstancedMesh(
      lowerCanopyGeo,
      this.foliageLowerMaterial,
      maxTrees
    );
    this.foliageUpperInst = new THREE.InstancedMesh(
      upperCanopyGeo,
      this.foliageUpperMaterial,
      maxTrees
    );

    // 2. Curved tropical palm trees (tapered ringed trunk + starburst frond canopy)
    const palmTrunkGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.16, 0.34, 5.2, 7, 5));
    const ptPos = palmTrunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ptPos.count; i++) {
      const y = Math.max(0, ptPos.getY(i) + 2.6);
      const t = Math.max(0, Math.min(1, y / 5.2));
      ptPos.setY(i, y);
      ptPos.setX(i, ptPos.getX(i) + Math.pow(t, 1.8) * 0.95);
    }
    palmTrunkGeo.computeVertexNormals();

    const palmCrownGeo = this.createPalmCrownGeometry(tracker);
    const maxPalms = this.palmPlacements.length;
    this.palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, maxPalms);
    this.palmCrownInst = new THREE.InstancedMesh(
      palmCrownGeo,
      this.palmFrondMaterial,
      maxPalms
    );

    // 3. Lush flowering bushes
    const bushGeo = tracker.trackGeometry(new THREE.DodecahedronGeometry(0.88, 1));
    bushGeo.scale(1.22, 0.72, 1.15);
    bushGeo.translate(0, 0.42, 0);
    this.bushInst = new THREE.InstancedMesh(bushGeo, this.bushMaterial, this.bushPlacements.length);

    // 4. Broadleaf tropical fern rosettes
    const fernGeo = this.createFernClusterGeometry(tracker);
    this.fernInst = new THREE.InstancedMesh(
      fernGeo,
      this.palmFrondMaterial,
      this.fernPlacements.length
    );

    // 5. Meadow grass tufts
    const grassGeo = tracker.trackGeometry(new THREE.ConeGeometry(0.36, 0.72, 4, 1, true));
    grassGeo.translate(0, 0.34, 0);
    this.grassInst = new THREE.InstancedMesh(
      grassGeo,
      this.grassMaterial,
      this.grassPlacements.length
    );

    this.populateInstances();

    this.root.add(
      this.trunkInst,
      this.foliageLowerInst,
      this.foliageUpperInst,
      this.palmTrunkInst,
      this.palmCrownInst,
      this.bushInst,
      this.fernInst,
      this.grassInst
    );

    this.applyQuality(initialQuality, isSoftwareGl);
  }

  /**
   * Builds a unified multi-frond arched tropical palm canopy in a single BufferGeometry
   * so dozens of lush palms render in just 1 draw call.
   */
  private createPalmCrownGeometry(tracker: ResourceTracker): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const frondCount = 9;
    const crownX = 0.95;
    const crownY = 5.15;

    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const perpX = -sinA;
      const perpZ = cosA;
      const tierLift = f % 2 === 0 ? 0.42 : 0.08;
      const frondLen = f % 2 === 0 ? 2.65 : 2.35;

      // 3-segment gracefully drooping diamond frond
      const pts: Array<[number, number, number]> = [
        [crownX, crownY + 0.1, 0],
        [
          crownX + cosA * frondLen * 0.36 + perpX * 0.42,
          crownY + 0.55 + tierLift,
          sinA * frondLen * 0.36 + perpZ * 0.42,
        ],
        [
          crownX + cosA * frondLen * 0.36 - perpX * 0.42,
          crownY + 0.55 + tierLift,
          sinA * frondLen * 0.36 - perpZ * 0.42,
        ],
        [
          crownX + cosA * frondLen * 0.72 + perpX * 0.32,
          crownY + 0.22 + tierLift * 0.4,
          sinA * frondLen * 0.72 + perpZ * 0.32,
        ],
        [
          crownX + cosA * frondLen * 0.72 - perpX * 0.32,
          crownY + 0.22 + tierLift * 0.4,
          sinA * frondLen * 0.72 - perpZ * 0.32,
        ],
        [
          crownX + cosA * frondLen,
          crownY - 0.65 + tierLift * 0.2,
          sinA * frondLen,
        ],
      ];

      const tris = [
        [0, 1, 2],
        [1, 3, 2],
        [2, 3, 4],
        [3, 5, 4],
      ];
      for (const [a, b, c] of tris) {
        positions.push(...pts[a], ...pts[b], ...pts[c]);
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }

    const geo = tracker.trackGeometry(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Builds a 6-leaf arching tropical fern rosette in a single BufferGeometry for instancing.
   */
  private createFernClusterGeometry(tracker: ResourceTracker): THREE.BufferGeometry {
    const positions: number[] = [];
    const leafCount = 6;
    for (let i = 0; i < leafCount; i++) {
      const ang = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const px = -sinA * 0.26;
      const pz = cosA * 0.26;
      const len = 1.05 + (i % 2) * 0.25;
      const h = 0.52 + (i % 2) * 0.14;

      const p0: [number, number, number] = [0, 0.06, 0];
      const p1: [number, number, number] = [cosA * len * 0.48 + px, h, sinA * len * 0.48 + pz];
      const p2: [number, number, number] = [cosA * len * 0.48 - px, h, sinA * len * 0.48 - pz];
      const p3: [number, number, number] = [cosA * len, 0.18, sinA * len];

      positions.push(...p0, ...p1, ...p2, ...p1, ...p3, ...p2);
    }

    const geo = tracker.trackGeometry(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private generatePlacements(): void {
    let seed = 48271;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const isBlockedForTree = (x: number, z: number): boolean => {
      if (isOnForestPath(x, z, 3.8)) return true;
      if (Math.abs(z - getStreamCenterZ(x)) < 4.4) return true;
      if (z > 20.5 && Math.abs(x) < 11.5) return true;
      if (z < -49.5 && Math.abs(x - 4.0) < 9.5) return true;
      for (const lm of FOREST_LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + 2.4) return true;
      }
      return false;
    };

    // Broadleaf canopy trees
    let attempts = 0;
    while (this.treePlacements.length < QUALITY_COUNTS.high.trees && attempts < 2200) {
      attempts++;
      const x = (rand() * 2 - 1) * 53;
      const z = -55 + rand() * 82;
      if (isBlockedForTree(x, z)) continue;

      let tooClose = false;
      for (let i = 0; i < this.treePlacements.length; i++) {
        const t = this.treePlacements[i];
        if (Math.hypot(x - t.x, z - t.z) < 4.2) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scale = 0.84 + rand() * 0.56;
      const tint = new THREE.Color().setHSL(
        0.31 + (rand() - 0.5) * 0.055,
        0.48 + rand() * 0.18,
        0.3 + rand() * 0.14
      );
      this.treePlacements.push({
        x,
        y: getForestTerrainHeight(x, z),
        z,
        scale,
        rotY: rand() * Math.PI * 2,
        tint,
        radius: 0.42 * scale,
      });
    }

    // Lush tropical palms especially framing the stream banks, glades, and village road
    attempts = 0;
    while (this.palmPlacements.length < QUALITY_COUNTS.high.palms && attempts < 1400) {
      attempts++;
      const x = (rand() * 2 - 1) * 48;
      // Favor scenic bands near the stream and trail edges
      const nearStream = rand() < 0.55;
      const z = nearStream
        ? getStreamCenterZ(x) + (rand() > 0.5 ? 1 : -1) * (4.2 + rand() * 7.5)
        : -50 + rand() * 72;

      if (isOnForestPath(x, z, 3.2)) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 3.4) continue;
      if (z > 21.5 && Math.abs(x) < 10.5) continue;
      if (z < -50 && Math.abs(x - 4.0) < 8.5) continue;

      let tooClose = false;
      for (const lm of FOREST_LANDMARKS) {
        if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + 1.6) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      for (const t of this.treePlacements) {
        if (Math.hypot(x - t.x, z - t.z) < 3.4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      for (const p of this.palmPlacements) {
        if (Math.hypot(x - p.x, z - p.z) < 4.0) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scale = 0.92 + rand() * 0.48;
      const tint = new THREE.Color().setHSL(
        0.29 + (rand() - 0.5) * 0.04,
        0.58 + rand() * 0.16,
        0.34 + rand() * 0.14
      );
      this.palmPlacements.push({
        x,
        y: getForestTerrainHeight(x, z),
        z,
        scale,
        rotY: rand() * Math.PI * 2,
        lean: (rand() - 0.5) * 0.12,
        tint,
        radius: 0.34 * scale,
      });
    }

    // Lush bushes
    attempts = 0;
    while (this.bushPlacements.length < QUALITY_COUNTS.high.bushes && attempts < 1400) {
      attempts++;
      const x = (rand() * 2 - 1) * 51;
      const z = -53 + rand() * 78;
      if (isOnForestPath(x, z, 2.7)) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 3.0) continue;
      if (z > 22 && Math.abs(x) < 8.5) continue;

      const scale = 0.72 + rand() * 0.72;
      const tint = new THREE.Color().setHSL(
        0.3 + (rand() - 0.5) * 0.06,
        0.48 + rand() * 0.18,
        0.28 + rand() * 0.14
      );
      this.bushPlacements.push({
        x,
        y: getForestTerrainHeight(x, z),
        z,
        scale,
        rotY: rand() * Math.PI * 2,
        tint,
      });
    }

    // Broadleaf tropical fern rosettes
    attempts = 0;
    while (this.fernPlacements.length < QUALITY_COUNTS.high.ferns && attempts < 1500) {
      attempts++;
      const x = (rand() * 2 - 1) * 50;
      const z = -52 + rand() * 76;
      if (isOnForestPath(x, z, 2.2)) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 2.6) continue;

      const scale = 0.78 + rand() * 0.65;
      const tint = new THREE.Color().setHSL(
        0.32 + (rand() - 0.5) * 0.04,
        0.58 + rand() * 0.15,
        0.33 + rand() * 0.12
      );
      this.fernPlacements.push({
        x,
        y: getForestTerrainHeight(x, z),
        z,
        scale,
        rotY: rand() * Math.PI * 2,
        tint,
      });
    }

    // Grass tufts
    attempts = 0;
    while (this.grassPlacements.length < QUALITY_COUNTS.high.grass && attempts < 1800) {
      attempts++;
      const x = (rand() * 2 - 1) * 49;
      const z = -52 + rand() * 76;
      if (isOnForestPath(x, z, 2.0)) continue;
      if (Math.abs(z - getStreamCenterZ(x)) < 2.8) continue;

      this.grassPlacements.push({
        x,
        y: getForestTerrainHeight(x, z),
        z,
        scale: 0.72 + rand() * 0.85,
        rotY: rand() * Math.PI * 2,
        tint: new THREE.Color().setHSL(0.28 + rand() * 0.05, 0.52, 0.36 + rand() * 0.1),
      });
    }
  }

  private populateInstances(): void {
    const dummy = new THREE.Object3D();
    const upperTint = new THREE.Color();

    this.treePlacements.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      this.trunkInst.setMatrixAt(i, dummy.matrix);
      this.foliageLowerInst.setMatrixAt(i, dummy.matrix);
      this.foliageUpperInst.setMatrixAt(i, dummy.matrix);

      this.foliageLowerInst.setColorAt(i, t.tint);
      upperTint.copy(t.tint).offsetHSL(0.012, 0.06, 0.08);
      this.foliageUpperInst.setColorAt(i, upperTint);
    });

    this.palmPlacements.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.lean, p.rotY, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      this.palmTrunkInst.setMatrixAt(i, dummy.matrix);
      this.palmCrownInst.setMatrixAt(i, dummy.matrix);
      this.palmCrownInst.setColorAt(i, p.tint);
    });

    this.bushPlacements.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(b.scale, b.scale * 0.9, b.scale);
      dummy.updateMatrix();
      this.bushInst.setMatrixAt(i, dummy.matrix);
      this.bushInst.setColorAt(i, b.tint);
    });

    this.fernPlacements.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(0, f.rotY, 0);
      dummy.scale.set(f.scale, f.scale, f.scale);
      dummy.updateMatrix();
      this.fernInst.setMatrixAt(i, dummy.matrix);
      this.fernInst.setColorAt(i, f.tint);
    });

    this.grassPlacements.forEach((g, i) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, g.rotY, 0);
      dummy.scale.set(g.scale, g.scale, g.scale);
      dummy.updateMatrix();
      this.grassInst.setMatrixAt(i, dummy.matrix);
    });

    const allInst = [
      this.trunkInst,
      this.foliageLowerInst,
      this.foliageUpperInst,
      this.palmTrunkInst,
      this.palmCrownInst,
      this.bushInst,
      this.fernInst,
      this.grassInst,
    ];
    for (const inst of allInst) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  }

  applyQuality(quality: GraphicsQuality, isSoftwareGl: boolean): void {
    const counts = QUALITY_COUNTS[quality];
    this.activeTreeCount = Math.min(counts.trees, this.treePlacements.length);
    this.activePalmCount = Math.min(counts.palms, this.palmPlacements.length);

    this.trunkInst.count = this.activeTreeCount;
    this.foliageLowerInst.count = this.activeTreeCount;
    this.foliageUpperInst.count = this.activeTreeCount;
    this.palmTrunkInst.count = this.activePalmCount;
    this.palmCrownInst.count = this.activePalmCount;
    this.bushInst.count = Math.min(counts.bushes, this.bushPlacements.length);
    this.fernInst.count = Math.min(counts.ferns, this.fernPlacements.length);
    this.grassInst.count = Math.min(counts.grass, this.grassPlacements.length);

    const castShadows = quality !== 'performance' && !isSoftwareGl;
    this.trunkInst.castShadow = castShadows;
    this.foliageLowerInst.castShadow = castShadows;
    this.foliageUpperInst.castShadow = quality === 'high' && !isSoftwareGl;
    this.palmTrunkInst.castShadow = castShadows;
    this.palmCrownInst.castShadow = quality === 'high' && !isSoftwareGl;
    this.bushInst.castShadow = false;
    this.fernInst.castShadow = false;
    this.grassInst.castShadow = false;
  }

  getActiveColliders(): CircleCollider[] {
    const out: CircleCollider[] = [];
    for (let i = 0; i < this.activeTreeCount; i++) {
      const t = this.treePlacements[i];
      out.push({ x: t.x, z: t.z, radius: t.radius });
    }
    for (let i = 0; i < this.activePalmCount; i++) {
      const p = this.palmPlacements[i];
      out.push({ x: p.x, z: p.z, radius: p.radius });
    }
    return out;
  }
}
