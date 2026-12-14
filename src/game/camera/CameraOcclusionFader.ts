import * as THREE from 'three';
import { GraphicsQuality } from '../rendering/GraphicsConfig';

interface OccludedMeshEntry {
  mesh: THREE.Mesh;
  originalMaterial: THREE.Material | THREE.Material[];
  fadedMaterial: THREE.Material | THREE.Material[];
  opacity: number;
  occludedThisTick: boolean;
}

const EXCLUDED_NAME_PATTERN =
  /(floor|terrain|water|stream|sky|cloud|mountain|light|particle|pollen|rain|snow|player|mayor|commander|villager|npc|beacon|rune|grass|fern)/i;

function hasExcludedAncestor(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.name && EXCLUDED_NAME_PATTERN.test(curr.name)) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}

function cloneMaterialForFade(mat: THREE.Material): THREE.Material {
  const cloned = mat.clone();
  cloned.transparent = true;
  cloned.opacity = 1;
  cloned.depthWrite = false;
  cloned.needsUpdate = true;
  return cloned;
}

function disposeMaterialOrArray(mat: THREE.Material | THREE.Material[]): void {
  if (Array.isArray(mat)) {
    for (const m of mat) m.dispose();
  } else {
    mat.dispose();
  }
}

function syncFadeOpacityAndColor(
  original: THREE.Material | THREE.Material[],
  faded: THREE.Material | THREE.Material[],
  opacity: number
): void {
  if (Array.isArray(faded)) {
    const origArr = Array.isArray(original) ? original : [];
    for (let i = 0; i < faded.length; i++) {
      faded[i].opacity = opacity;
      const o = origArr[i] as THREE.MeshStandardMaterial | undefined;
      const f = faded[i] as THREE.MeshStandardMaterial;
      if (o?.color && f?.color) {
        f.color.copy(o.color);
      }
    }
  } else {
    faded.opacity = opacity;
    const o = original as THREE.MeshStandardMaterial;
    const f = faded as THREE.MeshStandardMaterial;
    if (o?.color && f?.color) {
      f.color.copy(o.color);
    }
  }
}

/**
 * Lightweight, mobile-friendly occlusion fader:
 * Raycasts from the active camera to the player's torso & head and smoothly fades
 * any obstructing trees, walls, roofs, pillars, or arches to semi-transparent (~26% opacity),
 * then restores the original opaque material cleanly once line-of-sight clears.
 */
export class CameraOcclusionFader {
  private readonly raycaster = new THREE.Raycaster();
  private readonly targetVec = new THREE.Vector3();
  private readonly dirVec = new THREE.Vector3();
  private readonly tmpBox = new THREE.Box3();

  private occluderMeshes: THREE.Mesh[] = [];
  private activeEntries = new Map<THREE.Mesh, OccludedMeshEntry>();
  private fadedCache = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private rayAccum = 0;
  private rayIntervalSec = 0.055;
  private readonly targetFadedOpacity = 0.26;

  setQuality(quality: GraphicsQuality): void {
    this.rayIntervalSec = quality === 'performance' ? 0.095 : quality === 'balanced' ? 0.065 : 0.05;
  }

  /**
   * Indexes occludable meshes for the newly active world region.
   * Restores & disposes any cached faded materials from the previous region.
   */
  setRegionRoot(regionRoot: THREE.Object3D): void {
    this.restoreAndClearCache();
    const candidates: THREE.Mesh[] = [];

    regionRoot.updateMatrixWorld(true);
    regionRoot.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!obj.geometry || !obj.material) return;
      if (hasExcludedAncestor(obj)) return;

      // Skip ultra-flat ground slabs/roads/rugs so walking surfaces never turn see-through
      if (!obj.geometry.boundingBox) {
        obj.geometry.computeBoundingBox();
      }
      if (obj.geometry.boundingBox && !(obj instanceof THREE.InstancedMesh)) {
        this.tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        const height = this.tmpBox.max.y - this.tmpBox.min.y;
        const width = Math.max(
          this.tmpBox.max.x - this.tmpBox.min.x,
          this.tmpBox.max.z - this.tmpBox.min.z
        );
        if (height < 0.42 && width > 2.0) return;
      }

