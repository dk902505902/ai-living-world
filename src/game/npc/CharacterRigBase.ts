import * as THREE from 'three';
import { getClothBumpTexture, getLeatherBumpTexture } from '../assets/CharacterTextures';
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
  hasMantle?: boolean;
  hasCirclet?: boolean;
  hairStyle?: 'short_noble' | 'braid_commander' | 'cropped' | 'hooded' | 'bun';
  hatType?: 'none' | 'straw' | 'helm' | 'cap';
  heldProp?: 'none' | 'scroll' | 'hammer' | 'spear' | 'sheathed_sword';
  hasGoldChain?: boolean;
  ringColor?: number;
  nameplateTitle?: string;
  nameplateSubtitle?: string;
  nameplateAccent?: string;
}

/**
 * Generates a crisp floating world-space nameplate Sprite using CanvasTexture.
 * Safely returns null in headless Node environments where `document` is unavailable.
 */
function createNameplateSprite(
  title: string,
  subtitle: string | undefined,
  accentHex: string,
  tracker: ResourceTracker
): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle dark translucent plaque with crisp gold/crimson top accent bar
  const padX = 28;
  const padY = 18;
  const boxW = canvas.width - padX * 2;
  const boxH = canvas.height - padY * 2;
  const r = 18;

  ctx.beginPath();
  ctx.moveTo(padX + r, padY);
  ctx.lineTo(padX + boxW - r, padY);
  ctx.quadraticCurveTo(padX + boxW, padY, padX + boxW, padY + r);
  ctx.lineTo(padX + boxW, padY + boxH - r);
  ctx.quadraticCurveTo(padX + boxW, padY + boxH, padX + boxW - r, padY + boxH);
  ctx.lineTo(padX + r, padY + boxH);
  ctx.quadraticCurveTo(padX, padY + boxH, padX, padY + boxH - r);
  ctx.lineTo(padX, padY + r);
  ctx.quadraticCurveTo(padX, padY, padX + r, padY);
  ctx.closePath();

  ctx.fillStyle = 'rgba(11, 15, 28, 0.84)';
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  // Character name
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 42px Cinzel, Georgia, serif';
  ctx.fillStyle = '#fff8e7';
  ctx.fillText(title, canvas.width / 2, subtitle ? 58 : 74);

  // Role/station subtitle
  if (subtitle) {
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillStyle = accentHex;
    ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, 102);
  }

  const texture = tracker.trackTexture(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const material = tracker.trackMaterial(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      fog: false,
    })
  );

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.45, 0.68, 1);
  sprite.frustumCulled = false;
  sprite.renderOrder = 8;
  return sprite;
}

/**
 * Generates a soft grounded contact shadow disc so characters never appear floating.
 */
