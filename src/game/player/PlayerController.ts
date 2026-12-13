import * as THREE from 'three';
import { CollisionSystem } from '../physics/CollisionSystem';
import { PLAYER_SPAWN } from '../world/DungeonMapData';
import { PlayerAnimState, PlayerModel } from './PlayerModel';

export interface PlayerMoveInput {
  /** Normalized horizontal movement (-1 left, +1 right) */
  moveX: number;
  /** Normalized vertical movement (-1 forward/north, +1 back/south) */
  moveZ: number;
  /** Magnitude 0..1 */
  magnitude: number;
}

export interface PlayerSnapshot {
  x: number;
  z: number;
  yaw: number;
  velocityX: number;
  velocityZ: number;
  state: PlayerAnimState;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  actionCooldownNorm: number;
}

/**
 * Controls the 3D fantasy adventurer: 360-degree movement, acceleration,
 * shortest-angle yaw rotation, collision sliding, dash-slash action, and stamina.
 */
export class PlayerController {
  readonly position = new THREE.Vector3(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
  readonly velocity = new THREE.Vector3();

  private yaw = Math.PI; // Facing North (-Z) down the main corridor
  private state: PlayerAnimState = 'idle';

  private health = 100;
  private readonly maxHealth = 100;
  private stamina = 100;
  private readonly maxStamina = 100;

  private actionTimer = 0;
  private readonly actionDuration = 0.34;
  private actionCooldown = 0;
  private readonly actionCooldownMax = 0.65;
  private interactAnimTimer = 0;
  private footstepAccum = 0;

  private readonly playerRadius = 0.44;
  private readonly walkSpeed = 3.2;
  private readonly runSpeed = 6.2;

  constructor(
    readonly model: PlayerModel,
    private collision: CollisionSystem
  ) {
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.yaw;
  }

  /**
   * Triggers a crisp forward blade slash / dash lunge if off cooldown and stamina allows.
   */
  triggerAction(): boolean {
    if (this.actionCooldown > 0 || this.stamina < 18) return false;
    this.actionTimer = this.actionDuration;
    this.actionCooldown = this.actionCooldownMax;
    this.stamina = Math.max(0, this.stamina - 22);
    this.state = 'action';
    return true;
  }

  triggerInteractAnimation(targetX: number, targetZ: number): void {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    if (dx * dx + dz * dz > 0.01) {
      this.yaw = Math.atan2(dx, dz);
    }
    this.interactAnimTimer = 0.36;
  }

  update(
    dt: number,
    elapsed: number,
    input: PlayerMoveInput,
    onFootstep?: () => void
  ): void {
    // Cooldowns & stamina regeneration
    if (this.actionCooldown > 0) {
      this.actionCooldown = Math.max(0, this.actionCooldown - dt);
    }
    if (this.interactAnimTimer > 0) {
      this.interactAnimTimer = Math.max(0, this.interactAnimTimer - dt);
    }

    const isActing = this.actionTimer > 0;
    if (isActing) {
      this.actionTimer = Math.max(0, this.actionTimer - dt);
    }

    // Regenerate stamina smoothly when not lunging
    if (!isActing) {
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * 26);
    }

    // Desired velocity from 360-degree joystick / keyboard vector
    let targetVx = 0;
    let targetVz = 0;
    const mag = Math.min(1, Math.max(0, input.magnitude));

    if (isActing) {
      // Forward lunge impulse in current facing direction
      const progress = 1 - this.actionTimer / this.actionDuration;
      const lungeSpeed = progress < 0.55 ? 7.6 : 1.5;
      targetVx = Math.sin(this.yaw) * lungeSpeed;
      targetVz = Math.cos(this.yaw) * lungeSpeed;
    } else if (mag > 0.04) {
      const speed = mag > 0.65 ? THREE.MathUtils.lerp(this.walkSpeed, this.runSpeed, (mag - 0.65) / 0.35) : this.walkSpeed * (mag / 0.65);
      targetVx = input.moveX * speed;
      targetVz = input.moveZ * speed;

      // Smooth shortest-angle yaw rotation toward movement direction
      const targetYaw = Math.atan2(input.moveX, input.moveZ);
      let deltaYaw = targetYaw - this.yaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
      this.yaw += deltaYaw * (1 - Math.exp(-15 * dt));
    }

    // Smooth velocity damping (responsive feel on mobile thumbstick)
    const accelLambda = isActing ? 18 : mag > 0.04 ? 14 : 16;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, accelLambda, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, accelLambda, dt);

    // Integrate & resolve collision
    const nextX = this.position.x + this.velocity.x * dt;
    const nextZ = this.position.z + this.velocity.z * dt;
    const resolved = this.collision.resolveMovement(nextX, nextZ, this.playerRadius);
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    // Determine animation state
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (isActing) {
      this.state = 'action';
    } else if (this.interactAnimTimer > 0 && horizSpeed < 0.6) {
      this.state = 'interact';
    } else if (horizSpeed > 4.2) {
      this.state = 'run';
    } else if (horizSpeed > 0.35) {
      this.state = 'walk';
    } else {
      this.state = 'idle';
    }

    // Footstep cadence callback
    if (this.state === 'walk' || this.state === 'run') {
      const stepDist = this.state === 'run' ? 1.85 : 1.45;
      this.footstepAccum += horizSpeed * dt;
      if (this.footstepAccum >= stepDist) {
        this.footstepAccum -= stepDist;
        onFootstep?.();
      }
    } else {
      this.footstepAccum = 0.6;
    }

    // Sync Three.js model transform & procedural animations
    this.model.root.position.set(this.position.x, 0, this.position.z);
    this.model.root.rotation.y = this.yaw;

    const actionProgress = isActing ? 1 - this.actionTimer / this.actionDuration : 0;
    const speedNorm = Math.min(1, horizSpeed / this.runSpeed);
    this.model.updateAnimation(dt, elapsed, this.state, speedNorm, actionProgress);
  }

  getSnapshot(): PlayerSnapshot {
    return {
      x: this.position.x,
      z: this.position.z,
      yaw: this.yaw,
      velocityX: this.velocity.x,
      velocityZ: this.velocity.z,
      state: this.state,
      health: this.health,
      maxHealth: this.maxHealth,
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      actionCooldownNorm: this.actionCooldown / this.actionCooldownMax,
    };
  }
}
