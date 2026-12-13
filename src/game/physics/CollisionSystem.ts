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
}
