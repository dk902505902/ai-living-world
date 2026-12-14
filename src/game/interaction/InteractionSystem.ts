import * as THREE from 'three';
import { WorldRegionId } from '../core/GameStateTypes';
import { AnimatedPropRef, InteractableSceneObject } from '../world/DungeonBuilder';
import { DUNGEON_INTERACTABLES } from '../world/DungeonMapData';
import { FOREST_INTERACTABLES } from '../world/environment/TerrainManager';

export interface ActiveInteractablePrompt {
  id: string;
  title: string;
  actionLabel: string;
  activated: boolean;
}

export interface InteractionResult {
  id: string;
  title: string;
  message: string;
  type: InteractableSceneObject['def']['type'];
  newlyDiscoveredRelic: boolean;
  targetX: number;
  targetZ: number;
}

interface RegionInteractionBucket {
  interactables: InteractableSceneObject[];
  props: AnimatedPropRef[];
  runeCircles: THREE.Mesh[];
}

const ALL_WORLD_RELIC_DEFS = [...DUNGEON_INTERACTABLES, ...FOREST_INTERACTABLES].filter(
  (item) => item.isRelic
);

/**
 * Manages proximity detection, floor highlight rings, object animations,
 * and barrel/crate rattle reactions across connected world regions while
 * preserving discovered relics and activated objects across transitions and reloads.
 */
export class InteractionSystem {
  private buckets = new Map<WorldRegionId, RegionInteractionBucket>();
  private activeRegion: WorldRegionId = 'dungeon';
  private nearest: InteractableSceneObject | null = null;
  private discoveredRelicIds = new Set<string>();
  private activatedIds = new Set<string>();
  readonly totalRelics: number;

  constructor(
    dungeonInteractables: InteractableSceneObject[],
    dungeonProps: AnimatedPropRef[],
    dungeonRuneCircles: THREE.Mesh[]
  ) {
    this.totalRelics = ALL_WORLD_RELIC_DEFS.length;
    this.registerRegion('dungeon', dungeonInteractables, dungeonProps, dungeonRuneCircles);
  }

  registerRegion(
    regionId: WorldRegionId,
    interactables: InteractableSceneObject[],
    props: AnimatedPropRef[],
    runeCircles: THREE.Mesh[]
  ): void {
    // Re-hydrate any previously saved activated flags onto newly constructed scene objects
    for (const item of interactables) {
      if (this.activatedIds.has(item.def.id) || this.discoveredRelicIds.has(item.def.id)) {
        item.activated = true;
      }
    }
    this.buckets.set(regionId, { interactables, props, runeCircles });
  }

  setActiveRegion(regionId: WorldRegionId): void {
    this.activeRegion = regionId;
    this.nearest = null;
  }

  restoreSavedState(discoveredRelicIds: string[], activatedIds: string[]): void {
    this.discoveredRelicIds.clear();
    this.activatedIds.clear();

    for (const id of discoveredRelicIds) {
      if (ALL_WORLD_RELIC_DEFS.some((r) => r.id === id)) {
        this.discoveredRelicIds.add(id);
      }
    }
    for (const id of activatedIds) {
      this.activatedIds.add(id);
    }

    for (const bucket of this.buckets.values()) {
      for (const item of bucket.interactables) {
        item.activated =
          this.activatedIds.has(item.def.id) || this.discoveredRelicIds.has(item.def.id);
      }
    }
  }

  getDiscoveredRelicIds(): string[] {
    return Array.from(this.discoveredRelicIds);
  }

  getActivatedIds(): string[] {
    return Array.from(this.activatedIds);
  }

  getDiscoveredRelicCount(): number {
    return this.discoveredRelicIds.size;
  }

  getDiscoveredRelicTitles(): string[] {
    return ALL_WORLD_RELIC_DEFS.filter((def) => this.discoveredRelicIds.has(def.id)).map(
      (def) => def.title
    );
  }

  getActivePrompt(): ActiveInteractablePrompt | null {
    if (!this.nearest) return null;
    const def = this.nearest.def;
    let label = def.actionLabel;
    if (this.nearest.activated) {
      if (def.type === 'chest') label = 'Inspect Chest';
      else if (def.type === 'brazier') label = 'Stoke Flame';
      else if (def.type === 'beacon') label = 'Resonate';
      else if (def.type === 'shrine') label = 'Inspect Shrine';
      else if (def.type === 'door') {
        label = def.id === 'dungeon_exit_door' ? 'Exit to Forest' : def.actionLabel;
      } else if (def.type === 'npc') {
        label = def.actionLabel;
      } else label = 'Examine';
    }
    return {
      id: def.id,
      title: def.title,
      actionLabel: label,
      activated: this.nearest.activated,
    };
  }

