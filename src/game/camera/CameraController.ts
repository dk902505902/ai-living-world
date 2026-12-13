import * as THREE from 'three';
import { WORLD_CAMERA_BOUNDS } from '../world/DungeonMapData';

export interface CameraConfig {
  /** Distance from player along view vector (9m - 18m) */
  distance: number;
  /** Elevation angle in degrees (38° - 62°) */
  angleDeg: number;
}

export interface CameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CAMERA_PRESETS: Array<{ label: string; distance: number; angleDeg: number }> = [
  { label: 'Standard', distance: 12.6, angleDeg: 48 },
  { label: 'Close', distance: 9.8, angleDeg: 42 },
  { label: 'Wide', distance: 15.8, angleDeg: 55 },
];

/**
 * Brawl Stars-inspired elevated angled third-person camera with smooth exponential damping,
 * subtle directional look-ahead, zero shake, dynamic region boundaries, and outdoor terrain clearance.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;

  private targetDistance: number;
  private targetAngleDeg: number;
  private currentDistance: number;
  private currentAngleDeg: number;

  private bounds: CameraBounds = WORLD_CAMERA_BOUNDS;
  private groundHeightFn: (x: number, z: number) => number = () => 0;

  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();

  private initialized = false;

  constructor(aspect: number, initialConfig: CameraConfig) {
    // Extended far plane (220m) so distant outdoor mountains remain crisp
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.25, 220);
    this.targetDistance = initialConfig.distance;
    this.targetAngleDeg = initialConfig.angleDeg;
    this.currentDistance = initialConfig.distance;
    this.currentAngleDeg = initialConfig.angleDeg;
  }

  setConfig(config: CameraConfig): void {
    this.targetDistance = THREE.MathUtils.clamp(config.distance, 8.5, 19.0);
    this.targetAngleDeg = THREE.MathUtils.clamp(config.angleDeg, 36, 65);
  }

  setRegionLimits(bounds: CameraBounds, groundHeightFn: (x: number, z: number) => number): void {
    this.bounds = bounds;
    this.groundHeightFn = groundHeightFn;
  }

  snapTo(playerX: number, playerY: number, playerZ: number): void {
    this.lookAhead.set(0, 0, 0);
    this.initialized = false;
    this.update(0.016, playerX, playerY, playerZ, 0, 0);
  }

  resize(width: number, height: number): void {
    if (height <= 0) return;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.75 ? 54 : aspect < 1.1 ? 50 : 46;
    this.camera.updateProjectionMatrix();
  }

  update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    velX: number,
    velZ: number
  ): void {
    this.currentDistance = THREE.MathUtils.damp(this.currentDistance, this.targetDistance, 7, dt);
    this.currentAngleDeg = THREE.MathUtils.damp(this.currentAngleDeg, this.targetAngleDeg, 7, dt);

    const targetAheadX = THREE.MathUtils.clamp(velX * 0.22, -1.35, 1.35);
    const targetAheadZ = THREE.MathUtils.clamp(velZ * 0.22, -1.35, 1.35);
    this.lookAhead.x = THREE.MathUtils.damp(this.lookAhead.x, targetAheadX, 4.5, dt);
    this.lookAhead.z = THREE.MathUtils.damp(this.lookAhead.z, targetAheadZ, 4.5, dt);

    const clampedX = THREE.MathUtils.clamp(
      playerX + this.lookAhead.x,
      this.bounds.minX,
      this.bounds.maxX
    );
    const clampedZ = THREE.MathUtils.clamp(
      playerZ + this.lookAhead.z,
      this.bounds.minZ,
      this.bounds.maxZ
    );
    this.desiredTarget.set(clampedX, playerY + 1.05, clampedZ);

    const rad = THREE.MathUtils.degToRad(this.currentAngleDeg);
    const offsetY = Math.sin(rad) * this.currentDistance;
    const offsetZ = Math.cos(rad) * this.currentDistance;

    const camX = this.desiredTarget.x;
    const camZ = this.desiredTarget.z + offsetZ;
    // Prevent camera from clipping below outdoor hillside terrain behind the player
    const terrainUnderCam = this.groundHeightFn(camX, camZ);
    const minClearY = terrainUnderCam + 2.4;
    const camY = Math.max(this.desiredTarget.y + offsetY, minClearY);

    this.desiredCamPos.set(camX, camY, camZ);

    if (!this.initialized) {
      this.currentTarget.copy(this.desiredTarget);
      this.camera.position.copy(this.desiredCamPos);
      this.camera.lookAt(this.currentTarget);
      this.initialized = true;
      return;
    }

    this.currentTarget.x = THREE.MathUtils.damp(this.currentTarget.x, this.desiredTarget.x, 8.5, dt);
    this.currentTarget.y = THREE.MathUtils.damp(this.currentTarget.y, this.desiredTarget.y, 8.5, dt);
    this.currentTarget.z = THREE.MathUtils.damp(this.currentTarget.z, this.desiredTarget.z, 8.5, dt);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 7.5, dt);

    this.camera.lookAt(this.currentTarget);
  }
}
