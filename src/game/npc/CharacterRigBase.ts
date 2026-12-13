import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';

export type CharacterAnimState = 'idle' | 'walk' | 'talk' | 'work' | 'command';

export interface CharacterRigStyle {
  bodyType: 'male' | 'female';
  heightScale?: number;
  skinColor: number;
  hairColor: number;
  eyeColor?: number;
  tunicColor: number;
  accentColor: number;
  pantsColor: number;
  bootColor: number;
  capeColor?: number;
  armorMetalColor?: number;
  hasBeard?: boolean;
  hairStyle?: 'short_noble' | 'braid_commander' | 'cropped' | 'hooded' | 'bun';
  hatType?: 'none' | 'straw' | 'helm' | 'cap';
  heldProp?: 'none' | 'scroll' | 'hammer' | 'spear' | 'sheathed_sword';
  hasGoldChain?: boolean;
  ringColor?: number;
}

/**
 * Articulated multi-part 3D humanoid rig built for offline PWA & mobile GPU performance.
 * Provides distinct male/female proportions, sculpted face/hair/attire, and smooth
 * idle, walk, talk, work, and command animations.
 */
export class CharacterRigBase {
  readonly root = new THREE.Group();
  readonly bodyRoot = new THREE.Group();
  readonly torsoGroup = new THREE.Group();
  readonly headGroup = new THREE.Group();
  readonly leftArmPivot = new THREE.Group();
  readonly rightArmPivot = new THREE.Group();
  readonly leftLegPivot = new THREE.Group();
  readonly rightLegPivot = new THREE.Group();
  readonly capeMesh: THREE.Mesh | null = null;
  readonly baseRing: THREE.Mesh | null = null;

  private animTime = Math.random() * 10;