  /**
   * Triggers interaction with the closest interactable in range.
   */
  interact(): InteractionResult | null {
    if (!this.nearest) return null;
    const item = this.nearest;
    item.activated = true;
    this.activatedIds.add(item.def.id);

    let newlyDiscoveredRelic = false;
    if (item.def.isRelic && !this.discoveredRelicIds.has(item.def.id)) {
      this.discoveredRelicIds.add(item.def.id);
      newlyDiscoveredRelic = true;
    }

    return {
      id: item.def.id,
      title: item.def.title,
      message: item.def.discoveredText,
      type: item.def.type,
      newlyDiscoveredRelic,
      targetX: item.def.x,
      targetZ: item.def.z,
    };
  }

  /**
   * Rattles nearby barrels & crates when the player swings their blade.
   */
  triggerSlashImpact(playerX: number, playerZ: number, yaw: number): boolean {
    const bucket = this.buckets.get(this.activeRegion);
    if (!bucket) return false;

    const hitX = playerX + Math.sin(yaw) * 1.15;
    const hitZ = playerZ + Math.cos(yaw) * 1.15;
    let hitAny = false;

    for (let i = 0; i < bucket.props.length; i++) {
      const p = bucket.props[i];
      const dx = p.baseX - hitX;
      const dz = p.baseZ - hitZ;
      if (dx * dx + dz * dz < 2.25) {
        p.shakeTimer = 0.38;
        hitAny = true;
      }
    }
    return hitAny;
  }

  update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
    const bucket = this.buckets.get(this.activeRegion);
    if (!bucket) {
      this.nearest = null;
      return;
    }

    // Rotate arcane floor rune circles gently
    for (let i = 0; i < bucket.runeCircles.length; i++) {
      bucket.runeCircles[i].rotation.z = elapsed * (i === 0 ? 0.16 : -0.22);
    }

    // Update rattled barrels/crates
    for (let i = 0; i < bucket.props.length; i++) {
      const p = bucket.props[i];
      if (p.shakeTimer > 0) {
        p.shakeTimer = Math.max(0, p.shakeTimer - dt);
        const amp = (p.shakeTimer / 0.38) * 0.11;
        p.mesh.position.x = p.baseX + Math.sin(elapsed * 58) * amp;
        p.mesh.position.z = p.baseZ + Math.cos(elapsed * 52) * amp;
        p.mesh.rotation.z = Math.sin(elapsed * 48) * amp * 1.4;
      } else if (p.mesh.rotation.z !== 0) {
        p.mesh.position.x = p.baseX;
        p.mesh.position.z = p.baseZ;
        p.mesh.rotation.z = 0;
      }
    }

    // Find closest interactable & update all interactable animations
    let closest: InteractableSceneObject | null = null;
    let closestDistSq = Infinity;

    for (let i = 0; i < bucket.interactables.length; i++) {
      const item = bucket.interactables[i];
      if (item.group && !item.group.visible) {
        if (item.highlightRing) {
          item.highlightRing.visible = false;
        }
        continue;
      }
      const dx = item.def.x - playerX;
      const dz = item.def.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const rangeSq = item.def.interactRange * item.def.interactRange;

      if (distSq <= rangeSq && distSq < closestDistSq) {
        closestDistSq = distSq;
        closest = item;
      }

      if (item.lidPivot) {
        const targetRot = item.activated ? -1.45 : 0;
        item.lidPivot.rotation.x = THREE.MathUtils.damp(item.lidPivot.rotation.x, targetRot, 7, dt);
      }

      if (item.flameGroup) {
        const targetScale = item.activated ? 1.15 : 0.55;
        const flick = 1 + Math.sin(elapsed * 10 + i * 2) * 0.1;
        const s = THREE.MathUtils.damp(item.flameGroup.scale.x, targetScale, 5, dt);
        item.flameGroup.scale.set(s, s * flick, s);
      }

      if (item.crystalMesh) {
        const speed = item.activated ? 2.4 : 0.9;
        item.crystalMesh.rotation.y += dt * speed;
        const baseY =
          item.def.type === 'beacon'
            ? item.def.id === 'forest_starlight_sundial'
              ? 1.75
              : 1.95
            : item.def.type === 'shrine'
              ? 2.45
              : 2.95;
        item.crystalMesh.position.y = baseY + Math.sin(elapsed * 2.1 + i) * 0.12;
      }
      if (item.ringMesh) {
        const spin = item.activated ? 1.4 : 0.35;
        item.ringMesh.rotation.y += dt * spin;
        item.ringMesh.rotation.x = Math.sin(elapsed * 0.8) * 0.25;
      }
      if (item.accentLight) {
        const targetIntensity = item.activated ? 28 : 13;
        item.accentLight.intensity = THREE.MathUtils.damp(
          item.accentLight.intensity,
          targetIntensity + Math.sin(elapsed * 3) * 2.5,
          4,
          dt
        );
      }
    }

    this.nearest = closest;

    for (let i = 0; i < bucket.interactables.length; i++) {
      const item = bucket.interactables[i];
      if (!item.highlightRing) continue;
      const isActive = item === closest;
      const mat = item.highlightRing.material as THREE.MeshBasicMaterial;
      const targetOpacity = isActive ? 0.62 + Math.sin(elapsed * 4.5) * 0.14 : 0;
      mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOpacity, 10, dt);
      item.highlightRing.rotation.z = elapsed * 0.7;
    }
  }
}
