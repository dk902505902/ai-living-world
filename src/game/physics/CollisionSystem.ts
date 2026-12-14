import { WorldRegionId } from '../core/GameStateTypes';
import {
  DUNGEON_INTERACTABLES,
  DUNGEON_PILLARS,
  DUNGEON_PROPS,
  DUNGEON_WALLS,
} from '../world/DungeonMapData';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RegionCollisionSet {
  boxes: BoxCollider[];
  circles: CircleCollider[];
  bounds?: WorldBounds;
}

/**
 * Deterministic 2D circle-vs-AABB and circle-vs-circle collision resolver
 * supporting multiple world regions and dynamic door blockers with smooth wall sliding.
 */
export class CollisionSystem {
  private regionSets = new Map<WorldRegionId, RegionCollisionSet>();
  private activeRegion: WorldRegionId = 'dungeon';
  private dynamicBoxes = new Map<string, { region: WorldRegionId; box: BoxCollider }>();

  constructor() {
    this.regionSets.set('dungeon', this.buildDungeonColliders());
  }

  private buildDungeonColliders(): RegionCollisionSet {
    const boxes: BoxCollider[] = [];
    const circles: CircleCollider[] = [];

    for (const wall of DUNGEON_WALLS) {
      boxes.push({
        minX: wall.x - wall.w * 0.5,
        maxX: wall.x + wall.w * 0.5,
        minZ: wall.z - wall.d * 0.5,
        maxZ: wall.z + wall.d * 0.5,
      });
    }

    for (const pillar of DUNGEON_PILLARS) {
      circles.push({
        x: pillar.x,
        z: pillar.z,
        radius: pillar.radius + 0.08,
      });
    }

    for (const prop of DUNGEON_PROPS) {
      circles.push({
        x: prop.x,
        z: prop.z,
        radius: prop.radius,
      });
    }

    for (const item of DUNGEON_INTERACTABLES) {
      if (item.type === 'door') continue; // Handled dynamically by DungeonExit
      circles.push({
        x: item.x,
        z: item.z,
        radius: item.radius,
      });
    }

    return { boxes, circles };
  }

  registerRegionColliders(region: WorldRegionId, set: RegionCollisionSet): void {
    this.regionSets.set(region, set);
  }

  setActiveRegion(region: WorldRegionId): void {
    this.activeRegion = region;
  }

  setDynamicBox(id: string, region: WorldRegionId, box: BoxCollider | null): void {
    if (box === null) {
      this.dynamicBoxes.delete(id);
    } else {
      this.dynamicBoxes.set(id, { region, box });
    }
  }

  /**
   * Resolves a desired (x, z) position for an entity with given radius against active region colliders.
   * Performs 3 relaxation iterations for clean corner, tree, and corridor sliding.
   */
  resolveMovement(targetX: number, targetZ: number, entityRadius: number): { x: number; z: number } {
    const set = this.regionSets.get(this.activeRegion);
    if (!set) return { x: targetX, z: targetZ };

    let x = targetX;
    let z = targetZ;

    const resolveBox = (b: BoxCollider) => {
      const closestX = Math.max(b.minX, Math.min(x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));

      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entityRadius * entityRadius) {
        if (distSq > 0.000001) {
          const dist = Math.sqrt(distSq);
          const push = entityRadius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(x - b.minX);
          const penRight = Math.abs(b.maxX - x);
          const penTop = Math.abs(z - b.minZ);
          const penBottom = Math.abs(b.maxZ - z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) x = b.minX - entityRadius;
          else if (minPen === penRight) x = b.maxX + entityRadius;
          else if (minPen === penTop) z = b.minZ - entityRadius;
          else z = b.maxZ + entityRadius;
        }
      }
    };

    for (let iter = 0; iter < 3; iter++) {
      // Static AABBs (walls, cliffs, bridge rails)
      for (let i = 0; i < set.boxes.length; i++) {
        resolveBox(set.boxes[i]);
      }

      // Dynamic AABBs (closed doors/gates)
      for (const entry of this.dynamicBoxes.values()) {
        if (entry.region === this.activeRegion) {
          resolveBox(entry.box);
        }
      }

      // Circular colliders (pillars, barrels, chests, tree trunks, boulders)
      for (let i = 0; i < set.circles.length; i++) {
        const c = set.circles[i];
        const dx = x - c.x;
        const dz = z - c.z;
        const minDist = entityRadius + c.radius;
        const distSq = dx * dx + dz * dz;

        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const push = minDist - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        }
      }

