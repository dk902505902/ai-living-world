import * as THREE from 'three';
import { WORLD_CAMERA_BOUNDS } from '../world/DungeonMapData';

export interface CameraConfig {
  /** Distance from player along view vector (9m - 18m) */
  distance: number;
  /** Elevation angle in degrees (38° - 62°) */
  angleDeg: number;
}

export const CAMERA_PRESETS: Array<{ label: string; distance: number; angleDeg: number }> = [
  { label: 'Standard', distance: 12.6, angleDeg: 48 },
  { label: 'Close', distance: 9.8, angleDeg: 42 },
  { label: 'Wide', distance: 15.8, angleDeg: 55 },
];

/**
 * Brawl Stars-inspired elevated angled third-person camera with smooth exponential damping,
 * subtle directional look-ahead, zero shake, and dungeon boundary respect.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;

  private targetDistance: number;
  private targetAngleDeg: number;
  private currentDistance: number;
  private currentAngleDeg: number;

  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();

  private initialized = false;

  constructor(aspect: number, initialConfig: CameraConfig) {
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.25, 110);
    this.targetDistance = initialConfig.distance;
    this.targetAngleDeg = initialConfig.angleDeg;
    this.currentDistance = initialConfig.distance;
    this.currentAngleDeg = initialConfig.angleDeg;
  }

  setConfig(config: CameraConfig): void {
    this.targetDistance = THREE.MathUtils.clamp(config.distance, 8.5, 19.0);
    this.targetAngleDeg = THREE.MathUtils.clamp(config.angleDeg, 36, 65);
  }

  resize(width: number, height: number): void {
    if (height <= 0) return;
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Slight responsive FOV widening on narrow portrait phones so corridors remain readable
    this.camera.fov = aspect < 0.75 ? 54 : aspect < 1.1 ? 50 : 46;
    this.camera.updateProjectionMatrix();
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    velX: number,
    velZ: number
  ): void {
    // Smoothly interpolate distance & elevation angle
    this.currentDistance = THREE.MathUtils.damp(this.currentDistance, this.targetDistance, 7, dt);
    this.currentAngleDeg = THREE.MathUtils.damp(this.currentAngleDeg, this.targetAngleDeg, 7, dt);

    // Subtle look-ahead in movement direction so ahead-of-player space is visible
    const targetAheadX = THREE.MathUtils.clamp(velX * 0.22, -1.35, 1.35);
    const targetAheadZ = THREE.MathUtils.clamp(velZ * 0.22, -1.35, 1.35);
    this.lookAhead.x = THREE.MathUtils.damp(this.lookAhead.x, targetAheadX, 4.5, dt);
    this.lookAhead.z = THREE.MathUtils.damp(this.lookAhead.z, targetAheadZ, 4.5, dt);

    // Clamp look target cleanly inside dungeon world boundaries
    const clampedX = THREE.MathUtils.clamp(
      playerX + this.lookAhead.x,
      WORLD_CAMERA_BOUNDS.minX,
      WORLD_CAMERA_BOUNDS.maxX
    );
    const clampedZ = THREE.MathUtils.clamp(
      playerZ + this.lookAhead.z,
      WORLD_CAMERA_BOUNDS.minZ,
      WORLD_CAMERA_BOUNDS.maxZ
    );
    this.desiredTarget.set(clampedX, 1.05, clampedZ);

    const rad = THREE.MathUtils.degToRad(this.currentAngleDeg);
    const offsetY = Math.sin(rad) * this.currentDistance;
    const offsetZ = Math.cos(rad) * this.currentDistance;

    this.desiredCamPos.set(
      this.desiredTarget.x,
      this.desiredTarget.y + offsetY,
      this.desiredTarget.z + offsetZ
    );

    if (!this.initialized) {
      this.currentTarget.copy(this.desiredTarget);
      this.camera.position.copy(this.desiredCamPos);
      this.camera.lookAt(this.currentTarget);
      this.initialized = true;
      return;
    }

    // Silky frame-rate-independent damping with zero jitter
    this.currentTarget.x = THREE.MathUtils.damp(this.currentTarget.x, this.desiredTarget.x, 8.5, dt);
    this.currentTarget.y = THREE.MathUtils.damp(this.currentTarget.y, this.desiredTarget.y, 8.5, dt);
    this.currentTarget.z = THREE.MathUtils.damp(this.currentTarget.z, this.desiredTarget.z, 8.5, dt);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 7.5, dt);

    this.camera.lookAt(this.currentTarget);
  }
}
