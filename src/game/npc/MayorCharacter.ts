import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import { CircleCollider } from '../physics/CollisionSystem';
import { InteractableSceneObject } from '../world/DungeonBuilder';
import { MAYOR_HOME_POS } from '../world/regions/VillageMapData';
import { createHumanAvatar, LoadedHumanAvatar } from '../assets/HumanAvatarLoader';
import { attachScultaModel } from '../assets/ScultaModelLoader';
import { CharacterAnimState, CharacterRigBase } from './CharacterRigBase';

/**
 * Mayor Aldric — Male Civic Leader of Oakridge Village.
 * Clearly visible articulated 3D character patrolling calmly across Mayor's Town Hall Plaza,
 * turning warmly toward the World Owner and opening private Mayor AI chat.
 */
export class MayorCharacter {
  readonly id = 'npc_mayor';
  readonly name = 'Mayor Aldric';
  readonly rig: CharacterRigBase;
  readonly root: THREE.Group;
  readonly interactable: InteractableSceneObject;
  readonly collider: CircleCollider;

  private readonly strollPoints = [
    { x: MAYOR_HOME_POS.x, z: MAYOR_HOME_POS.z, dwell: 7.0 },
    { x: MAYOR_HOME_POS.x - 2.4, z: MAYOR_HOME_POS.z - 2.2, dwell: 5.5 },
    { x: MAYOR_HOME_POS.x + 2.5, z: MAYOR_HOME_POS.z - 1.6, dwell: 5.5 },
  ];
  private waypointIdx = 0;
  private dwellTimer = 6.5;
  private currentYaw = MAYOR_HOME_POS.yaw;
  private isTalking = false;
  private talkPulseTimer = 0;
  private speechTimer = 0;
  private humanAvatar: LoadedHumanAvatar | null = null;

  constructor(tracker: ResourceTracker) {
    this.rig = new CharacterRigBase(
      {
        bodyType: 'male',
        heightScale: 1.12,
        skinColor: 0xe8bf9d,
        hairColor: 0x8f8885, // Distinguished silver-grey noble hair & beard
        eyeColor: 0x263547,
        tunicColor: 0x1e3f73, // Royal sapphire velvet civic coat
        accentColor: 0xf0bd4c, // Gleaming gold trim & chain of office
        pantsColor: 0x282630,
        bootColor: 0x452d1e,
        capeColor: 0x7c1f2c, // Rich royal burgundy mantle cloak
        hasBeard: true,
        hasMantle: true,
        hasCirclet: true,
        hairStyle: 'short_noble',
        heldProp: 'scroll',
        hasGoldChain: true,
        ringColor: 0xfbbf24,
        nameplateTitle: 'Mayor Aldric',
        nameplateSubtitle: 'Town Hall · Civic Leader',
        nameplateAccent: '#fbbf24',
      },
      tracker
    );

    // Attach Sculta-crafted ceremonial gilded staff to Mayor's left hand
    attachScultaModel(this.rig.leftArmPivot, '/models/mayor_staff.glb', {
      position: [-0.04, -0.52, 0.08],
      rotation: [0.12, 0, 0.06],
      scale: 0.92,
      castShadow: true,
    });

    this.root = this.rig.root;
    void createHumanAvatar({
      url: '/models/readyplayer.me.glb',
      targetHeight: 1.80,
      facingRotationY: 0,
      useSoldierAnimations: true,
      stripMixamoPrefix: true,
    }).then((avatar) => {
      if (!avatar) return;
      this.humanAvatar = avatar;
      this.rig.bodyRoot.visible = false;
      this.root.add(avatar.group);
    });
    this.root.name = 'NPC_MayorAldric';
    this.root.position.set(MAYOR_HOME_POS.x, 0, MAYOR_HOME_POS.z);
    this.root.rotation.y = this.currentYaw;

    this.collider = {
      x: MAYOR_HOME_POS.x,
      z: MAYOR_HOME_POS.z,
      radius: 0.65,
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
      this.talkPulseTimer = 4.0;
    }
  }

  showSpeechBubble(text: string | null, durationSec = 5.5): void {
    if (!text) {
      this.speechTimer = 0;
      this.rig.setSpeechBubble(null);
      return;
    }
    this.speechTimer = durationSec;
    this.rig.setSpeechBubble(text, '#fbbf24');
  }

  getLocationSummary(): string {
    return "Mayor's Town Hall Plaza";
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

    if (this.talkPulseTimer > 0) {
      this.talkPulseTimer = Math.max(0, this.talkPulseTimer - dt);
    }

    let animState: CharacterAnimState = 'idle';
    let speedNorm = 0;

    // Halt stroll and turn respectfully whenever the World Owner approaches or speaks
    if (this.isTalking || distToPlayer < 6.0) {
      this.rotateToward(Math.atan2(dxP, dzP), dt);
      animState = this.isTalking || this.talkPulseTimer > 0 || distToPlayer < 3.4 ? 'talk' : 'idle';
    } else if (this.dwellTimer > 0) {
      this.dwellTimer -= dt;
      this.rotateToward(MAYOR_HOME_POS.yaw, dt);
      animState = 'idle';
    } else {
      const target = this.strollPoints[this.waypointIdx];
      const tx = target.x - this.root.position.x;
      const tz = target.z - this.root.position.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.22) {
        this.dwellTimer = target.dwell;
        this.waypointIdx = (this.waypointIdx + 1) % this.strollPoints.length;
      } else {
        const moveSpeed = 1.25;
        const step = Math.min(dist, moveSpeed * dt);
        this.root.position.x += (tx / dist) * step;
        this.root.position.z += (tz / dist) * step;
        this.rotateToward(Math.atan2(tx, tz), dt);
        animState = 'walk';
        speedNorm = 0.52;
      }
    }

    // Keep interactable & collider synced with Mayor Aldric's live plaza position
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
    this.currentYaw += delta * Math.min(1, dt * 4.8);
    this.root.rotation.y = this.currentYaw;
  }
}