  constructor(style: CharacterRigStyle, tracker: ResourceTracker) {
    const isFemale = style.bodyType === 'female';
    const scale = style.heightScale ?? (isFemale ? 0.96 : 1.02);

    const makeMat = (color: number, roughness = 0.78, metalness = 0.05) =>
      tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
        })
      );

    const skinMat = makeMat(style.skinColor, 0.72, 0.02);
    const hairMat = makeMat(style.hairColor, 0.85, 0.04);
    const eyeMat = makeMat(style.eyeColor ?? 0x1b2330, 0.25, 0.1);
    const tunicMat = makeMat(style.tunicColor, 0.76, 0.06);
    const accentMat = makeMat(style.accentColor, 0.45, 0.32);
    const pantsMat = makeMat(style.pantsColor, 0.84, 0.03);
    const bootMat = makeMat(style.bootColor, 0.72, 0.08);
    const metalMat = style.armorMetalColor
      ? makeMat(style.armorMetalColor, 0.34, 0.76)
      : null;

    this.bodyRoot.scale.setScalar(scale);
    this.root.add(this.bodyRoot);

    // Optional subtle leadership/NPC ground ring
    if (style.ringColor !== undefined) {
      const ringGeo = tracker.trackGeometry(new THREE.RingGeometry(0.46, 0.56, 20));
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: style.ringColor,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.baseRing = new THREE.Mesh(ringGeo, ringMat);
      this.baseRing.position.y = 0.035;
      this.root.add(this.baseRing);
    }

    // --- Legs & Boots ---
    const hipWidth = isFemale ? 0.135 : 0.145;
    this.leftLegPivot.position.set(-hipWidth, 0.74, 0);
    this.rightLegPivot.position.set(hipWidth, 0.74, 0);

    const legGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(isFemale ? 0.072 : 0.084, isFemale ? 0.06 : 0.07, 0.48, 8)
    );
    const bootGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.15, 0.28, 0.22));

    for (const pivot of [this.leftLegPivot, this.rightLegPivot]) {
      const thigh = new THREE.Mesh(legGeo, pantsMat);
      thigh.position.set(0, -0.24, 0);
      thigh.castShadow = true;
      pivot.add(thigh);

      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(0, -0.6, 0.03);
      boot.castShadow = true;
      pivot.add(boot);
      this.bodyRoot.add(pivot);
    }

    // --- Pelvis / Tunic Skirt ---
    this.torsoGroup.position.set(0, 0.76, 0);
    this.bodyRoot.add(this.torsoGroup);

    const skirtGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(
        isFemale ? 0.2 : 0.23,
        isFemale ? 0.28 : 0.26,
        0.3,
        10
      )
    );
    const skirt = new THREE.Mesh(skirtGeo, tunicMat);
    skirt.position.set(0, 0.06, 0);
    skirt.castShadow = true;
    this.torsoGroup.add(skirt);

    // Belt + brass buckle
    const belt = new THREE.Mesh(
      tracker.trackGeometry(
        new THREE.CylinderGeometry(
          isFemale ? 0.195 : 0.235,
          isFemale ? 0.205 : 0.24,
          0.08,
          10
        )
      ),
      bootMat
    );
    belt.position.set(0, 0.2, 0);
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(
      tracker.trackGeometry(new THREE.BoxGeometry(0.09, 0.075, 0.05)),
      accentMat
    );
    buckle.position.set(0, 0.2, isFemale ? 0.19 : 0.225);
    this.torsoGroup.add(buckle);

    // Upper chest / cuirass
    const chestTopW = isFemale ? 0.22 : 0.28;
    const chestBotW = isFemale ? 0.175 : 0.225;
    const chest = new THREE.Mesh(
      tracker.trackGeometry(new THREE.CylinderGeometry(chestTopW, chestBotW, 0.46, 10)),
      metalMat ?? tunicMat
    );
    chest.position.set(0, 0.45, 0);
    chest.scale.set(1.0, 1.0, 0.78);
    chest.castShadow = true;
    this.torsoGroup.add(chest);

    // Decorative collar / lapel / gorget
    const collar = new THREE.Mesh(
      tracker.trackGeometry(new THREE.CylinderGeometry(0.15, 0.19, 0.09, 10)),
      accentMat
    );
    collar.position.set(0, 0.67, 0);
    this.torsoGroup.add(collar);

    // Mayor's golden chain of office
    if (style.hasGoldChain) {
      const chainGeo = tracker.trackGeometry(new THREE.TorusGeometry(0.18, 0.022, 6, 16, Math.PI));
      const chain = new THREE.Mesh(chainGeo, accentMat);
      chain.position.set(0, 0.56, 0.16);
      chain.rotation.z = Math.PI;
      chain.rotation.x = 0.25;
      this.torsoGroup.add(chain);

      const medallion = new THREE.Mesh(
        tracker.trackGeometry(new THREE.OctahedronGeometry(0.055, 0)),
        accentMat
      );
      medallion.position.set(0, 0.37, 0.2);
      this.torsoGroup.add(medallion);
    }

    // Armored shoulder pauldrons if metal armor is present
    if (metalMat) {
      const pauldronGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.125, 10, 8));
      for (const sx of [-1, 1]) {
        const pauldron = new THREE.Mesh(pauldronGeo, metalMat);
        pauldron.position.set(sx * (isFemale ? 0.25 : 0.31), 0.62, 0);
        pauldron.scale.set(1.15, 0.78, 1.0);
        pauldron.castShadow = true;
        this.torsoGroup.add(pauldron);
      }
    }

    // Optional flowing cape / cloak
    if (style.capeColor !== undefined) {
      const capeGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.46, 0.88, 0.045));
      capeGeo.translate(0, -0.44, 0);
      const capeMat = makeMat(style.capeColor, 0.82, 0.04);
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, 0.65, -0.18);
      cape.rotation.x = 0.14;
      cape.castShadow = true;
      this.torsoGroup.add(cape);
      this.capeMesh = cape;
    }

    // Optional sheathed sword at left hip
    if (style.heldProp === 'sheathed_sword') {
      const scabbard = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.055, 0.76, 0.065)),
        bootMat
      );
      scabbard.position.set(-0.23, -0.02, -0.06);
      scabbard.rotation.x = 0.45;
      scabbard.rotation.z = 0.2;
      this.torsoGroup.add(scabbard);

      const hilt = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.18, 0.04, 0.04)),
        accentMat
      );
      hilt.position.set(-0.26, 0.3, 0.1);
      hilt.rotation.x = 0.45;
      this.torsoGroup.add(hilt);
    }

    // --- Arms & Hands ---
    const shoulderX = isFemale ? 0.255 : 0.315;
    this.leftArmPivot.position.set(-shoulderX, 0.62, 0);
    this.rightArmPivot.position.set(shoulderX, 0.62, 0);

    const sleeveGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(isFemale ? 0.058 : 0.072, isFemale ? 0.05 : 0.06, 0.46, 8)
    );
    const handGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.055, 8, 8));

    for (const [idx, pivot] of [this.leftArmPivot, this.rightArmPivot].entries()) {
      const arm = new THREE.Mesh(sleeveGeo, tunicMat);
      arm.position.set(0, -0.23, 0);
      arm.castShadow = true;
      pivot.add(arm);

      const cuff = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 8)),
        metalMat ?? accentMat
      );
      cuff.position.set(0, -0.44, 0);
      pivot.add(cuff);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.5, 0);
      pivot.add(hand);

      // Right-hand tools / props
      if (idx === 1) {
        if (style.heldProp === 'scroll') {
          const scroll = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 8)),
            makeMat(0xf1e5c8, 0.85, 0.0)
          );
          scroll.rotation.x = Math.PI / 2;
          scroll.position.set(0, -0.52, 0.08);
          pivot.add(scroll);
        } else if (style.heldProp === 'hammer') {
          const handle = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6)),
            bootMat
          );
          handle.position.set(0, -0.52, 0.14);
          handle.rotation.x = Math.PI / 2.2;
          pivot.add(handle);
          const head = new THREE.Mesh(
            tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.1, 0.18)),
            makeMat(0x525760, 0.4, 0.7)
          );
          head.position.set(0, -0.55, 0.34);
          pivot.add(head);
        } else if (style.heldProp === 'spear') {
          const shaft = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.022, 0.022, 1.95, 6)),
            bootMat
          );
          shaft.position.set(0, -0.05, 0.08);
          pivot.add(shaft);
          const tip = new THREE.Mesh(
            tracker.trackGeometry(new THREE.ConeGeometry(0.052, 0.24, 6)),
            makeMat(0xbcc6d4, 0.3, 0.8)
          );
          tip.position.set(0, 1.0, 0.08);
          pivot.add(tip);
        }
      }

      this.torsoGroup.add(pivot);
    }

    // --- Head, Face, Hair, Hat ---
    this.headGroup.position.set(0, 0.72, 0);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(
      tracker.trackGeometry(new THREE.CylinderGeometry(0.068, 0.075, 0.11, 8)),
      skinMat
    );
    neck.position.set(0, 0.03, 0);
    this.headGroup.add(neck);

    const head = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(0.165, 12, 10)),
      skinMat
    );
    head.position.set(0, 0.19, 0);
    head.scale.set(0.95, 1.06, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Facial features (eyes, eyebrows, nose)
    const eyeGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.019, 6, 6));
    const browGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.048, 0.014, 0.014));
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * 0.056, 0.205, 0.142);
      this.headGroup.add(eye);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(sx * 0.056, 0.242, 0.145);
      brow.rotation.z = sx * (isFemale ? 0.08 : -0.06);
      this.headGroup.add(brow);
    }

    const nose = new THREE.Mesh(
      tracker.trackGeometry(new THREE.ConeGeometry(0.02, 0.055, 5)),
      skinMat
    );
    nose.position.set(0, 0.18, 0.162);
    nose.rotation.x = Math.PI * 0.42;
    this.headGroup.add(nose);

    // Beard for male Mayor / older villagers
    if (style.hasBeard) {
      const beard = new THREE.Mesh(
        tracker.trackGeometry(new THREE.ConeGeometry(0.115, 0.16, 8)),
        hairMat
      );
      beard.position.set(0, 0.09, 0.09);
      beard.rotation.x = Math.PI;
      this.headGroup.add(beard);

      const mustache = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.12, 0.026, 0.035)),
        hairMat
      );
      mustache.position.set(0, 0.145, 0.148);
      this.headGroup.add(mustache);
    }

    // Hair sculpting by style
    const hairCap = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(0.172, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairMat
    );
    hairCap.position.set(0, 0.205, -0.01);
    this.headGroup.add(hairCap);

    if (style.hairStyle === 'braid_commander') {
      const backHair = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.06, 0.032, 0.36, 8)),
        hairMat
      );
      backHair.position.set(0, 0.07, -0.155);
      backHair.rotation.x = 0.2;
      this.headGroup.add(backHair);

      const sideBangL = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.045, 0.16, 0.05)),
        hairMat
      );
      sideBangL.position.set(-0.135, 0.17, 0.05);
      this.headGroup.add(sideBangL);

      const sideBangR = sideBangL.clone();
      sideBangR.position.x = 0.135;
      this.headGroup.add(sideBangR);
    } else if (style.hairStyle === 'bun') {
      const bun = new THREE.Mesh(
        tracker.trackGeometry(new THREE.SphereGeometry(0.075, 8, 8)),
        hairMat
      );
      bun.position.set(0, 0.24, -0.17);
      this.headGroup.add(bun);
    } else if (style.hairStyle === 'short_noble') {
      const backTrim = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.24, 0.14, 0.09)),
        hairMat
      );
      backTrim.position.set(0, 0.16, -0.12);
      this.headGroup.add(backTrim);
    }

    // Hats / Helmets
    if (style.hatType === 'straw') {
      const brim = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.32, 0.34, 0.03, 12)),
        makeMat(0xd4b66a, 0.9, 0.0)
      );
      brim.position.set(0, 0.31, 0);
      this.headGroup.add(brim);
      const crown = new THREE.Mesh(
        tracker.trackGeometry(new THREE.ConeGeometry(0.18, 0.18, 10)),
        makeMat(0xc9a85c, 0.9, 0.0)
      );
      crown.position.set(0, 0.4, 0);
      this.headGroup.add(crown);
    } else if (style.hatType === 'helm') {
      const helm = new THREE.Mesh(
        tracker.trackGeometry(new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        makeMat(0x98a2b2, 0.35, 0.72)
      );
      helm.position.set(0, 0.22, 0);
      this.headGroup.add(helm);
    } else if (style.hatType === 'cap') {
      const cap = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.16, 0.18, 0.11, 10)),
        accentMat
      );
      cap.position.set(0, 0.34, -0.01);
      this.headGroup.add(cap);
    }
  }

  updateAnimation(dt: number, state: CharacterAnimState, speedNorm = 0): void {
    this.animTime += dt;
    const t = this.animTime;

    if (state === 'walk') {
      const freq = 6.2 + speedNorm * 2.4;
      const swing = Math.sin(t * freq) * 0.52 * Math.max(0.45, speedNorm);
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.75;
      this.rightArmPivot.rotation.x = swing * 0.75;
      this.leftArmPivot.rotation.z = 0.06;
      this.rightArmPivot.rotation.z = -0.06;
      this.torsoGroup.position.y = 0.76 + Math.abs(Math.sin(t * freq)) * 0.04;
      this.headGroup.rotation.y = Math.sin(t * 1.4) * 0.06;
      this.headGroup.rotation.x = 0.02;
      if (this.capeMesh) {
        this.capeMesh.rotation.x = 0.26 + Math.sin(t * freq) * 0.09;
      }
      return;
    }

    // Smoothly return legs to neutral stance
    this.leftLegPivot.rotation.x *= 0.85;
    this.rightLegPivot.rotation.x *= 0.85;
    this.torsoGroup.position.y = 0.76 + Math.sin(t * 1.9) * 0.012;

    if (state === 'talk') {
      this.rightArmPivot.rotation.x = -0.55 + Math.sin(t * 4.2) * 0.22;
      this.rightArmPivot.rotation.z = -0.18 + Math.cos(t * 3.1) * 0.08;
      this.leftArmPivot.rotation.x = -0.22 + Math.cos(t * 3.5) * 0.12;
      this.leftArmPivot.rotation.z = 0.1;
      this.headGroup.rotation.y = Math.sin(t * 2.1) * 0.12;
      this.headGroup.rotation.x = Math.sin(t * 3.4) * 0.07;
    } else if (state === 'command') {
      this.rightArmPivot.rotation.x = -0.95 + Math.sin(t * 3.0) * 0.12;
      this.rightArmPivot.rotation.z = -0.24;
      this.leftArmPivot.rotation.x = -0.15;
      this.leftArmPivot.rotation.z = 0.12;
      this.headGroup.rotation.y = Math.sin(t * 1.6) * 0.08;
      this.headGroup.rotation.x = -0.04;
    } else if (state === 'work') {
      this.rightArmPivot.rotation.x = -0.7 + Math.sin(t * 5.2) * 0.42;
      this.leftArmPivot.rotation.x = -0.45 + Math.cos(t * 5.2) * 0.16;
      this.rightArmPivot.rotation.z = -0.1;
      this.leftArmPivot.rotation.z = 0.1;
      this.headGroup.rotation.x = 0.14;
      this.headGroup.rotation.y = Math.sin(t * 1.8) * 0.08;
    } else {
      // Calm breathing idle with gentle ambient head look
      this.leftArmPivot.rotation.x = Math.sin(t * 1.5) * 0.04;
      this.rightArmPivot.rotation.x = -Math.sin(t * 1.5) * 0.04;
      this.leftArmPivot.rotation.z = 0.06;
      this.rightArmPivot.rotation.z = -0.06;
      this.headGroup.rotation.y = Math.sin(t * 0.8) * 0.16;
      this.headGroup.rotation.x = Math.sin(t * 1.1) * 0.03;
    }

    if (this.capeMesh) {
      this.capeMesh.rotation.x = 0.14 + Math.sin(t * 1.8) * 0.04;
    }
  }
}