function createContactShadow(tracker: ResourceTracker, radius = 0.68): THREE.Mesh {
  let shadowTex: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, 'rgba(5, 8, 16, 0.58)');
      grad.addColorStop(0.55, 'rgba(5, 8, 16, 0.28)');
      grad.addColorStop(1, 'rgba(5, 8, 16, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      shadowTex = tracker.trackTexture(new THREE.CanvasTexture(canvas));
      shadowTex.needsUpdate = true;
    }
  }

  const geo = tracker.trackGeometry(new THREE.PlaneGeometry(radius * 2, radius * 2));
  const mat = tracker.trackMaterial(
    new THREE.MeshBasicMaterial({
      color: 0x050810,
      map: shadowTex ?? null,
      transparent: true,
      opacity: shadowTex ? 1.0 : 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.062;
  disc.frustumCulled = false;
  return disc;
}

/**
 * Articulated multi-part 3D humanoid rig built for offline PWA & mobile GPU performance.
 * Features distinct heroic male/female proportions, grounded contact shadows,
 * elevated cobblestone-safe ground rings, optional world-space 3D nameplates,
 * and smooth idle, walk, talk, work, and command animations.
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
  readonly nameplate: THREE.Sprite | null = null;

  private readonly tracker: ResourceTracker;
  private readonly heightScale: number;
  private speechSprite: THREE.Sprite | null = null;
  private speechCanvas: HTMLCanvasElement | null = null;
  private speechTexture: THREE.CanvasTexture | null = null;
  private lastSpeechText: string | null = null;
  private animTime = Math.random() * 10;

  constructor(style: CharacterRigStyle, tracker: ResourceTracker) {
    this.tracker = tracker;
    const isFemale = style.bodyType === 'female';
    const scale = style.heightScale ?? (isFemale ? 0.99 : 1.04);
    this.heightScale = scale;

    const makeMat = (
      color: number,
      roughness = 0.74,
      metalness = 0.06,
      emissive = 0x000000,
      emissiveIntensity = 0
    ) =>
      tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          emissive,
          emissiveIntensity,
        })
      );

    const skinMat = makeMat(style.skinColor, 0.66, 0.02);
    const hairMat = makeMat(style.hairColor, 0.82, 0.04);
    const eyeMat = makeMat(style.eyeColor ?? 0x1b2330, 0.22, 0.1);
    const tunicMat = makeMat(style.tunicColor, 0.7, 0.08);
    const accentMat = makeMat(style.accentColor, 0.36, 0.45, style.accentColor, 0.08);
    const pantsMat = makeMat(style.pantsColor, 0.82, 0.04);
    const bootMat = makeMat(style.bootColor, 0.68, 0.1);
    const metalMat = style.armorMetalColor
      ? makeMat(style.armorMetalColor, 0.26, 0.82, 0x1e293b, 0.08)
      : null;

    this.bodyRoot.scale.setScalar(scale);
    this.root.add(this.bodyRoot);

    // Grounded soft contact shadow above cobblestone level (y = 0.062)
    this.root.add(createContactShadow(tracker, style.ringColor !== undefined ? 0.76 : 0.6));

    // Elevated leadership aura ring (y = 0.078, well above cobblestone roads at y = 0.035..0.05)
    if (style.ringColor !== undefined) {
      const ringGeo = tracker.trackGeometry(new THREE.RingGeometry(0.56, 0.74, 28));
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: style.ringColor,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        })
      );
      this.baseRing = new THREE.Mesh(ringGeo, ringMat);
      this.baseRing.position.y = 0.078;
      this.baseRing.frustumCulled = false;
      this.root.add(this.baseRing);
    }

    // --- Legs & Boots ---
    const hipWidth = isFemale ? 0.14 : 0.155;
    this.leftLegPivot.position.set(-hipWidth, 0.76, 0);
    this.rightLegPivot.position.set(hipWidth, 0.76, 0);

    const thighGeo = tracker.trackGeometry(
      new THREE.LatheGeometry([
        new THREE.Vector2(isFemale ? 0.062 : 0.072, -0.36),
        new THREE.Vector2(isFemale ? 0.078 : 0.092, -0.18),
        new THREE.Vector2(isFemale ? 0.088 : 0.102, 0.0),
      ], 14)
    );
    const calfGeo = tracker.trackGeometry(
      new THREE.LatheGeometry([
        new THREE.Vector2(isFemale ? 0.046 : 0.054, -0.26),
        new THREE.Vector2(isFemale ? 0.066 : 0.078, -0.10),
        new THREE.Vector2(isFemale ? 0.058 : 0.068, 0.0),
      ], 14)
    );
    const kneeGeo = tracker.trackGeometry(new THREE.SphereGeometry(isFemale ? 0.062 : 0.072, 10, 8));
    const bootShaftGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(isFemale ? 0.062 : 0.070, isFemale ? 0.052 : 0.060, 0.24, 12)
    );
    const footGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.115, 0.072, 0.22));
    const toeCapGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.058, 10, 8));

    const actualBootMat = metalMat ? makeMat(style.bootColor, 0.52, 0.35) : bootMat;
    for (const pivot of [this.leftLegPivot, this.rightLegPivot]) {
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.position.set(0, 0, 0);
      thigh.castShadow = true;
      pivot.add(thigh);

      const knee = new THREE.Mesh(kneeGeo, metalMat ?? pantsMat);
      knee.position.set(0, -0.35, 0.025);
      pivot.add(knee);

      const calf = new THREE.Mesh(calfGeo, pantsMat);
      calf.position.set(0, -0.35, 0);
      calf.castShadow = true;
      pivot.add(calf);

      const bootShaft = new THREE.Mesh(bootShaftGeo, actualBootMat);
      bootShaft.position.set(0, -0.58, 0);
      bootShaft.castShadow = true;
      pivot.add(bootShaft);

      const foot = new THREE.Mesh(footGeo, actualBootMat);
      foot.position.set(0, -0.72, 0.045);
      foot.castShadow = true;
      pivot.add(foot);

      const toe = new THREE.Mesh(toeCapGeo, actualBootMat);
      toe.scale.set(0.95, 0.58, 1.1);
      toe.position.set(0, -0.72, 0.135);
      pivot.add(toe);
      this.bodyRoot.add(pivot);
    }

    // --- Pelvis / Tunic Coat Skirt ---
    this.torsoGroup.position.set(0, 0.78, 0);
    this.bodyRoot.add(this.torsoGroup);

    const skirtGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(
        isFemale ? 0.21 : 0.25,
        isFemale ? 0.31 : 0.29,
        0.38,
        12
      )
    );
    const skirt = new THREE.Mesh(skirtGeo, tunicMat);
    skirt.position.set(0, 0.04, 0);
    skirt.castShadow = true;
    this.torsoGroup.add(skirt);

    // Decorative gold/accent hem trim on coat skirt for leaders
    if (style.ringColor !== undefined) {
      const hem = new THREE.Mesh(
        tracker.trackGeometry(
          new THREE.CylinderGeometry(
            isFemale ? 0.305 : 0.285,
            isFemale ? 0.315 : 0.295,
            0.055,
            12
          )
        ),
        accentMat
      );
      hem.position.set(0, -0.13, 0);
      this.torsoGroup.add(hem);
    }

    // Belt + ornate brass buckle
    const belt = new THREE.Mesh(
      tracker.trackGeometry(
        new THREE.CylinderGeometry(
          isFemale ? 0.205 : 0.25,
          isFemale ? 0.215 : 0.255,
          0.095,
          12
        )
      ),
      bootMat
    );
    belt.position.set(0, 0.22, 0);
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(
      tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.088, 0.06)),
      accentMat
    );
    buckle.position.set(0, 0.22, isFemale ? 0.2 : 0.24);
    this.torsoGroup.add(buckle);

    // Athletic V-tapered upper torso / cuirass (Free Fire / GTA silhouette)
    const chestProfile = isFemale
      ? [
          new THREE.Vector2(0.155, 0.0),
          new THREE.Vector2(0.145, 0.12),
          new THREE.Vector2(0.215, 0.32),
          new THREE.Vector2(0.225, 0.44),
          new THREE.Vector2(0.125, 0.50),
        ]
      : [
          new THREE.Vector2(0.195, 0.0),
          new THREE.Vector2(0.185, 0.10),
          new THREE.Vector2(0.265, 0.34),
          new THREE.Vector2(0.275, 0.44),
          new THREE.Vector2(0.145, 0.50),
        ];
    const chest = new THREE.Mesh(
      tracker.trackGeometry(new THREE.LatheGeometry(chestProfile, 16)),
      metalMat ?? tunicMat
    );
    chest.position.set(0, 0.22, 0);
    chest.scale.set(1.04, 1.0, 0.72);
    chest.castShadow = true;
    this.torsoGroup.add(chest);

    // Front vertical sash / coat lapel for crisp silhouette contrast
    if (style.ringColor !== undefined) {
      const tabard = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.16, 0.42, 0.045)),
        metalMat ? makeMat(style.capeColor ?? style.accentColor, 0.65, 0.1) : accentMat
      );
      tabard.position.set(0, 0.43, isFemale ? 0.18 : 0.23);
      this.torsoGroup.add(tabard);
    }

    // Decorative collar / gorget
    const collar = new THREE.Mesh(
      tracker.trackGeometry(new THREE.CylinderGeometry(0.16, 0.21, 0.1, 12)),
      accentMat
    );
    collar.position.set(0, 0.69, 0);
    this.torsoGroup.add(collar);

    // Fur-trimmed noble shoulder mantle for Mayor Aldric
    if (style.hasMantle) {
      const mantleMat = makeMat(0xefe6d4, 0.88, 0.02);
      const mantle = new THREE.Mesh(
        tracker.trackGeometry(new THREE.TorusGeometry(0.24, 0.068, 8, 16)),
        mantleMat
      );
      mantle.rotation.x = Math.PI / 2;
      mantle.scale.set(1.18, 0.92, 1.0);
      mantle.position.set(0, 0.66, 0);
      mantle.castShadow = true;
      this.torsoGroup.add(mantle);
    }

    // Mayor's golden chain of office
    if (style.hasGoldChain) {
      const chainGeo = tracker.trackGeometry(new THREE.TorusGeometry(0.19, 0.026, 6, 16, Math.PI));
      const chain = new THREE.Mesh(chainGeo, accentMat);
      chain.position.set(0, 0.56, 0.18);
      chain.rotation.z = Math.PI;
      chain.rotation.x = 0.25;
      this.torsoGroup.add(chain);

      const medallion = new THREE.Mesh(
        tracker.trackGeometry(new THREE.OctahedronGeometry(0.068, 0)),
        accentMat
      );
      medallion.position.set(0, 0.36, 0.24);
      this.torsoGroup.add(medallion);
    }

    // Sleek contoured shoulder guards (no oversized sphere balls)
    if (metalMat) {
      const pauldronGeo = tracker.trackGeometry(
        new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)
      );
      for (const sx of [-1, 1]) {
        const pauldron = new THREE.Mesh(pauldronGeo, metalMat);
        pauldron.position.set(sx * (isFemale ? 0.22 : 0.275), 0.62, 0);
        pauldron.rotation.z = sx * -0.48;
        pauldron.scale.set(1.05, 0.68, 1.12);
        pauldron.castShadow = true;
        this.torsoGroup.add(pauldron);
      }
    }

    // Flowing two-toned noble/commander cape
    if (style.capeColor !== undefined) {
      const capeGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.40, 0.88, 0.025));
      capeGeo.translate(0, -0.48, 0);
      const capeMat = makeMat(style.capeColor, 0.78, 0.05, style.capeColor, 0.06);
      const cape = new THREE.Mesh(capeGeo, capeMat);
      cape.position.set(0, 0.67, -0.19);
      cape.rotation.x = 0.16;
      cape.castShadow = true;
      this.torsoGroup.add(cape);
      this.capeMesh = cape;
    }

    // Optional sheathed sword at left hip
    if (style.heldProp === 'sheathed_sword') {
      const scabbard = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.062, 0.84, 0.072)),
        bootMat
      );
      scabbard.position.set(-0.25, -0.02, -0.05);
      scabbard.rotation.x = 0.48;
      scabbard.rotation.z = 0.22;
      this.torsoGroup.add(scabbard);

      const hilt = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.22, 0.048, 0.048)),
        accentMat
      );
      hilt.position.set(-0.28, 0.33, 0.12);
      hilt.rotation.x = 0.48;
      this.torsoGroup.add(hilt);

      const pommel = new THREE.Mesh(
        tracker.trackGeometry(new THREE.OctahedronGeometry(0.045, 0)),
        accentMat
      );
      pommel.position.set(-0.29, 0.43, 0.19);
      this.torsoGroup.add(pommel);
    }

    // --- Arms & Hands ---
    const shoulderX = isFemale ? 0.225 : 0.28;
    this.leftArmPivot.position.set(-shoulderX, 0.63, 0);
    this.rightArmPivot.position.set(shoulderX, 0.63, 0);

    const upperArmGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(isFemale ? 0.066 : 0.08, isFemale ? 0.058 : 0.07, 0.25, 10)
    );
    const forearmGeo = tracker.trackGeometry(
      new THREE.CylinderGeometry(isFemale ? 0.056 : 0.068, isFemale ? 0.048 : 0.058, 0.23, 10)
    );
    const elbowGeo = tracker.trackGeometry(new THREE.SphereGeometry(isFemale ? 0.056 : 0.068, 8, 8));
    const handGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.056, 10, 10));
    const thumbGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.024, 6, 6));

    for (const [idx, pivot] of [this.leftArmPivot, this.rightArmPivot].entries()) {
      const upperArm = new THREE.Mesh(upperArmGeo, tunicMat);
      upperArm.position.set(0, -0.125, 0);
      upperArm.castShadow = true;
      pivot.add(upperArm);

      const elbow = new THREE.Mesh(elbowGeo, tunicMat);
      elbow.position.set(0, -0.25, 0);
      pivot.add(elbow);

      const forearm = new THREE.Mesh(forearmGeo, tunicMat);
      forearm.position.set(0, -0.365, 0.015);
      forearm.rotation.x = -0.1;
      forearm.castShadow = true;
      pivot.add(forearm);

      const cuff = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.062, 0.058, 0.08, 10)),
        metalMat ?? accentMat
      );
      cuff.position.set(0, -0.455, 0.024);
      pivot.add(cuff);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.scale.set(0.85, 1.15, 0.72);
      hand.position.set(0, -0.525, 0.032);
      pivot.add(hand);

      const thumb = new THREE.Mesh(thumbGeo, skinMat);
      thumb.position.set(idx === 0 ? 0.04 : -0.04, -0.515, 0.06);
      pivot.add(thumb);

      // Right-hand tools / props
      if (idx === 1) {
        if (style.heldProp === 'scroll') {
          const scroll = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.036, 0.036, 0.32, 8)),
            makeMat(0xf7ebd2, 0.82, 0.0)
          );
          scroll.rotation.x = Math.PI / 2;
          scroll.position.set(0, -0.53, 0.1);
          pivot.add(scroll);
          const seal = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8)),
            makeMat(0xb91c1c, 0.6, 0.1)
          );
          seal.rotation.x = Math.PI / 2;
          seal.position.set(0, -0.53, 0.1);
          pivot.add(seal);
        } else if (style.heldProp === 'hammer') {
          const handle = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 6)),
            bootMat
          );
          handle.position.set(0, -0.52, 0.14);
          handle.rotation.x = Math.PI / 2.2;
          pivot.add(handle);
          const head = new THREE.Mesh(
            tracker.trackGeometry(new THREE.BoxGeometry(0.12, 0.11, 0.19)),
            makeMat(0x525760, 0.4, 0.72)
          );
          head.position.set(0, -0.55, 0.34);
          pivot.add(head);
        } else if (style.heldProp === 'spear') {
          const shaft = new THREE.Mesh(
            tracker.trackGeometry(new THREE.CylinderGeometry(0.024, 0.024, 2.05, 6)),
            bootMat
          );
          shaft.position.set(0, -0.02, 0.09);
          pivot.add(shaft);
          const tip = new THREE.Mesh(
            tracker.trackGeometry(new THREE.ConeGeometry(0.058, 0.26, 6)),
            makeMat(0xcbd5e1, 0.28, 0.84)
          );
          tip.position.set(0, 1.08, 0.09);
          pivot.add(tip);
        }
      }

      this.torsoGroup.add(pivot);
    }

    // --- Head, Face, Hair, Circlet / Hat ---
    this.headGroup.position.set(0, 0.71, 0);
    this.headGroup.scale.setScalar(0.80);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(
      tracker.trackGeometry(new THREE.CylinderGeometry(0.072, 0.08, 0.12, 8)),
      skinMat
    );
    neck.position.set(0, 0.04, 0);
    this.headGroup.add(neck);

    const head = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(0.172, 18, 14)),
      skinMat
    );
    head.position.set(0, 0.2, 0);
    head.scale.set(0.92, 1.07, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Sculpted ears
    const earGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.036, 8, 8));
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.45, 1.05, 0.72);
      ear.position.set(sx * 0.155, 0.195, -0.01);
      this.headGroup.add(ear);
    }

    // Expressive stylized eyes (sclera + iris + pupil + glint)
    const scleraMat = makeMat(0xf8fafc, 0.35, 0.0);
    const pupilMat = makeMat(0x0f172a, 0.2, 0.0);
    const scleraGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.027, 10, 8));
    const irisGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.018, 8, 8));
    const pupilGeo = tracker.trackGeometry(new THREE.SphereGeometry(0.011, 8, 8));
    const browGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.056, 0.015, 0.016));
    for (const sx of [-1, 1]) {
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.05, 0.88, 0.55);
      sclera.position.set(sx * 0.058, 0.215, 0.146);
      this.headGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, eyeMat);
      iris.scale.set(1.0, 1.0, 0.55);
      iris.position.set(sx * 0.058, 0.215, 0.156);
      this.headGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(1.0, 1.0, 0.55);
      pupil.position.set(sx * 0.058, 0.215, 0.161);
      this.headGroup.add(pupil);

      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(sx * 0.058, 0.252, 0.154);
      brow.rotation.z = sx * (isFemale ? 0.1 : -0.06);
      this.headGroup.add(brow);
    }

    const nose = new THREE.Mesh(
      tracker.trackGeometry(new THREE.ConeGeometry(0.02, 0.055, 6)),
      skinMat
    );
    nose.position.set(0, 0.19, 0.168);
    nose.rotation.x = Math.PI * 0.42;
    this.headGroup.add(nose);

    if (!style.hasBeard) {
      const mouthMat = makeMat(0x9e5b52, 0.65, 0.0);
      const mouth = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.048, 0.011, 0.016)),
        mouthMat
      );
      mouth.position.set(0, 0.138, 0.154);
      this.headGroup.add(mouth);
    }

    // Beard for male Mayor / older villagers
    if (style.hasBeard) {
      const beard = new THREE.Mesh(
        tracker.trackGeometry(new THREE.ConeGeometry(0.125, 0.18, 8)),
        hairMat
      );
      beard.position.set(0, 0.095, 0.095);
      beard.rotation.x = Math.PI;
      this.headGroup.add(beard);

      const mustache = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.13, 0.028, 0.038)),
        hairMat
      );
      mustache.position.set(0, 0.155, 0.158);
      this.headGroup.add(mustache);
    }

    // Hair sculpting by style
    const hairCap = new THREE.Mesh(
      tracker.trackGeometry(
        new THREE.SphereGeometry(0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)
      ),
      hairMat
    );
    hairCap.position.set(0, 0.215, -0.01);
    this.headGroup.add(hairCap);

    if (style.hairStyle === 'braid_commander') {
      const backHair = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.065, 0.036, 0.42, 8)),
        hairMat
      );
      backHair.position.set(0, 0.06, -0.165);
      backHair.rotation.x = 0.22;
      this.headGroup.add(backHair);

      const sideBangL = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.048, 0.17, 0.052)),
        hairMat
      );
      sideBangL.position.set(-0.145, 0.18, 0.052);
      this.headGroup.add(sideBangL);

      const sideBangR = sideBangL.clone();
      sideBangR.position.x = 0.145;
      this.headGroup.add(sideBangR);
    } else if (style.hairStyle === 'bun') {
      const bun = new THREE.Mesh(
        tracker.trackGeometry(new THREE.SphereGeometry(0.08, 8, 8)),
        hairMat
      );
      bun.position.set(0, 0.25, -0.18);
      this.headGroup.add(bun);
    } else if (style.hairStyle === 'short_noble') {
      const backTrim = new THREE.Mesh(
        tracker.trackGeometry(new THREE.BoxGeometry(0.255, 0.15, 0.095)),
        hairMat
      );
      backTrim.position.set(0, 0.17, -0.125);
      this.headGroup.add(backTrim);
    }

    // Noble / Commander brow circlet
    if (style.hasCirclet) {
      const circlet = new THREE.Mesh(
        tracker.trackGeometry(new THREE.TorusGeometry(0.182, 0.018, 6, 18)),
        accentMat
      );
      circlet.rotation.x = Math.PI / 2 - 0.1;
      circlet.position.set(0, 0.275, 0);
      this.headGroup.add(circlet);

      const gem = new THREE.Mesh(
        tracker.trackGeometry(new THREE.OctahedronGeometry(0.034, 0)),
        makeMat(style.ringColor ?? 0xfbbf24, 0.2, 0.4, style.ringColor ?? 0xfbbf24, 0.5)
      );
      gem.position.set(0, 0.285, 0.182);
      this.headGroup.add(gem);
    }

    // Hats / Helmets
    if (style.hatType === 'straw') {
      const brim = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.34, 0.36, 0.032, 12)),
        makeMat(0xdcb96b, 0.9, 0.0)
      );
      brim.position.set(0, 0.32, 0);
      this.headGroup.add(brim);
      const crown = new THREE.Mesh(
        tracker.trackGeometry(new THREE.ConeGeometry(0.19, 0.19, 10)),
        makeMat(0xd0ad5e, 0.9, 0.0)
      );
      crown.position.set(0, 0.41, 0);
      this.headGroup.add(crown);
    } else if (style.hatType === 'helm') {
      const helm = new THREE.Mesh(
        tracker.trackGeometry(
          new THREE.SphereGeometry(0.195, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)
        ),
        makeMat(0xa5b0c0, 0.3, 0.78)
      );
      helm.position.set(0, 0.23, 0);
      this.headGroup.add(helm);
    } else if (style.hatType === 'cap') {
      const cap = new THREE.Mesh(
        tracker.trackGeometry(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 10)),
        accentMat
      );
      cap.position.set(0, 0.35, -0.01);
      this.headGroup.add(cap);
    }

    // Optional crisp 3D world-space nameplate above head for key leaders
    if (style.nameplateTitle) {
      const sprite = createNameplateSprite(
        style.nameplateTitle,
        style.nameplateSubtitle,
        style.nameplateAccent ?? '#fbbf24',
        tracker
      );
      if (sprite) {
        sprite.position.set(0, 2.38 * scale, 0);
        this.root.add(sprite);
        this.nameplate = sprite;
      }
    }

    // Prevent false frustum culling when articulated characters patrol or animate near viewport edges
    this.root.traverse((obj) => {
      obj.frustumCulled = false;
    });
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
      this.torsoGroup.position.y = 0.78 + Math.abs(Math.sin(t * freq)) * 0.04;
      this.headGroup.rotation.y = Math.sin(t * 1.4) * 0.06;
      this.headGroup.rotation.x = 0.02;
      if (this.capeMesh) {
        this.capeMesh.rotation.x = 0.28 + Math.sin(t * freq) * 0.09;
      }
      return;
    }

    // Smoothly return legs to neutral stance
    this.leftLegPivot.rotation.x *= 0.85;
    this.rightLegPivot.rotation.x *= 0.85;
    this.torsoGroup.position.y = 0.78 + Math.sin(t * 1.9) * 0.014;

    if (state === 'talk') {
      this.rightArmPivot.rotation.x = -0.58 + Math.sin(t * 4.2) * 0.24;
      this.rightArmPivot.rotation.z = -0.18 + Math.cos(t * 3.1) * 0.08;
      this.leftArmPivot.rotation.x = -0.24 + Math.cos(t * 3.5) * 0.14;
      this.leftArmPivot.rotation.z = 0.1;
      this.headGroup.rotation.y = Math.sin(t * 2.1) * 0.13;
      this.headGroup.rotation.x = Math.sin(t * 3.4) * 0.07;
    } else if (state === 'command') {
      this.rightArmPivot.rotation.x = -0.95 + Math.sin(t * 3.0) * 0.12;
      this.rightArmPivot.rotation.z = -0.24;
      this.leftArmPivot.rotation.x = -0.16;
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
      this.capeMesh.rotation.x = 0.16 + Math.sin(t * 1.8) * 0.04;
    }
  }

  /**
   * Shows or hides a crisp, zero-per-frame-GC 3D floating speech bubble above the character.
   * Lazily creates one reusable CanvasTexture per speaking character; safe in headless Node.
   */
  setSpeechBubble(text: string | null, accentHex = '#fde68a'): void {
    const cleaned = text?.trim() || null;
    if (cleaned === this.lastSpeechText) return;
    this.lastSpeechText = cleaned;

    if (!cleaned) {
      if (this.speechSprite) {
        this.speechSprite.visible = false;
      }
      return;
    }

    if (typeof document === 'undefined') return;

    if (!this.speechCanvas) {
      this.speechCanvas = document.createElement('canvas');
      this.speechCanvas.width = 512;
      this.speechCanvas.height = 148;
      this.speechTexture = this.tracker.trackTexture(
        new THREE.CanvasTexture(this.speechCanvas)
      );
      this.speechTexture.colorSpace = THREE.SRGBColorSpace;
      this.speechTexture.minFilter = THREE.LinearFilter;
      this.speechTexture.magFilter = THREE.LinearFilter;

      const mat = this.tracker.trackMaterial(
        new THREE.SpriteMaterial({
          map: this.speechTexture,
          transparent: true,
          depthTest: true,
          depthWrite: false,
          fog: false,
        })
      );
      this.speechSprite = new THREE.Sprite(mat);
      this.speechSprite.scale.set(2.85, 0.82, 1);
      const baseY = this.nameplate ? 3.06 : 2.48;
      this.speechSprite.position.set(0, baseY * this.heightScale, 0);
      this.speechSprite.frustumCulled = false;
      this.speechSprite.renderOrder = 10;
      this.root.add(this.speechSprite);
    }

    const ctx = this.speechCanvas.getContext('2d');
    if (!ctx || !this.speechTexture || !this.speechSprite) return;

    const w = this.speechCanvas.width;
    const h = this.speechCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Word-wrap into up to 2 crisp lines
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    const maxLineW = w - 64;
    const words = cleaned.split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxLineW) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
        if (lines.length === 1) break;
      }
    }
    if (current && lines.length < 2) {
      lines.push(current);
    }
    if (lines.length === 2 && words.join(' ').length > lines.join(' ').length + 2) {
      lines[1] = `${lines[1].slice(0, Math.max(4, lines[1].length - 1))}…`;
    }

    const boxX = 18;
    const boxY = 14;
    const boxW = w - 36;
    const boxH = h - 36;
    const r = 20;

    ctx.beginPath();
    ctx.moveTo(boxX + r, boxY);
    ctx.lineTo(boxX + boxW - r, boxY);
    ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
    ctx.lineTo(boxX + boxW, boxY + boxH - r);
    ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
    ctx.lineTo(w / 2 + 14, boxY + boxH);
    ctx.lineTo(w / 2, h - 4);
    ctx.lineTo(w / 2 - 14, boxY + boxH);
    ctx.lineTo(boxX + r, boxY + boxH);
    ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
    ctx.lineTo(boxX, boxY + r);
    ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
    ctx.closePath();

    ctx.fillStyle = 'rgba(13, 18, 34, 0.9)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9ed';
    if (lines.length === 1) {
      ctx.fillText(lines[0], w / 2, boxY + boxH / 2);
    } else {
      ctx.fillText(lines[0], w / 2, boxY + boxH * 0.35);
      ctx.fillText(lines[1], w / 2, boxY + boxH * 0.69);
    }

    this.speechTexture.needsUpdate = true;
    this.speechSprite.visible = true;
  }
}
