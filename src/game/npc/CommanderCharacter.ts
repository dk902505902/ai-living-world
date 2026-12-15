import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { CircleCollider } from '../physics/CollisionSystem';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import { COMMANDER_HOME_POS } from '../world/regions/VillageMapData';
import { createHumanAvatar, LoadedHumanAvatar } from '../assets/HumanAvatarLoader';
import { attachScultaModel } from '../assets/ScultaModelLoader';
import { CharacterAnimState, CharacterRigBase } from './CharacterRigBase';

/**
 * Commander Lyra — Female Military & Defense Leader of Oakridge Village.
 * Clearly visible articulated 3D armored commander patrolling Commander Headquarters Plaza,
 * halting and turning crisply to greet the World Owner and open private Commander AI chat.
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
    { x: COMMANDER_HOME_POS.x + 3.4, z: COMMANDER_HOME_POS.z - 2.4, dwell: 4.5 },
    { x: COMMANDER_HOME_POS.x + 1.8, z: COMMANDER_HOME_POS.z + 3.2, dwell: 4.8 },
  ];
  private waypointIdx = 0;
  private dwellTimer = 5.0;
  private currentYaw = COMMANDER_HOME_POS.yaw;
  private isTalking = false;
  private commandGestureTimer = 0;
  private speechTimer = 0;
  private humanAvatar: LoadedHumanAvatar | null = null;

  constructor(tracker: ResourceTracker) {
    this.rig = new CharacterRigBase(
      {
        bodyType: 'female',
        heightScale: 1.08,
        skinColor: 0xedc6a9,
        hairColor: 0x8b3320, // Rich auburn braided commander hair
        eyeColor: 0x26483e,
        tunicColor: 0x3b222e,
        accentColor: 0xe6b44c, // Gold trim & hilt
        pantsColor: 0x242834,
        bootColor: 0x2f211c,
        capeColor: 0xb91c26, // Vivid crimson garrison commander cloak
        armorMetalColor: 0xc2ccd9, // Bright forged steel cuirass & pauldrons
        hasCirclet: true,
        hairStyle: 'braid_commander',
        heldProp: 'sheathed_sword',
        ringColor: 0xf87171,
        nameplateTitle: 'Commander Lyra',
        nameplateSubtitle: 'Commander HQ · Defense',
        nameplateAccent: '#f87171',
      },
      tracker
    );

    // Attach Sculta-crafted longsword & heater shield to Commander Lyra
    attachScultaModel(this.rig.rightArmPivot, '/models/commander_sword.glb', {
      position: [0.0, -0.50, 0.08],
      rotation: [Math.PI / 2 - 0.18, 0, 0],
      scale: 0.95,
      castShadow: true,
    });
    attachScultaModel(this.rig.leftArmPivot, '/models/commander_shield.glb', {
      position: [-0.08, -0.34, 0.08],
      rotation: [0, -Math.PI / 2.2, 0],
      scale: 0.9,
      castShadow: true,
    });

    this.root = this.rig.root;
    void createHumanAvatar({
      url: '/models/fuse_woman.glb',
      targetHeight: 1.74,
      facingRotationY: 0,
      useSoldierAnimations: false,
      stripMixamoPrefix: false,
    }).then((avatar) => {
      if (!avatar) return;
      this.humanAvatar = avatar;
      this.rig.bodyRoot.visible = false;
      this.root.add(avatar.group);
    });
    this.root.name = 'NPC_CommanderLyra';
    this.root.position.set(COMMANDER_HOME_POS.x, 0, COMMANDER_HOME_POS.z);
    this.root.rotation.y = this.currentYaw;

    this.collider = {
      x: COMMANDER_HOME_POS.x,
      z: COMMANDER_HOME_POS.z,
      radius: 0.65,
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
        radius: 0.65,
        interactRange: 4.0,
        isRelic: false,
      },
      group: this.root,
      activated: false,
    };
  }

  setTalking(active: boolean): void {
    this.isTalking = active;
    if (active) {
      this.commandGestureTimer = 3.6;
    }
  }

  showSpeechBubble(text: string | null, durationSec = 5.5): void {
    if (!text) {
      this.speechTimer = 0;
      this.rig.setSpeechBubble(null);
      return;
    }
    this.speechTimer = durationSec;
    this.rig.setSpeechBubble(text, '#f87171');
  }

  getLocationSummary(): string {
    return 'Commander Headquarters Courtyard';
  }

  update(dt: number, playerX: number, playerZ: number): void {
    if (this.speechTimer > 0) {
      this.speechTimer -= dt;
      if (this.speechTimer <= 0) {
        this.speechTimer = 0;
        this.rig.setSpeechBubble(null);
      }
    }

    const dxP = playerX - this.root.position.x;
    const dzP = playerZ - this.root.position.z;
    const distToPlayer = Math.hypot(dxP, dzP);

    if (this.commandGestureTimer > 0) {
      this.commandGestureTimer = Math.max(0, this.commandGestureTimer - dt);
    }

    let animState: CharacterAnimState = 'idle';
    let speedNorm = 0;

    // Halt patrol respectfully whenever the World Owner approaches or speaks
    if (this.isTalking || distToPlayer < 5.6) {
      this.rotateToward(Math.atan2(dxP, dzP), dt);
      animState =
        this.isTalking || this.commandGestureTimer > 0
          ? 'command'
          : distToPlayer < 3.4
            ? 'talk'
            : 'idle';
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

    if (this.humanAvatar) {
      this.humanAvatar.setAnimState(animState === 'walk' ? 'walk' : 'idle');
      this.humanAvatar.update(dt);
    } else {
      this.rig.updateAnimation(dt, animState, speedNorm);
    }
  }

  private rotateToward(desiredYaw: number, dt: number): void {
    let delta = desiredYaw - this.currentYaw;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.currentYaw += delta * Math.min(1, dt * 5.2);
    this.root.rotation.y = this.currentYaw;
  }
}
