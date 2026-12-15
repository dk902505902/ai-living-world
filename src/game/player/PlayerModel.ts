import * as THREE from 'three';
import { getClothBumpTexture, getLeatherBumpTexture } from '../assets/CharacterTextures';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { createHumanAvatar, LoadedHumanAvatar } from '../assets/HumanAvatarLoader';
import { attachScultaModel } from '../assets/ScultaModelLoader';
import { ResourceTracker } from '../core/ResourceTracker';

export type PlayerAnimState = 'idle' | 'walk' | 'run' | 'action' | 'interact';

/**
 * Composite procedural 3D fantasy adventurer model with articulated limbs,
 * flowing traveler cloak, runed blade, round buckler, hip lantern, and slash VFX.
 */
export class PlayerModel {
  readonly root = new THREE.Group();

  private bodyRig = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private capePivot = new THREE.Group();
  private slashArcMesh: THREE.Mesh;
  private slashArcMat: THREE.MeshBasicMaterial;
  readonly hipLanternLight: THREE.PointLight;

  private walkPhase = 0;
  private humanAvatar: LoadedHumanAvatar | null = null;

  constructor(materials: MaterialLibrary, tracker: ResourceTracker) {
    this.root.name = 'PlayerAdventurer';
    this.root.add(this.bodyRig);

    // Character PBR materials with varied roughness & metalness
    const tunicMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x2d3561,
        roughness: 0.88,
        metalness: 0.04,
        bumpMap: getClothBumpTexture() ?? undefined,
        bumpScale: 0.012,
      })
    );
    const cloakMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x8f2d28,
        roughness: 0.9,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const leatherMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4b3120,
        roughness: 0.78,
        metalness: 0.08,
        bumpMap: getLeatherBumpTexture() ?? undefined,
        bumpScale: 0.015,
      })
    );
    const steelMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x9aa4bd,
        roughness: 0.28,
        metalness: 0.86,
      })
    );
    const skinMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xdab292,
        roughness: 0.68,
        metalness: 0.02,
      })
    );
    const runeBladeMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.92,
      })
    );

    // Contact shadow disc grounded at y = 0.02
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      materials.contactShadowMaterial
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    this.root.add(contactShadow);

    // --- LEGS (pivoted at hip y = 0.76, athletic Free Fire / GTA proportions) ---
    const thighGeo = tracker.trackGeometry(
      new THREE.LatheGeometry([
        new THREE.Vector2(0.070, -0.36),
        new THREE.Vector2(0.092, -0.18),
        new THREE.Vector2(0.104, 0.0),
      ], 14)
    );
    const calfGeo = tracker.trackGeometry(
      new THREE.LatheGeometry([
        new THREE.Vector2(0.054, -0.26),
        new THREE.Vector2(0.078, -0.10),
        new THREE.Vector2(0.068, 0.0),
      ], 14)
    );
    const buildLeg = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.76, 0);

      const thigh = new THREE.Mesh(thighGeo, tunicMat);
      thigh.castShadow = true;
      pivot.add(thigh);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), steelMat);
      knee.position.set(0, -0.35, 0.02);
      pivot.add(knee);

      const calf = new THREE.Mesh(calfGeo, tunicMat);
      calf.position.y = -0.35;
      calf.castShadow = true;
      pivot.add(calf);

      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.060, 0.24, 12), leatherMat);
      greave.position.y = -0.58;
      greave.castShadow = true;
      pivot.add(greave);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.23), leatherMat);
      boot.position.set(0, -0.71, 0.045);
      boot.castShadow = true;
      pivot.add(boot);

      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), leatherMat);
      toe.scale.set(0.95, 0.58, 1.1);
      toe.position.set(0, -0.71, 0.14);
      pivot.add(toe);

      this.bodyRig.add(pivot);
    };
    buildLeg(this.leftLegPivot, -0.135);
    buildLeg(this.rightLegPivot, 0.135);

    // --- TORSO (pivoted at waist y = 0.78) ---
    this.torsoGroup.position.set(0, 0.78, 0);
    this.bodyRig.add(this.torsoGroup);

    // Athletic V-tapered tactical jacket & cuirass
    const torsoProfile = [
      new THREE.Vector2(0.195, 0.0),
      new THREE.Vector2(0.185, 0.12),
      new THREE.Vector2(0.265, 0.38),
      new THREE.Vector2(0.275, 0.56),
      new THREE.Vector2(0.145, 0.68),
    ];
    const tunic = new THREE.Mesh(
      tracker.trackGeometry(new THREE.LatheGeometry(torsoProfile, 16)),
      tunicMat
    );
    tunic.scale.set(1.04, 1.0, 0.72);
    tunic.castShadow = true;
    this.torsoGroup.add(tunic);

    // Fitted armored chest plate (sleek, contoured, not boxy)
    const cuirass = new THREE.Mesh(
      tracker.trackGeometry(new THREE.LatheGeometry([
        new THREE.Vector2(0.20, 0.0),
        new THREE.Vector2(0.27, 0.22),
        new THREE.Vector2(0.275, 0.34),
        new THREE.Vector2(0.18, 0.42),
      ], 14)),
      steelMat
    );
    cuirass.position.set(0, 0.22, 0.015);
    cuirass.scale.set(1.02, 1.0, 0.72);
    cuirass.castShadow = true;
    this.torsoGroup.add(cuirass);

    // Upright tactical collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.09, 12), leatherMat);
    collar.position.set(0, 0.67, 0);
    this.torsoGroup.add(collar);

    // Leather belt + antique brass buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 10), leatherMat);
    belt.position.y = 0.11;
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), materials.antiqueBrass);
    buckle.position.set(0, 0.11, 0.25);
    this.torsoGroup.add(buckle);

    // Belt hip lantern (subtle warm player-readability glow)
    const lanternHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 0.14, 6),
      materials.antiqueBrass
    );
    lanternHousing.position.set(-0.29, 0.1, 0.06);
    this.torsoGroup.add(lanternHousing);

    const lanternCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 6),
      materials.torchFlameCore
    );
    lanternCore.position.set(-0.29, 0.1, 0.06);
    this.torsoGroup.add(lanternCore);

    this.hipLanternLight = new THREE.PointLight(0xffb454, 4.5, 6.5, 1.8);
    this.hipLanternLight.position.set(-0.25, 1.05, 0.2);
    this.root.add(this.hipLanternLight);

    // --- FLOWING ADVENTURER CAPE ---
    this.capePivot.position.set(0, 0.66, -0.18);
    const capeGeo = new THREE.PlaneGeometry(0.40, 0.86, 2, 4);
    capeGeo.translate(0, -0.47, 0);
    const capeMesh = new THREE.Mesh(capeGeo, cloakMat);
    capeMesh.rotation.x = 0.16;
    capeMesh.castShadow = true;
    this.capePivot.add(capeMesh);

    // Brass cape clasp on chest
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), materials.antiqueBrass);
    clasp.position.set(0, 0.63, 0.22);
    this.torsoGroup.add(clasp);
    this.torsoGroup.add(this.capePivot);

    // --- HEAD, EXPRESSIVE FACE & HOODED HELM ---
    this.headGroup.position.set(0, 0.71, 0);
    this.headGroup.scale.setScalar(0.80);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 10), skinMat);
    neck.position.set(0, 0.04, 0);
    this.headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.188, 18, 14), skinMat);
    head.position.y = 0.2;
    head.scale.set(0.93, 1.07, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Sculpted ears
    const earGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.036, 8, 8));
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.45, 1.05, 0.7);
      ear.position.set(sx * 0.168, 0.195, -0.01);
      this.headGroup.add(ear);
    }

    // Expressive eyes, eyebrows, nose, hair locks
    const hairMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.84, metalness: 0.04 })
    );
    const scleraMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    const irisMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x2b5876, roughness: 0.3 })
    );
    const pupilMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 })
    );
    for (const sx of [-1, 1]) {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), scleraMat);
      sclera.scale.set(1.05, 0.88, 0.55);
      sclera.position.set(sx * 0.062, 0.215, 0.158);
      this.headGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), irisMat);
      iris.scale.set(1.0, 1.0, 0.55);
      iris.position.set(sx * 0.062, 0.215, 0.168);
      this.headGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), pupilMat);
      pupil.scale.set(1.0, 1.0, 0.55);
      pupil.position.set(sx * 0.062, 0.215, 0.173);
      this.headGroup.add(pupil);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.016, 0.016), hairMat);
      brow.position.set(sx * 0.062, 0.255, 0.166);
      brow.rotation.z = sx * -0.07;
      this.headGroup.add(brow);
    }

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.056, 6), skinMat);
    nose.position.set(0, 0.19, 0.182);
    nose.rotation.x = Math.PI * 0.42;
    this.headGroup.add(nose);

    const mouthMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x9b5a52, roughness: 0.65 })
    );
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.011, 0.016), mouthMat);
    mouth.position.set(0, 0.136, 0.166);
    this.headGroup.add(mouth);

    const browHair = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.07), hairMat);
    browHair.position.set(0, 0.29, 0.14);
    this.headGroup.add(browHair);

    // Sculpted Free Fire / GTA-style swept hair (no bulky toy hood)
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.198, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCrown.position.set(0, 0.215, -0.015);
    hairCrown.rotation.x = -0.22;
    hairCrown.castShadow = true;
    this.headGroup.add(hairCrown);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.16, 0.09), hairMat);
    hairBack.position.set(0, 0.16, -0.145);
    this.headGroup.add(hairBack);

    const hairSweep = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.055, 0.11), hairMat);
    hairSweep.position.set(0.02, 0.33, 0.09);
    hairSweep.rotation.z = -0.14;
    this.headGroup.add(hairSweep);

    // --- LEFT ARM + ROUND BUCKLER ---
    this.leftArmPivot.position.set(-0.285, 0.62, 0);
    this.torsoGroup.add(this.leftArmPivot);

    const leftPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), steelMat);
    leftPauldron.rotation.z = 0.48;
    leftPauldron.scale.set(1.05, 0.68, 1.12);
    leftPauldron.castShadow = true;
    this.leftArmPivot.add(leftPauldron);

    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.48, 8), leatherMat);
    leftArm.position.y = -0.26;
    leftArm.castShadow = true;
    this.leftArmPivot.add(leftArm);

    // Round wooden & brass buckler shield
    const shield = new THREE.Group();
    shield.position.set(-0.1, -0.34, 0.12);
    shield.rotation.y = -Math.PI / 3;
    const shieldDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.05, 12),
      materials.woodBarrel
    );
    shieldDisc.rotation.z = Math.PI / 2;
    shieldDisc.castShadow = true;
    shield.add(shieldDisc);

    const shieldRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.028, 6, 16),
      materials.antiqueBrass
    );
    shieldRim.rotation.y = Math.PI / 2;
    shield.add(shieldRim);

    const shieldBoss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), steelMat);
    shieldBoss.position.x = -0.03;
    shield.add(shieldBoss);
    this.leftArmPivot.add(shield);

    // --- RIGHT ARM + RUNED ADVENTURER BLADE ---
    this.rightArmPivot.position.set(0.285, 0.62, 0);
    this.torsoGroup.add(this.rightArmPivot);

    const rightPauldron = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), steelMat);
    rightPauldron.rotation.z = -0.48;
    rightPauldron.scale.set(1.05, 0.68, 1.12);
    rightPauldron.castShadow = true;
    this.rightArmPivot.add(rightPauldron);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.48, 8), leatherMat);
    rightArm.position.y = -0.26;
    rightArm.castShadow = true;
    this.rightArmPivot.add(rightArm);

    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
    rightHand.scale.set(0.85, 1.15, 0.75);
    rightHand.position.set(0, -0.51, 0.02);
    this.rightArmPivot.add(rightHand);

    // Sword assembly held forward (uses Sculta-crafted player_sword.glb when loaded)
    const sword = new THREE.Group();
    sword.position.set(0, -0.49, 0.12);
    sword.rotation.x = Math.PI / 2 - 0.22;
    const proceduralSwordFallback = new THREE.Group();

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 6), leatherMat);
    proceduralSwordFallback.add(grip);

    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), materials.antiqueBrass);
    pommel.position.y = -0.13;
    proceduralSwordFallback.add(pommel);

    const crossguard = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.045, 0.06),
      materials.antiqueBrass
    );
    crossguard.position.y = 0.12;
    sword.add(crossguard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.86, 0.022), runeBladeMat);
    blade.position.y = 0.56;
    blade.castShadow = true;
    proceduralSwordFallback.add(blade);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 4), runeBladeMat);
    tip.position.y = 1.06;
    tip.rotation.y = Math.PI / 4;
    sword.add(tip);

    sword.add(proceduralSwordFallback);
    this.rightArmPivot.add(sword);
    attachScultaModel(sword, '/models/player_sword.glb', {
      position: [0, -0.14, 0],
      scale: 0.96,
      castShadow: true,
      onAttached: () => {
        proceduralSwordFallback.visible = false;
      },
    });

    // --- SWORD SLASH ARC VFX ---
    this.slashArcMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xffb84d,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const arcGeo = new THREE.RingGeometry(0.85, 1.55, 20, 1, -Math.PI * 0.45, Math.PI * 0.9);
    this.slashArcMesh = new THREE.Mesh(arcGeo, this.slashArcMat);
    this.slashArcMesh.rotation.x = -Math.PI / 2;
    this.slashArcMesh.position.set(0, 1.05, 0.25);
    this.slashArcMesh.visible = false;
    this.root.add(this.slashArcMesh);

    void createHumanAvatar({
      url: '/models/readyplayer.me.glb',
      targetHeight: 1.80,
      facingRotationY: 0,
      useSoldierAnimations: true,
      stripMixamoPrefix: true,
    }).then((avatar) => {
      if (!avatar) return;
      this.humanAvatar = avatar;
      this.bodyRig.visible = false;
      this.root.add(avatar.group);
    });

    tracker.trackObject(this.root);
  }

  /**
   * Updates procedural limb kinematics, cape physics, and sword swing VFX.
   */
  updateAnimation(
    dt: number,
    elapsed: number,
    state: PlayerAnimState,
    speedNorm: number,
    actionProgress: number
  ): void {
    if (this.humanAvatar) {
      if (state === 'action') {
        const sweepAngle = THREE.MathUtils.lerp(-1.45, 1.35, Math.min(1, actionProgress * 1.25));
        this.slashArcMesh.visible = true;
        this.slashArcMesh.rotation.z = -sweepAngle * 0.95;
        this.slashArcMat.opacity = Math.sin(actionProgress * Math.PI) * 0.82;
        this.humanAvatar.setAnimState('run');
      } else {
        this.slashArcMesh.visible = false;
        this.slashArcMat.opacity = 0;
        this.humanAvatar.setAnimState(
          state === 'run' ? 'run' : state === 'walk' ? 'walk' : 'idle'
        );
      }
      this.humanAvatar.update(dt);
      return;
    }

    const damp = (curr: number, target: number, lambda: number) =>
      THREE.MathUtils.damp(curr, target, lambda, dt);

    if (state === 'action') {
      // Crisp 160-degree horizontal slash sweep
      const swing = Math.sin(actionProgress * Math.PI);
      const sweepAngle = THREE.MathUtils.lerp(-1.45, 1.35, Math.min(1, actionProgress * 1.25));

      this.torsoGroup.rotation.y = sweepAngle * 0.55;
      this.torsoGroup.rotation.x = 0.22 * swing;
      this.rightArmPivot.rotation.x = -1.25;
      this.rightArmPivot.rotation.z = -0.55 + sweepAngle * 0.85;
      this.leftArmPivot.rotation.x = -0.35;
      this.capePivot.rotation.x = 0.45 + swing * 0.45;

      this.slashArcMesh.visible = true;
      this.slashArcMesh.rotation.z = -sweepAngle * 0.95;
      this.slashArcMat.opacity = Math.sin(actionProgress * Math.PI) * 0.82;
      return;
    }

    this.slashArcMesh.visible = false;
    this.slashArcMat.opacity = 0;

    if (state === 'walk' || state === 'run') {
      const freq = state === 'run' ? 11.5 : 7.5;
      const stride = state === 'run' ? 0.82 : 0.48;
      this.walkPhase += dt * freq;

      const s = Math.sin(this.walkPhase);
      const bob = Math.abs(Math.cos(this.walkPhase)) * (state === 'run' ? 0.085 : 0.045);

      this.bodyRig.position.y = damp(this.bodyRig.position.y, bob, 16);
      this.torsoGroup.rotation.x = damp(this.torsoGroup.rotation.x, state === 'run' ? 0.16 : 0.06, 12);
      this.torsoGroup.rotation.y = damp(this.torsoGroup.rotation.y, -s * 0.14, 14);

      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, s * stride, 18);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, -s * stride, 18);

      this.leftArmPivot.rotation.x = damp(this.leftArmPivot.rotation.x, -s * stride * 0.72 - 0.15, 16);
      this.rightArmPivot.rotation.x = damp(this.rightArmPivot.rotation.x, s * stride * 0.65 - 0.12, 16);
      this.rightArmPivot.rotation.z = damp(this.rightArmPivot.rotation.z, 0.08, 12);

      // Flowing cape flutter proportional to speed
      const capeLift = 0.22 + speedNorm * 0.48 + Math.sin(this.walkPhase * 1.4) * 0.09;
      this.capePivot.rotation.x = damp(this.capePivot.rotation.x, capeLift, 10);
      this.headGroup.rotation.y = damp(this.headGroup.rotation.y, s * 0.06, 10);
    } else if (state === 'interact') {
      this.bodyRig.position.y = damp(this.bodyRig.position.y, 0, 12);
      this.torsoGroup.rotation.x = damp(this.torsoGroup.rotation.x, 0.2, 12);
      this.torsoGroup.rotation.y = damp(this.torsoGroup.rotation.y, 0, 12);
      this.leftArmPivot.rotation.x = damp(this.leftArmPivot.rotation.x, -0.85, 14);
      this.rightArmPivot.rotation.x = damp(this.rightArmPivot.rotation.x, -0.45, 14);
      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, 0, 14);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, 0, 14);
      this.capePivot.rotation.x = damp(this.capePivot.rotation.x, 0.22, 8);
    } else {
      // Idle breathing animation
      const breathe = Math.sin(elapsed * 2.2);
      this.bodyRig.position.y = damp(this.bodyRig.position.y, breathe * 0.022, 8);
      this.torsoGroup.rotation.x = damp(this.torsoGroup.rotation.x, 0.02 + breathe * 0.015, 8);
      this.torsoGroup.rotation.y = damp(this.torsoGroup.rotation.y, Math.sin(elapsed * 1.1) * 0.04, 6);
      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, 0, 12);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, 0, 12);
      this.leftArmPivot.rotation.x = damp(this.leftArmPivot.rotation.x, -0.12 + breathe * 0.04, 8);
      this.rightArmPivot.rotation.x = damp(this.rightArmPivot.rotation.x, -0.18 - breathe * 0.04, 8);
      this.rightArmPivot.rotation.z = damp(this.rightArmPivot.rotation.z, 0.06, 10);
      this.capePivot.rotation.x = damp(this.capePivot.rotation.x, 0.14 + Math.sin(elapsed * 2.6) * 0.04, 8);
      this.headGroup.rotation.y = damp(this.headGroup.rotation.y, Math.sin(elapsed * 0.9) * 0.08, 6);
    }
  }
}