      if (set.bounds) {
        x = Math.max(set.bounds.minX + entityRadius, Math.min(set.bounds.maxX - entityRadius, x));
        z = Math.max(set.bounds.minZ + entityRadius, Math.min(set.bounds.maxZ - entityRadius, z));
      }
    }

    return { x, z };
  }

  /**
   * 2D slab raycast against active region static & dynamic AABBs (walls, buildings, cliffs).
   * Returns a clamped fraction t in [minT, 1] along the segment from pivot (x0, z0)
   * to desired camera position (x1, z1) so over-the-shoulder cameras smoothly pull in
   * instead of clipping inside stone walls or village houses.
   */
  resolveCameraRay(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    padding = 0.36
  ): { x: number; z: number; hitFraction: number } {
    const set = this.regionSets.get(this.activeRegion);
    if (!set) return { x: x1, z: z1, hitFraction: 1 };

    const dx = x1 - x0;
    const dz = z1 - z0;
    const totalLen = Math.hypot(dx, dz);
    if (totalLen < 0.05) return { x: x1, z: z1, hitFraction: 1 };

    let closestT = 1;

    const testBox = (b: BoxCollider) => {
      const minX = b.minX - padding;
      const maxX = b.maxX + padding;
      const minZ = b.minZ - padding;
      const maxZ = b.maxZ + padding;

      // Skip if pivot itself is inside the padded box
      if (x0 >= minX && x0 <= maxX && z0 >= minZ && z0 <= maxZ) return;

      let tMin = 0;
      let tMax = closestT;

      if (Math.abs(dx) < 1e-6) {
        if (x0 < minX || x0 > maxX) return;
      } else {
        const invD = 1 / dx;
        let t1 = (minX - x0) * invD;
        let t2 = (maxX - x0) * invD;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return;
      }

      if (Math.abs(dz) < 1e-6) {
        if (z0 < minZ || z0 > maxZ) return;
      } else {
        const invD = 1 / dz;
        let t1 = (minZ - z0) * invD;
        let t2 = (maxZ - z0) * invD;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        if (tMin > tMax) return;
      }

      if (tMin > 0.05 && tMin < closestT) {
        closestT = tMin;
      }
    };

    for (let i = 0; i < set.boxes.length; i++) {
      testBox(set.boxes[i]);
    }
    for (const entry of this.dynamicBoxes.values()) {
      if (entry.region === this.activeRegion) {
        testBox(entry.box);
      }
    }

    // Ray-vs-circle intersection for tree trunks, dungeon pillars, and large boulders
    const segLenSq = dx * dx + dz * dz;
    for (let i = 0; i < set.circles.length; i++) {
      const c = set.circles[i];
      if (c.radius < 0.32) continue; // Ignore tiny low ground props
      const r = c.radius + padding * 0.65;
      const fx = x0 - c.x;
      const fz = z0 - c.z;
      const rSq = r * r;
      // Skip if pivot itself is inside the padded circle
      if (fx * fx + fz * fz <= rSq) continue;

      const b = 2 * (fx * dx + fz * dz);
      const cTerm = fx * fx + fz * fz - rSq;
      const disc = b * b - 4 * segLenSq * cTerm;
      if (disc < 0) continue;

      const sqrtDisc = Math.sqrt(disc);
      const tHit = (-b - sqrtDisc) / (2 * segLenSq);
      if (tHit > 0.05 && tHit < closestT) {
        closestT = tHit;
      }
    }

    // Clamp to outer region bounds if defined
    if (set.bounds) {
      const bMinX = set.bounds.minX + padding;
      const bMaxX = set.bounds.maxX - padding;
      const bMinZ = set.bounds.minZ + padding;
      const bMaxZ = set.bounds.maxZ - padding;
      if (Math.abs(dx) > 1e-6) {
        const tX = dx > 0 ? (bMaxX - x0) / dx : (bMinX - x0) / dx;
        if (tX > 0.1 && tX < closestT) closestT = tX;
      }
      if (Math.abs(dz) > 1e-6) {
        const tZ = dz > 0 ? (bMaxZ - z0) / dz : (bMinZ - z0) / dz;
        if (tZ > 0.1 && tZ < closestT) closestT = tZ;
      }
    }

    // Keep a safe minimum distance so camera never enters the player's head
    const minFraction = Math.min(1, 1.35 / totalLen);
    const finalT = Math.max(minFraction, Math.min(1, closestT));
    return {
      x: x0 + dx * finalT,
      z: z0 + dz * finalT,
      hitFraction: finalT,
    };
  }
}