      candidates.push(obj);
    });

    this.occluderMeshes = candidates;
    this.rayAccum = this.rayIntervalSec;
  }

  update(
    dt: number,
    camera: THREE.Camera,
    playerX: number,
    playerY: number,
    playerZ: number
  ): void {
    this.rayAccum += dt;
    if (this.rayAccum >= this.rayIntervalSec) {
      this.rayAccum = 0;
      this.sampleOccluders(camera, playerX, playerY, playerZ);
    }

    // Smoothly animate opacity on all currently fading/restoring meshes
    for (const [mesh, entry] of this.activeEntries) {
      const targetOpacity = entry.occludedThisTick ? this.targetFadedOpacity : 1.0;
      const lambda = entry.occludedThisTick ? 16 : 9;
      entry.opacity = THREE.MathUtils.damp(entry.opacity, targetOpacity, lambda, dt);
      syncFadeOpacityAndColor(entry.originalMaterial, entry.fadedMaterial, entry.opacity);

      if (!entry.occludedThisTick && entry.opacity >= 0.985) {
        mesh.material = entry.originalMaterial;
        this.activeEntries.delete(mesh);
      }
    }
  }

  private sampleOccluders(
    camera: THREE.Camera,
    playerX: number,
    playerY: number,
    playerZ: number
  ): void {
    for (const entry of this.activeEntries.values()) {
      entry.occludedThisTick = false;
    }

    if (this.occluderMeshes.length === 0) return;

    const camPos = camera.position;
    // Check two rays: chest/shoulders and head so canopies & mid-height walls are both detected
    const aimHeights = [1.35, 0.72];

    for (let r = 0; r < aimHeights.length; r++) {
      this.targetVec.set(playerX, playerY + aimHeights[r], playerZ);
      this.dirVec.subVectors(this.targetVec, camPos);
      const dist = this.dirVec.length();
      if (dist < 0.75) continue;

      this.dirVec.divideScalar(dist);
      this.raycaster.set(camPos, this.dirVec);
      this.raycaster.near = 0.08;
      this.raycaster.far = Math.max(0.2, dist - 0.32);

      const hits = this.raycaster.intersectObjects(this.occluderMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        // Ignore hits at ground/ankle level (cobblestone steps, curbs)
        if (hit.point.y < playerY + 0.32) continue;

        const mesh = hit.object as THREE.Mesh;
        if (!mesh.visible) continue;
        this.markMeshOccluded(mesh);
      }
    }
  }

  private markMeshOccluded(mesh: THREE.Mesh): void {
    const existing = this.activeEntries.get(mesh);
    if (existing) {
      existing.occludedThisTick = true;
      return;
    }

    const originalMaterial = mesh.material;
    let fadedMaterial = this.fadedCache.get(mesh);
    if (!fadedMaterial) {
      fadedMaterial = Array.isArray(originalMaterial)
        ? originalMaterial.map(cloneMaterialForFade)
        : cloneMaterialForFade(originalMaterial);
      this.fadedCache.set(mesh, fadedMaterial);
    }

    mesh.material = fadedMaterial;
    this.activeEntries.set(mesh, {
      mesh,
      originalMaterial,
      fadedMaterial,
      opacity: 0.92,
      occludedThisTick: true,
    });
  }

  restoreAndClearCache(): void {
    for (const [mesh, entry] of this.activeEntries) {
      mesh.material = entry.originalMaterial;
    }
    this.activeEntries.clear();

    for (const mat of this.fadedCache.values()) {
      disposeMaterialOrArray(mat);
    }
    this.fadedCache.clear();
    this.occluderMeshes = [];
  }

  dispose(): void {
    this.restoreAndClearCache();
  }
}
