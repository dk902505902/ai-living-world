import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { CircleCollider } from '../physics/CollisionSystem';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import { MAYOR_HOME_POS } from '../world/regions/VillageMapData';
import { CharacterAnimState, CharacterRigBase } from './CharacterRigBase';

/**
 * Mayor Aldric — Male Civic Leader of Oakridge Village.
 * Positioned in front of Mayor's Town Hall, greets the World Owner, and opens Mayor AI chat.
 */
export class MayorCharacter {
  readonly id = 'npc_mayor';
  readonly name = 'Mayor Aldric';
  readonly rig: CharacterRigBase;
  readonly root: THREE.Group;
  readonly interactable: InteractableSceneObject;
  readonly collider: CircleCollider;

  private currentYaw = MAYOR_HOME_POS.yaw;
  private isTalking = false;
  private talkPulseTimer = 0;

  constructor(tracker: ResourceTracker) {
    this.rig = new CharacterRigBase(
      {
        bodyType: 'male',
        heightScale: 1.04,
        skinColor: 0xe3b896,
        hairColor: 0x6f6866,
        eyeColor: 0x263547,
        tunicColor: 0x23385b, // Deep noble navy velvet coat
        accentColor: 0xd9a841, // Gold civic trim & chain of office
        pantsColor: 0x2a272c,
        bootColor: 0x3b281c,
        capeColor: 0x1b2c47,
        hasBeard: true,
        hairStyle: 'short_noble',
        heldProp: 'scroll',
        hasGoldChain: true,
        ringColor: 0xf4c55b,
      },
      tracker
    );

    this.root = this.rig.root;
    this.root.name = 'NPC_MayorAldric';
    this.root.position.set(MAYOR_HOME_POS.x, 0, MAYOR_HOME_POS.z);
    this.root.rotation.y = this.currentYaw;

    this.collider = {
      x: MAYOR_HOME_POS.x,
      z: MAYOR_HOME_POS.z,
      radius: 0.62,
    };

    this.interactable = {
      def: {
        id: this.id,
        type: 'npc',
        title: 'Mayor Aldric',
        actionLabel: 'Talk to Mayor',
        discoveredText: 'Mayor Aldric awaits your civic directives.',
        x: MAYOR_HOME_POS.x,
        z: MAYOR_HOME_POS.z,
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
      this.talkPulseTimer = 3.5;
    }
  }

  getLocationSummary(): string {
    return "Mayor's Town Hall Plaza";
  }

  update(dt: number, playerX: number, playerZ: number): void {
    const dx = playerX - this.root.position.x;
    const dz = playerZ - this.root.position.z;
    const dist = Math.hypot(dx, dz);

    let desiredYaw = MAYOR_HOME_POS.yaw;
    if (dist < 7.5) {
      desiredYaw = Math.atan2(dx, dz);
    }

    let delta = desiredYaw - this.currentYaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.currentYaw += delta * Math.min(1, dt * 4.5);
    this.root.rotation.y = this.currentYaw;

    if (this.talkPulseTimer > 0) {
      this.talkPulseTimer = Math.max(0, this.talkPulseTimer - dt);
    }

    const animState: CharacterAnimState =
      this.isTalking || this.talkPulseTimer > 0 || dist < 3.0 ? 'talk' : 'idle';
    this.rig.updateAnimation(dt, animState, 0);
  }
}
