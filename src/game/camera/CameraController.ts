import * as THREE from 'three';
import { WORLD_CAMERA_BOUNDS } from '../world/DungeonMapData';

export interface CameraConfig {
  /** Distance behind player (3.0m - 16.5m) */
  distance: number;
  /** Pitch / elevation angle in degrees (4° - 58°) */
  angleDeg: number;
  /** Optional right-shoulder offset in meters (Free Fire / GTA 6 framing) */
  shoulderOffset?: number;
  /** Optional base vertical FOV in degrees */
  fov?: number;
}

export interface CameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CameraPreset {
  label: string;
  distance: number;
  angleDeg: number;
  shoulderOffset: number;
  fov: number;
  isOverTheShoulder: boolean;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    label: 'Free Fire',
    distance: 4.8,
    angleDeg: 14,
    shoulderOffset: 0.68,
    fov: 60,
    isOverTheShoulder: true,
  },
  {
    label: 'GTA Close',
    distance: 3.6,
    angleDeg: 11,
    shoulderOffset: 0.72,
    fov: 62,
    isOverTheShoulder: true,
  },
  {
    label: 'GTA Wide',
    distance: 6.6,
    angleDeg: 18,
    shoulderOffset: 0.52,
    fov: 58,
    isOverTheShoulder: true,
  },
  {
    label: 'Classic Top',
    distance: 12.6,
    angleDeg: 48,
    shoulderOffset: 0,
    fov: 46,
    isOverTheShoulder: false,
  },
];

export type CameraCollisionRayFn = (
  x0: number,
  z0: number,
  x1: number,
  z1: number
) => { x: number; z: number; hitFraction: number };

