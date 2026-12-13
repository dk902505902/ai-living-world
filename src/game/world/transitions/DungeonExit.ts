import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { ResourceTracker } from '../../core/ResourceTracker';
import { BoxCollider } from '../../physics/CollisionSystem';
import { DUNGEON_EXIT_PORTAL } from '../DungeonMapData';

/**
 * 3D Ancient Dungeon Exit Gate embedded into the north wall of the Sanctum of Awakening.
 * Features carved stone portal framing, twin hinged iron-banded oak doors, warm daylight
 * spill from the Whispering Forest beyond, and a toggleable collision barrier.
 */
export class DungeonExit {
  readonly root = new THREE.Group();
  private readonly leftDoorPivot = new THREE.Group();
  private readonly rightDoorPivot = new THREE.Group();
  private readonly daylightBackdrop: THREE.Mesh;
  private readonly daylightSpill: THREE.Mesh;
  private readonly portalLight: THREE.PointLight;

  private isOpen = false;
  private currentAngle = 0;

  readonly closedCollider: BoxCollider = {
    minX: DUNGEON_EXIT_PORTAL.x - DUNGEON_EXIT_PORTAL.width * 0.5,
    maxX: DUNGEON_EXIT_PORTAL.x + DUNGEON_EXIT_PORTAL.width * 0.5,
    minZ: DUNGEON_EXIT_PORTAL.z - 0.6,
    maxZ: DUNGEON_EXIT_PORTAL.z + 0.6,
  };

  constructor(materials: MaterialLibrary, tracker: ResourceTracker) {
    this.root.name = 'DungeonExitGate';
    this.root.position.set(DUNGEON_EXIT_PORTAL.x, 0, DUNGEON_EXIT_PORTAL.z);

    // Carved stone portal jambs flanking the 4.4m opening
    const jambGeo = new THREE.BoxGeometry(0.76, 4.7, 1.35);
    for (const side of [-2.28, 2.28]) {
      const jamb = new THREE.Mesh(jambGeo, materials.pillarStone);
      jamb.position.set(side, 2.35, 0);
      jamb.castShadow = true;
      jamb.receiveShadow = true;
      this.root.add(jamb);
    }

    // Heavy upper stone lintel & carved arch header
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(5.4, 1.35, 1.42),
      materials.archStone
    );
    lintel.position.set(0, 5.15, 0);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    this.root.add(lintel);

    const keystone = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 0.95, 1.56),
      materials.pillarStone
    );
    keystone.position.set(0, 4.82, 0);
    this.root.add(keystone);

    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      materials.antiqueBrass
    );
    emblem.position.set(0, 4.82, 0.8);
    this.root.add(emblem);

    // Stone exit threshold floor extending through doorway
    const threshold = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 3.6),
      materials.floorStone
    );
    threshold.rotation.x = -Math.PI / 2;
    threshold.position.set(0, 0.012, -1.0);
    threshold.receiveShadow = true;
    this.root.add(threshold);

    // Twin hinged iron-banded oak doors
    const doorWidth = 1.92;
    const doorHeight = 4.42;
    const doorDepth = 0.24;

    const buildDoorLeaf = (isLeft: boolean): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(isLeft ? -1.94 : 1.94, 0, 0.14);

      const leafOffsetX = isLeft ? doorWidth * 0.5 : -doorWidth * 0.5;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(doorWidth, doorHeight, doorDepth),
        materials.woodBarrel
      );
      panel.position.set(leafOffsetX, doorHeight * 0.5, 0);
      panel.castShadow = true;
      panel.receiveShadow = true;
      pivot.add(panel);

      // Horizontal forged iron straps
      for (const bandY of [0.75, 2.2, 3.65]) {
        const strap = new THREE.Mesh(
          new THREE.BoxGeometry(doorWidth + 0.04, 0.16, doorDepth + 0.06),
          materials.forgedIron
        );
        strap.position.set(leafOffsetX, bandY, 0);
        pivot.add(strap);
      }

      // Brass handle ring near center seam
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.032, 8, 16),
        materials.antiqueBrass
      );
      ring.position.set(isLeft ? doorWidth - 0.34 : -doorWidth + 0.34, 1.75, doorDepth * 0.65);
      pivot.add(ring);

      return pivot;
    };

    this.leftDoorPivot = buildDoorLeaf(true);
    this.rightDoorPivot = buildDoorLeaf(false);
    this.root.add(this.leftDoorPivot, this.rightDoorPivot);

    // Warm sunlit forest atmosphere glow visible beyond the exit doorway
    const backdropMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xa7e3b2,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    this.daylightBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.6), backdropMat);
    this.daylightBackdrop.position.set(0, 2.3, -1.95);
    this.root.add(this.daylightBackdrop);

    // Soft daylight shaft spilling across the stone floor once unbarred
    const spillMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xd8f5c4,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.daylightSpill = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 4.4), spillMat);
    this.daylightSpill.rotation.x = -Math.PI / 2;
    this.daylightSpill.position.set(0, 0.03, 1.45);
    this.root.add(this.daylightSpill);

    this.portalLight = new THREE.PointLight(0xbbe8b0, 3.5, 11, 1.6);
    this.portalLight.position.set(0, 2.6, -0.7);
    this.root.add(this.portalLight);

    tracker.trackObject(this.root);
  }

  get open(): boolean {
    return this.isOpen;
  }

  setOpen(open: boolean, instant = false): void {
    this.isOpen = open;
    if (instant) {
      this.currentAngle = open ? 1.52 : 0;
      this.applyVisuals(0);
    }
  }

  isPlayerPassingThrough(playerX: number, playerZ: number): boolean {
    if (!this.isOpen) return false;
    return (
      Math.abs(playerX - DUNGEON_EXIT_PORTAL.x) <= DUNGEON_EXIT_PORTAL.width * 0.48 &&
      playerZ <= DUNGEON_EXIT_PORTAL.triggerZ
    );
  }

  update(dt: number, elapsed: number): void {
    const target = this.isOpen ? 1.52 : 0;
    this.currentAngle = THREE.MathUtils.damp(this.currentAngle, target, 4.2, dt);
    this.applyVisuals(elapsed);
  }

  private applyVisuals(elapsed: number): void {
    // Swing doors outward toward the forest (-Z) so the Sanctum floor stays clear
    this.leftDoorPivot.rotation.y = this.currentAngle;
    this.rightDoorPivot.rotation.y = -this.currentAngle;

    const openFactor = THREE.MathUtils.clamp(this.currentAngle / 1.52, 0, 1);
    const pulse = 1 + Math.sin(elapsed * 2.2) * 0.08;

    const backMat = this.daylightBackdrop.material as THREE.MeshBasicMaterial;
    backMat.opacity = THREE.MathUtils.lerp(0.18, 0.88, openFactor);

    const spillMat = this.daylightSpill.material as THREE.MeshBasicMaterial;
    spillMat.opacity = THREE.MathUtils.lerp(0.04, 0.24, openFactor) * pulse;

    this.portalLight.intensity = THREE.MathUtils.lerp(3.2, 13.5, openFactor) * pulse;
  }
}
