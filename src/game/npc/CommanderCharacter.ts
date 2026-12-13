import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { CircleCollider } from '../physics/CollisionSystem';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import { COMMANDER_HOME_POS } from '../world/regions/VillageMapData';
import { CharacterAnimState, CharacterRigBase } from './CharacterRigBase';

/**
 * Commander Lyra — Female Military & Defense Leader of Oakridge Village.
 * Patrols calmly in front of Commander Headquarters and opens Commander AI chat.
 */
export class CommanderCharacter {
  readonly id = 'npc_commander';
  readonly name = 'Commander Lyra';
  readonly rig: CharacterRigBase;
  readonly root: THREE.Group;
  readonly interactable: InteractableSceneObject;
  readonly collider: CircleCollider;

  private readonly patrolPoints = [
    { x: COMMANDER_HOME_POS.x, z: COMMANDER_HOME_POS.z, dwell: 5.5 },
    { x: COMMANDER_HOME_POS.x - 1.2, z: COMMANDER_HOME_POS.z - 4.0, dwell: 4.5 },
    { x: COMMANDER_HOME_POS.x - 1.0, z: COMMANDER_HOME_POS.z + 3.4, dwell: 4.8 },
  ];
  private waypointIdx = 0;
  private dwellTimer = 4.0;
  private currentYaw = COMMANDER_HOME_POS.yaw;
  private isTalking = false;
  private commandGestureTimer = 0;

  constructor(tracker: ResourceTracker) {
    this.rig = new CharacterRigBase(
      {
        bodyType: 'female',
        heightScale: 0.99,
        skinColor: 0xe9c2a5,
        hairColor: 0x6e2b1d, // Auburn braided hair
        eyeColor: 0x26483e,
        tunicColor: 0x3b2a33,
        accentColor: 0xc89a42,
        pantsColor: 0x24262e,
        bootColor: 0x2e201a,
        capeColor: 0x8b212a, // Crimson garrison cloak
        armorMetalColor: 0x9aa4b4, // Forged steel cuirass & pauldrons
        hairStyle: 'braid_commander',
        heldProp: 'sheathed_sword',
        ringColor: 0xe6655c,
      },
      tracker
    );

    this.root = this.rig.root;
    this.root.name = 'NPC_CommanderLyra';
    this.root.position.set(COMMANDER_HOME_POS.x, 0, COMMANDER_HOME_POS.z);
    this.root.rotation.y = this.currentYaw;

    this.collider = {
      x: COMMANDER_HOME_POS.x,
      z: COMMANDER_HOME_POS.z,
      radius: 0.62,
    };

    this.interactable = {
      def: {
        id: this.id,
        type: 'npc',
        title: 'Commander Lyra',
        actionLabel: 'Talk to Commander',
        discoveredText: 'Commander Lyra stands ready for defense reports and directives.',
        x: COMMANDER_HOME_POS.x,
        z: COMMANDER_HOME_POS.z,
        radius: 0.62,
        interactRange: 3.6,
        isRelic: false,
      },
      group: this.root,
      activated: false,
    };
  }

  setTalking(active: boolean): void {
    this.isTalking = active;
    if (active) {
      this.commandGestureTimer = 3.2;
    }
  }

  getLocationSummary(): string {
    return 'Commander Headquarters Courtyard';
  }

  update(dt: number, playerX: number, playerZ: number): void {
    const dxP = playerX - this.root.position.x;
    const dzP = playerZ - this.root.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);

    if (this.commandGestureTimer > 0) {
      this.commandGestureTimer = Math.max(0, this.commandGestureTimer - dt);
    }

    let animState: CharacterAnimState = 'idle';
    let speedNorm = 0;

    // Halt patrol respectfully whenever the World Owner approaches or speaks
    if (this.isTalking || distToPlayer < 4.6) {
      this.rotateToward(Math.atan2(dxP, dzP), dt);
      animState = this.isTalking || this.commandGestureTimer > 0 ? 'command' : 'idle';
    } else if (this.dwellTimer > 0) {
      this.dwellTimer -= dt;
      this.rotateToward(-Math.PI / 2, dt);
      animState = 'idle';
    } else {
      const target = this.patrolPoints[this.waypointIdx];
      const tx = target.x - this.root.position.x;
      const tz = target.z - this.root.position.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.25) {
        this.dwellTimer = target.dwell;
        this.waypointIdx = (this.waypointIdx + 1) % this.patrolPoints.length;
      } else {
        const moveSpeed = 1.65;
        const step = Math.min(dist, moveSpeed * dt);
        this.root.position.x += (tx / dist) * step;
        this.root.position.z += (tz / dist) * step;
        this.rotateToward(Math.atan2(tx, tz), dt);
        animState = 'walk';
        speedNorm = 0.65;
      }
    }

    // Keep interactable & collider synced to Commander's live courtyard position
    this.collider.x = this.root.position.x;
    this.collider.z = this.root.position.z;
    this.interactable.def.x = this.root.position.x;
    this.interactable.def.z = this.root.position.z;

    this.rig.updateAnimation(dt, animState, speedNorm);
  }

  private rotateToward(desiredYaw: number, dt: number): void {
    let delta = desiredYaw - this.currentYaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.currentYaw += delta * Math.min(1, dt * 5.0);
    this.root.rotation.y = this.currentYaw;
  }
}