/**
 * Free Fire / GTA 6 style 360-degree third-person over-the-shoulder camera:
 * - Low, cinematic behind-player framing with right-shoulder offset for clear forward sightlines
 * - Smooth 360° touch-drag / mouse-drag yaw & vertical pitch orbit
 * - Fast wall & building spring-arm collision avoidance + terrain & dungeon ceiling clearance
 * - Subtle GTA-style auto-follow behind movement after manual look idle + sprint FOV boost
 * - Preserves optional Classic Top aerial preset for village inspection
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;

  private targetDistance: number;
  private targetPitchDeg: number;
  private targetShoulderOffset: number;
  private targetBaseFov: number;
  private sensitivity = 1.0;

  private currentDistance: number;
  private currentPitchDeg: number;
  private currentShoulderOffset: number;
  private currentFov: number;
  private springArmFraction = 1;

  /**
   * Azimuth around Y-axis in radians.
   * yaw = 0 places camera South (+Z) of player looking North (-Z).
   * Camera back direction = (sin(yaw), cos(yaw)), forward = (-sin(yaw), -cos(yaw)).
   */
  private targetYaw = 0;
  private currentYaw = 0;
  private manualLookCooldown = 0;

  private aspect = 16 / 9;
  private bounds: CameraBounds = WORLD_CAMERA_BOUNDS;
  private groundHeightFn: (x: number, z: number) => number = () => 0;
  private collisionRayFn: CameraCollisionRayFn | null = null;
  private isOutdoorRegion = false;

  private readonly currentLookAt = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();

  private initialized = false;

  constructor(aspect: number, initialConfig: CameraConfig) {
    this.aspect = Math.max(0.4, aspect);
    const defaultPreset = CAMERA_PRESETS[0];
    this.targetDistance = THREE.MathUtils.clamp(initialConfig.distance, 3.0, 17.5);
    this.targetPitchDeg = THREE.MathUtils.clamp(initialConfig.angleDeg, -10, 62);
    this.targetShoulderOffset =
      initialConfig.shoulderOffset ??
      (this.targetDistance <= 8.5 ? defaultPreset.shoulderOffset : 0);
    this.targetBaseFov =
      initialConfig.fov ?? (this.targetDistance <= 8.5 ? defaultPreset.fov : 46);

    this.currentDistance = this.targetDistance;
    this.currentPitchDeg = this.targetPitchDeg;
    this.currentShoulderOffset = this.targetShoulderOffset;
    this.currentFov = this.computeEffectiveFov(this.targetBaseFov, 0);

    this.camera = new THREE.PerspectiveCamera(this.currentFov, this.aspect, 0.18, 220);
  }

  getYaw(): number {
    return this.currentYaw;
  }

  getPitchDeg(): number {
    return this.currentPitchDeg;
  }

  setSensitivity(multiplier: number): void {
    this.sensitivity = THREE.MathUtils.clamp(multiplier, 0.3, 2.5);
  }

  setViewDistance(farMeters: number): void {
    const clampedFar = THREE.MathUtils.clamp(farMeters, 55, 260);
    if (Math.abs(this.camera.far - clampedFar) > 0.5) {
      this.camera.far = clampedFar;
      this.camera.updateProjectionMatrix();
    }
  }

  isOverTheShoulder(): boolean {
    return this.targetShoulderOffset > 0.1 || this.targetDistance <= 8.2;
  }

  setConfig(config: CameraConfig): void {
    this.targetDistance = THREE.MathUtils.clamp(config.distance, 3.0, 17.5);
    this.targetPitchDeg = THREE.MathUtils.clamp(config.angleDeg, -10, 62);
    if (typeof config.shoulderOffset === 'number') {
      this.targetShoulderOffset = THREE.MathUtils.clamp(config.shoulderOffset, 0, 1.1);
    } else {
      // Automatically scale shoulder framing when distance slider is dragged between TPS & Top-down
      this.targetShoulderOffset =
        this.targetDistance <= 7.5
          ? 0.68
          : this.targetDistance >= 10.5
            ? 0
            : THREE.MathUtils.lerp(0.68, 0, (this.targetDistance - 7.5) / 3.0);
    }
    if (typeof config.fov === 'number') {
      this.targetBaseFov = THREE.MathUtils.clamp(config.fov, 44, 72);
    } else {
      this.targetBaseFov =
        this.targetDistance <= 7.5
          ? 60
          : this.targetDistance >= 10.5
            ? 46
            : THREE.MathUtils.lerp(60, 46, (this.targetDistance - 7.5) / 3.0);
    }
  }

  setRegionLimits(
    bounds: CameraBounds,
    groundHeightFn: (x: number, z: number) => number,
    isOutdoor = false,
    collisionRayFn?: CameraCollisionRayFn
  ): void {
    this.bounds = bounds;
    this.groundHeightFn = groundHeightFn;
    this.isOutdoorRegion = isOutdoor;
    if (collisionRayFn) {
      this.collisionRayFn = collisionRayFn;
    }
  }

  /**
   * Free Fire / GTA 6 free-look rotation from right-side touch swipe or mouse drag.
   * deltaX > 0 (drag right) turns camera view right (clockwise from above).
   * deltaY > 0 (drag down) raises camera / tilts view downward.
   */
  addLookDelta(deltaX: number, deltaY: number): void {
    const yawSensitivity = 0.0058 * this.sensitivity;
    const pitchSensitivity = 0.16 * this.sensitivity;

    this.targetYaw -= deltaX * yawSensitivity;
    // Wrap yaw cleanly into [-PI, PI]
    if (this.targetYaw > Math.PI) this.targetYaw -= Math.PI * 2;
    if (this.targetYaw < -Math.PI) this.targetYaw += Math.PI * 2;

    const minPitch = this.isOverTheShoulder() ? -10 : 24;
    const maxPitch = this.isOverTheShoulder() ? 46 : 62;
    this.targetPitchDeg = THREE.MathUtils.clamp(
      this.targetPitchDeg + deltaY * pitchSensitivity,
      minPitch,
      maxPitch
    );
    this.manualLookCooldown = 1.8;
  }

  /**
   * Resets yaw to North-facing (classic top-down alignment).
   */
  resetYawToNorth(): void {
    this.targetYaw = 0;
  }

  /**
   * Smooth mouse-wheel zoom between close GTA shoulder and wide open-world view.
   */
  adjustDistance(deltaMeters: number): void {
    this.setConfig({
      distance: THREE.MathUtils.clamp(this.targetDistance + deltaMeters, 3.0, 16.0),
      angleDeg: this.targetPitchDeg,
    });
  }

  /**
   * Aligns the camera directly behind the character's facing yaw (used on spawn & region transitions).
   */
  alignBehindPlayer(playerYaw: number, instant = false): void {
    let behindYaw = playerYaw + Math.PI;
    while (behindYaw > Math.PI) behindYaw -= Math.PI * 2;
    while (behindYaw < -Math.PI) behindYaw += Math.PI * 2;
    this.targetYaw = behindYaw;
    if (instant) {
      this.currentYaw = behindYaw;
    }
  }

  snapTo(playerX: number, playerY: number, playerZ: number, playerYaw?: number): void {
    if (typeof playerYaw === 'number') {
      if (this.isOverTheShoulder()) {
        this.alignBehindPlayer(playerYaw, true);
      } else {
        this.targetYaw = 0;
        this.currentYaw = 0;
      }
    }
    this.springArmFraction = 1;
    this.initialized = false;
    this.update(0.016, playerX, playerY, playerZ, 0, 0, 0);
  }

  resize(width: number, height: number): void {
    if (height <= 0) return;
    this.aspect = width / height;
    this.camera.aspect = this.aspect;
    this.camera.fov = this.computeEffectiveFov(this.targetBaseFov, 0);
    this.camera.updateProjectionMatrix();
  }

  private computeEffectiveFov(baseFov: number, speedNorm: number): number {
    const aspectBonus = this.aspect < 0.75 ? 10 : this.aspect < 1.1 ? 5 : 0;
    const sprintBoost = this.isOverTheShoulder() ? speedNorm * 3.8 : 0;
    return THREE.MathUtils.clamp(baseFov + aspectBonus + sprintBoost, 44, 76);
  }

  update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    velX: number,
    velZ: number,
    strafeInputX = 0
  ): void {
    if (this.manualLookCooldown > 0) {
      this.manualLookCooldown = Math.max(0, this.manualLookCooldown - dt);
    }

    const horizSpeed = Math.hypot(velX, velZ);
    const speedNorm = Math.min(1, horizSpeed / 6.8);

    // Subtle GTA 6 / Free Fire auto-follow: gently swings behind turning runs when user isn't dragging
    if (
      this.isOverTheShoulder() &&
      this.manualLookCooldown <= 0 &&
      horizSpeed > 1.8 &&
      Math.abs(strafeInputX) > 0.28
    ) {
      this.targetYaw -= strafeInputX * 0.55 * dt;
      if (this.targetYaw > Math.PI) this.targetYaw -= Math.PI * 2;
      if (this.targetYaw < -Math.PI) this.targetYaw += Math.PI * 2;
    }

    // Shortest-angle yaw damping for silky rotation
    let yawDiff = this.targetYaw - this.currentYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.currentYaw += yawDiff * (1 - Math.exp(-16 * dt));
    while (this.currentYaw > Math.PI) this.currentYaw -= Math.PI * 2;
    while (this.currentYaw < -Math.PI) this.currentYaw += Math.PI * 2;

    this.currentDistance = THREE.MathUtils.damp(this.currentDistance, this.targetDistance, 9, dt);
    this.currentPitchDeg = THREE.MathUtils.damp(this.currentPitchDeg, this.targetPitchDeg, 13, dt);
    this.currentShoulderOffset = THREE.MathUtils.damp(
      this.currentShoulderOffset,
      this.targetShoulderOffset,
      9,
      dt
    );

    const desiredFov = this.computeEffectiveFov(this.targetBaseFov, speedNorm);
    const nextFov = THREE.MathUtils.damp(this.currentFov, desiredFov, 6, dt);
    if (Math.abs(nextFov - this.currentFov) > 0.03) {
      this.currentFov = nextFov;
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const sinYaw = Math.sin(this.currentYaw);
    const cosYaw = Math.cos(this.currentYaw);
    // Camera basis on XZ plane
    const forwardX = -sinYaw;
    const forwardZ = -cosYaw;
    const rightX = cosYaw;
    const rightZ = -sinYaw;

    const pitchRad = THREE.MathUtils.degToRad(this.currentPitchDeg);
    const cosPitch = Math.cos(pitchRad);
    const sinPitch = Math.sin(pitchRad);

    // Pivot sits at adventurer's right shoulder (Free Fire / GTA 6 framing) or center for Classic Top
    const pivotHeight = this.isOverTheShoulder() ? 1.54 : 1.05;
    const clampedBaseX = THREE.MathUtils.clamp(playerX, this.bounds.minX, this.bounds.maxX);
    const clampedBaseZ = THREE.MathUtils.clamp(playerZ, this.bounds.minZ, this.bounds.maxZ);

    const pivotX = clampedBaseX + rightX * this.currentShoulderOffset;
    const pivotY = playerY + pivotHeight;
    const pivotZ = clampedBaseZ + rightZ * this.currentShoulderOffset;

    // Ideal unobstructed camera position behind shoulder
    const horizDist = Math.max(0.6, cosPitch * this.currentDistance);
    const idealCamX = pivotX + sinYaw * horizDist;
    const idealCamZ = pivotZ + cosYaw * horizDist;

    // Spring-arm wall/building collision check (pulls in fast, releases smoothly)
    let targetArmFraction = 1;
    if (this.collisionRayFn) {
      const hit = this.collisionRayFn(clampedBaseX, clampedBaseZ, idealCamX, idealCamZ);
      targetArmFraction = hit.hitFraction;
    }

    const armLambda = targetArmFraction < this.springArmFraction ? 24 : 6.5;
    this.springArmFraction = THREE.MathUtils.damp(
      this.springArmFraction,
      targetArmFraction,
      armLambda,
      dt
    );

    const effectiveDist = this.currentDistance * this.springArmFraction;
    const effectiveHoriz = Math.max(0.55, cosPitch * effectiveDist);
    const camX = pivotX + sinYaw * effectiveHoriz;
    const camZ = pivotZ + cosYaw * effectiveHoriz;

    const rawCamY = pivotY + sinPitch * effectiveDist;
    // Sample terrain along the entire camera ray so hills/slopes between player and camera never clip the lens
    let minTerrainCamY = this.groundHeightFn(camX, camZ) + (this.isOverTheShoulder() ? 0.62 : 2.2);
    if (this.isOutdoorRegion) {
      const clearance = this.isOverTheShoulder() ? 0.56 : 1.4;
      for (let i = 1; i <= 4; i++) {
        const t = i / 5;
        const sx = THREE.MathUtils.lerp(clampedBaseX, camX, t);
        const sz = THREE.MathUtils.lerp(clampedBaseZ, camZ, t);
        const terrainY = this.groundHeightFn(sx, sz) + clearance;
        const rayYAtT = THREE.MathUtils.lerp(pivotY, rawCamY, t);
        if (terrainY > rayYAtT) {
          const requiredCamY = pivotY + (terrainY - pivotY) / t;
          if (requiredCamY > minTerrainCamY) {
            minTerrainCamY = requiredCamY;
          }
        }
      }
    }
    // Keep dungeon camera safely beneath stone ceilings (~4.6m high)
    const maxCamY = this.isOutdoorRegion ? 42 : 4.25;
    const camY = THREE.MathUtils.clamp(
      Math.max(rawCamY, minTerrainCamY),
      Math.min(minTerrainCamY, maxCamY),
      maxCamY
    );

    this.desiredCamPos.set(camX, camY, camZ);

    // Look ahead past the right shoulder along camera's forward aim line (authentic Free Fire / GTA 6 perspective)
    const lookForwardDist = this.isOverTheShoulder() ? 7.5 : 0;
    const lookPitchY = this.isOverTheShoulder() ? -Math.sin(pitchRad) * 2.2 : 0;
    this.desiredLookAt.set(
      pivotX + forwardX * lookForwardDist,
      pivotY + 0.14 + lookPitchY,
      pivotZ + forwardZ * lookForwardDist
    );

    if (!this.initialized) {
      this.currentLookAt.copy(this.desiredLookAt);
      this.camera.position.copy(this.desiredCamPos);
      this.camera.lookAt(this.currentLookAt);
      this.initialized = true;
      return;
    }

    const followLambda = this.isOverTheShoulder() ? 18 : 8.5;
    this.currentLookAt.x = THREE.MathUtils.damp(this.currentLookAt.x, this.desiredLookAt.x, followLambda, dt);
    this.currentLookAt.y = THREE.MathUtils.damp(this.currentLookAt.y, this.desiredLookAt.y, followLambda, dt);
    this.currentLookAt.z = THREE.MathUtils.damp(this.currentLookAt.z, this.desiredLookAt.z, followLambda, dt);

    const posLambda = this.isOverTheShoulder() ? 16 : 7.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, posLambda, dt);

    this.camera.lookAt(this.currentLookAt);
  }
}
