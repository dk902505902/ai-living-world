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

/**
 * Deterministic 2D circle-vs-AABB and circle-vs-circle collision resolver
 * providing smooth wall sliding without getting stuck on corners.
 */
export class CollisionSystem {
  private boxes: BoxCollider[] = [];
  private circles: CircleCollider[] = [];

  constructor() {
    for (const wall of DUNGEON_WALLS) {
      this.boxes.push({
        minX: wall.x - wall.w * 0.5,
        maxX: wall.x + wall.w * 0.5,
        minZ: wall.z - wall.d * 0.5,
        maxZ: wall.z + wall.d * 0.5,
      });
    }

    for (const pillar of DUNGEON_PILLARS) {
      this.circles.push({
        x: pillar.x,
        z: pillar.z,
        radius: pillar.radius + 0.08,
      });
    }

    for (const prop of DUNGEON_PROPS) {
      this.circles.push({
        x: prop.x,
        z: prop.z,
        radius: prop.radius,
      });
    }

    for (const item of DUNGEON_INTERACTABLES) {
      this.circles.push({
        x: item.x,
        z: item.z,
        radius: item.radius,
      });
    }
  }

  /**
   * Resolves a desired (x, z) position for an entity with given radius against all colliders.
   * Performs 3 relaxation iterations for clean corner & corridor sliding.
   */
  resolveMovement(targetX: number, targetZ: number, entityRadius: number): { x: number; z: number } {
    let x = targetX;
    let z = targetZ;

    for (let iter = 0; iter < 3; iter++) {
      // Resolve against wall AABBs
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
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
            // Center inside AABB fallback: push out along nearest edge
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
      }

      // Resolve against circular pillars, barrels, chests, altars
      for (let i = 0; i < this.circles.length; i++) {
        const c = this.circles[i];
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
    }

    return { x, z };
  }
}
