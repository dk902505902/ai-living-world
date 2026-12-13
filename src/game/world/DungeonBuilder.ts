import * as THREE from 'three';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { ResourceTracker } from '../core/ResourceTracker';
import {
  DUNGEON_ARCHES,
  DUNGEON_INTERACTABLES,
  DUNGEON_PILLARS,
  DUNGEON_PROPS,
  DUNGEON_ROOMS,
  DUNGEON_WALLS,
  InteractableDef,
} from './DungeonMapData';

export interface AnimatedPropRef {
  id: string;
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  shakeTimer: number;
}

export interface InteractableSceneObject {
  def: InteractableDef;
  group: THREE.Group;
  activated: boolean;
  /** Optional animated sub-parts (chest lid, crystal, flame, rune ring) */
  lidPivot?: THREE.Object3D;
  crystalMesh?: THREE.Object3D;
  flameGroup?: THREE.Object3D;
  ringMesh?: THREE.Object3D;
  accentLight?: THREE.PointLight;
  highlightRing?: THREE.Mesh;
}

export interface BuiltDungeonResult {
  root: THREE.Group;
  props: AnimatedPropRef[];
  interactables: InteractableSceneObject[];
  runeCircles: THREE.Mesh[];
}

/**
 * Builds the real-time 3D medieval fantasy dungeon environment using optimized procedural
 * geometry, composite multi-part props, beveled stone arches, and grounded contact shadows.
 */
export class DungeonBuilder {
  constructor(
    private materials: MaterialLibrary,
    private tracker: ResourceTracker
  ) {}

  build(): BuiltDungeonResult {
    const root = new THREE.Group();
    root.name = 'DungeonWorld';

    const props: AnimatedPropRef[] = [];
    const interactables: InteractableSceneObject[] = [];
    const runeCircles: THREE.Mesh[] = [];

    this.buildFloors(root);
    this.buildWalls(root);
    this.buildPillars(root);
    this.buildArches(root);
    this.buildSanctumDaisAndRunes(root, runeCircles);
    this.buildWallBanners(root);
    this.buildProps(root, props);
    this.buildInteractables(root, interactables);

    this.tracker.trackObject(root);
    return { root, props, interactables, runeCircles };
  }

  private buildFloors(root: THREE.Group): void {
    const floorGroup = new THREE.Group();
    floorGroup.name = 'Floors';

    for (const room of DUNGEON_ROOMS) {
      const w = room.maxX - room.minX + 1.0;
      const d = room.maxZ - room.minZ + 1.0;
      const cx = (room.minX + room.maxX) * 0.5;
      const cz = (room.minZ + room.maxZ) * 0.5;

      const geo = new THREE.PlaneGeometry(w, d);
      // Scale UVs proportionally to world meters so stone tiles stay consistent across rooms
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (w / 3.2), uv.getY(i) * (d / 3.2));
      }

      const mesh = new THREE.Mesh(geo, this.materials.floorStone);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, 0, cz);
      mesh.receiveShadow = true;
      floorGroup.add(mesh);
    }

    // Subtle decorative stone runner carpet border down the main corridor
    const runnerGeo = new THREE.PlaneGeometry(3.2, 27.5);
    const runnerMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x262140,
        roughness: 0.9,
        metalness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const runner = new THREE.Mesh(runnerGeo, runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.015, 2.5);
    runner.receiveShadow = true;
    floorGroup.add(runner);

    // Gold woven border trim strips along corridor runner
    const trimMat = this.materials.antiqueBrass;
    const trimGeo = new THREE.PlaneGeometry(0.12, 27.5);
    for (const side of [-1.52, 1.52]) {
      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.rotation.x = -Math.PI / 2;
      trim.position.set(side, 0.022, 2.5);
      floorGroup.add(trim);
    }

    root.add(floorGroup);
  }

  private buildWalls(root: THREE.Group): void {
    const wallGroup = new THREE.Group();
    wallGroup.name = 'Walls';

    for (const seg of DUNGEON_WALLS) {
      const geo = new THREE.BoxGeometry(seg.w, seg.h, seg.d);
      // Adjust UVs based on physical wall dimensions for crisp non-stretched masonry bricks
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        if (ny > 0.5) {
          uv.setXY(i, pos.getX(i) / 3.0, pos.getZ(i) / 3.0);
        } else if (nx > 0.5) {
          uv.setXY(i, pos.getZ(i) / 3.0, pos.getY(i) / 3.0);
        } else {
          uv.setXY(i, pos.getX(i) / 3.0, pos.getY(i) / 3.0);
        }
      }

      // Multi-material: dark cutaway cap on top (+Y index = 2), stone masonry on sides
      const mats = [
        this.materials.wallStone,
        this.materials.wallStone,
        this.materials.wallCap,
        this.materials.wallCap,
        this.materials.wallStone,
        this.materials.wallStone,
      ];

      const wallMesh = new THREE.Mesh(geo, mats);
      wallMesh.position.set(seg.x, seg.h * 0.5, seg.z);
      wallMesh.castShadow = seg.h > 3.0;
      wallMesh.receiveShadow = true;
      wallGroup.add(wallMesh);

      // Stone baseboard trim along bottom of taller walls for architectural weight
      if (seg.h > 3.0) {
        const baseGeo = new THREE.BoxGeometry(seg.w + 0.16, 0.42, seg.d + 0.16);
        const baseMesh = new THREE.Mesh(baseGeo, this.materials.pillarStone);
        baseMesh.position.set(seg.x, 0.21, seg.z);
        baseMesh.receiveShadow = true;
        wallGroup.add(baseMesh);
      }
    }

    root.add(wallGroup);
  }

  private buildPillars(root: THREE.Group): void {
    const pillarGroup = new THREE.Group();
    pillarGroup.name = 'Pillars';

    const ringGeo = new THREE.TorusGeometry(0.16, 0.032, 8, 16);

    for (const p of DUNGEON_PILLARS) {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);

      // Stepped square plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(p.radius * 2.25, 0.45, p.radius * 2.25),
        this.materials.pillarStone
      );
      plinth.position.y = 0.225;
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      g.add(plinth);

      // Chamfered sub-base
      const subBase = new THREE.Mesh(
        new THREE.CylinderGeometry(p.radius * 0.96, p.radius * 1.12, 0.35, 8),
        this.materials.pillarStone
      );
      subBase.position.y = 0.62;
      g.add(subBase);

      // Massive octagonal fluted stone shaft
      const shaftH = p.height - 1.35;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(p.radius * 0.86, p.radius * 0.94, shaftH, 8),
        this.materials.pillarStone
      );
      shaft.position.y = 0.8 + shaftH * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      g.add(shaft);

      // Mid forged iron band collar
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(p.radius * 0.96, p.radius * 0.96, 0.16, 8),
        this.materials.forgedIron
      );
      collar.position.y = 2.15;
      g.add(collar);

      // Decorative iron chain ring facing inward
      const ring = new THREE.Mesh(ringGeo, this.materials.forgedIron);
      ring.position.set(p.x < 0 ? p.radius * 0.92 : -p.radius * 0.92, 1.9, 0);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);

      // Sculpted capital
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(p.radius * 2.2, 0.55, p.radius * 2.2),
        this.materials.archStone
      );
      cap.position.y = p.height - 0.275;
      cap.castShadow = true;
      g.add(cap);

      pillarGroup.add(g);
    }

    root.add(pillarGroup);
  }

  private buildArches(root: THREE.Group): void {
    const archGroup = new THREE.Group();
    archGroup.name = 'StoneArches';

    for (const a of DUNGEON_ARCHES) {
      const halfSpan = a.span * 0.5;
      const archRise = Math.min(2.3, halfSpan * 0.62);
      const thickness = 0.68;

      const shape = new THREE.Shape();
      // Outer arch profile
      shape.absarc(0, 0, halfSpan + thickness * 0.5, 0, Math.PI, false);
      // Inner arch cutout (clockwise)
      shape.absarc(0, 0, Math.max(0.5, halfSpan - thickness * 0.5), Math.PI, 0, true);

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.72,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
        curveSegments: 16,
      });
      extrudeGeo.center();

      const g = new THREE.Group();
      g.position.set(a.x, a.height + archRise * 0.32, a.z);
      g.rotation.y = a.rotationY;

      const archMesh = new THREE.Mesh(extrudeGeo, this.materials.archStone);
      archMesh.scale.y = archRise / (halfSpan + thickness * 0.5);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      g.add(archMesh);

      // Protruding carved keystone at the crown
      const keystone = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.88, 0.92),
        this.materials.pillarStone
      );
      keystone.position.set(0, archRise * 0.44, 0);
      g.add(keystone);

      // Brass crest inlay on keystone
      const crest = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        this.materials.antiqueBrass
      );
      crest.position.set(0, archRise * 0.44, 0.48);
      g.add(crest);

      archGroup.add(g);
    }

    root.add(archGroup);
  }

  private buildSanctumDaisAndRunes(root: THREE.Group, runeCircles: THREE.Mesh[]): void {
    // Raised octagonal stone dais in North Sanctum
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.65, 0.24, 8),
      this.materials.pillarStone
    );
    dais.position.set(0, 0.12, -16.0);
    dais.receiveShadow = true;
    root.add(dais);

    // Glowing arcane floor rune circles
    const sanctumRune = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      this.materials.runeCircleMaterial
    );
    sanctumRune.rotation.x = -Math.PI / 2;
    sanctumRune.position.set(0, 0.26, -16.0);
    root.add(sanctumRune);
    runeCircles.push(sanctumRune);

    const reliquaryRune = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 3.6),
      this.materials.runeCircleMaterial
    );
    reliquaryRune.rotation.x = -Math.PI / 2;
    reliquaryRune.position.set(11.5, 0.03, 1.0);
    root.add(reliquaryRune);
    runeCircles.push(reliquaryRune);
  }

  private buildWallBanners(root: THREE.Group): void {
    const positions = [
      { x: -4.42, z: 2.8, rotY: Math.PI / 2 },
      { x: 4.42, z: 2.8, rotY: -Math.PI / 2 },
      { x: -4.42, z: -1.4, rotY: Math.PI / 2 },
      { x: 4.42, z: -1.4, rotY: -Math.PI / 2 },
      { x: -3.2, z: -20.92, rotY: 0 },
      { x: 3.2, z: -20.92, rotY: 0 },
    ];

    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.35, 8);
    const clothGeo = new THREE.PlaneGeometry(1.05, 2.25);

    for (const bp of positions) {
      const g = new THREE.Group();
      g.position.set(bp.x, 3.35, bp.z);
      g.rotation.y = bp.rotY;

      const pole = new THREE.Mesh(poleGeo, this.materials.antiqueBrass);
      pole.rotation.z = Math.PI / 2;
      pole.position.y = 1.12;
      g.add(pole);

      const cloth = new THREE.Mesh(clothGeo, this.materials.clothBanner);
      g.add(cloth);

      // Gold heraldic diamond emblem
      const emblem = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.32),
        this.materials.antiqueBrass
      );
      emblem.rotation.z = Math.PI / 4;
      emblem.position.set(0, 0.15, 0.02);
      g.add(emblem);

      root.add(g);
    }
  }

  private createBarrelMesh(scale = 1): THREE.Group {
    const g = new THREE.Group();

    // Curved oak stave profile using LatheGeometry
    const points = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.34, 0.0),
      new THREE.Vector2(0.43, 0.28),
      new THREE.Vector2(0.45, 0.52),
      new THREE.Vector2(0.42, 0.78),
      new THREE.Vector2(0.35, 0.98),
      new THREE.Vector2(0.31, 0.98),
      new THREE.Vector2(0.31, 0.92),
      new THREE.Vector2(0.0, 0.92),
    ];
    const bodyGeo = new THREE.LatheGeometry(points, 14);
    const body = new THREE.Mesh(bodyGeo, this.materials.woodBarrel);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Forged iron barrel hoops
    for (const hy of [0.22, 0.76]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.435, 0.024, 6, 16),
        this.materials.forgedIron
      );
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      g.add(hoop);
    }

    // Contact shadow disc
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      this.materials.contactShadowMaterial
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    g.add(shadow);

    g.scale.setScalar(scale);
    return g;
  }

  private createCrateMesh(): THREE.Group {
    const g = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.92, 0.92),
      this.materials.woodCrate
    );
    core.position.y = 0.46;
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    // Raised frame trims
    const railH = new THREE.BoxGeometry(0.98, 0.1, 0.98);
    for (const ry of [0.08, 0.84]) {
      const rail = new THREE.Mesh(railH, this.materials.forgedIron);
      rail.position.y = ry;
      g.add(rail);
    }

    // Diagonal brace on front/back
    const brace = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.12, 0.98),
      this.materials.woodBarrel
    );
    brace.position.y = 0.46;
    brace.rotation.z = Math.PI / 4;
    g.add(brace);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      this.materials.contactShadowMaterial
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    g.add(shadow);

    return g;
  }

  private createAlchemyTable(): THREE.Group {
    const g = new THREE.Group();

    const top = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.12, 1.0),
      this.materials.woodBarrel
    );
    top.position.y = 0.92;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const legGeo = new THREE.BoxGeometry(0.14, 0.9, 0.14);
    for (const lx of [-0.88, 0.88]) {
      for (const lz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(legGeo, this.materials.woodCrate);
        leg.position.set(lx, 0.45, lz);
        g.add(leg);
      }
    }

    // Glowing potion flasks & alembic vials on top
    const flaskColors = [0x6366f1, 0xf59e0b, 0x38bdf8];
    const flaskX = [-0.55, 0.05, 0.58];
    for (let i = 0; i < 3; i++) {
      const mat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: flaskColors[i],
          emissive: flaskColors[i],
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.1,
        })
      );
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), mat);
      bulb.position.set(flaskX[i], 1.11, (i % 2 === 0 ? -0.1 : 0.14));
      g.add(bulb);

      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8),
        this.materials.antiqueBrass
      );
      neck.position.set(flaskX[i], 1.24, bulb.position.z);
      g.add(neck);
    }

    return g;
  }

  private createBookshelf(): THREE.Group {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.75, 0.62),
      this.materials.woodCrate
    );
    frame.position.y = 1.375;
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);

    // Books in 3 rows with warm leather tones
    const bookColors = [0x6b2737, 0x2c3e66, 0x3f5e4d, 0x7c4d2b];
    for (let row = 0; row < 3; row++) {
      const y = 0.62 + row * 0.72;
      for (let b = 0; b < 6; b++) {
        const mat = this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: bookColors[(row * 3 + b) % bookColors.length],
            roughness: 0.78,
          })
        );
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.42 + (b % 2) * 0.06, 0.36),
          mat
        );
        book.position.set(-0.72 + b * 0.28, y, 0.18);
        g.add(book);
      }
    }
    return g;
  }

  private buildProps(root: THREE.Group, props: AnimatedPropRef[]): void {
    const propGroup = new THREE.Group();
    propGroup.name = 'Props';

    for (const p of DUNGEON_PROPS) {
      let mesh: THREE.Group;
      if (p.type === 'barrel') {
        mesh = this.createBarrelMesh(p.scale ?? 1);
      } else if (p.type === 'crate') {
        mesh = this.createCrateMesh();
      } else if (p.type === 'alchemy_table') {
        mesh = this.createAlchemyTable();
      } else {
        mesh = this.createBookshelf();
      }

      mesh.position.set(p.x, 0, p.z);
      if (p.rotationY) mesh.rotation.y = p.rotationY;
      propGroup.add(mesh);

      if (p.type === 'barrel' || p.type === 'crate') {
        props.push({
          id: p.id,
          mesh,
          baseX: p.x,
          baseZ: p.z,
          shakeTimer: 0,
        });
      }
    }

    root.add(propGroup);
  }

  private buildInteractables(root: THREE.Group, out: InteractableSceneObject[]): void {
    const group = new THREE.Group();
    group.name = 'Interactables';

    for (const def of DUNGEON_INTERACTABLES) {
      const objGroup = new THREE.Group();
      objGroup.position.set(def.x, 0, def.z);
      if (def.rotationY) objGroup.rotation.y = def.rotationY;

      let lidPivot: THREE.Object3D | undefined;
      let crystalMesh: THREE.Object3D | undefined;
      let flameGroup: THREE.Object3D | undefined;
      let ringMesh: THREE.Object3D | undefined;
      let accentLight: THREE.PointLight | undefined;

      if (def.type === 'chest') {
        // Composite medieval treasure chest
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(1.12, 0.56, 0.72),
          this.materials.woodBarrel
        );
        base.position.y = 0.28;
        base.castShadow = true;
        base.receiveShadow = true;
        objGroup.add(base);

        // Brass bands & lock plate
        for (const bx of [-0.42, 0.42]) {
          const band = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.58, 0.76),
            this.materials.antiqueBrass
          );
          band.position.set(bx, 0.29, 0);
          objGroup.add(band);
        }
        const lock = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.22, 0.08),
          this.materials.antiqueBrass
        );
        lock.position.set(0, 0.45, 0.37);
        objGroup.add(lock);

        // Hinged arched lid
        lidPivot = new THREE.Group();
        lidPivot.position.set(0, 0.56, -0.35);
        const lid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.36, 1.14, 10, 1, false, 0, Math.PI),
          this.materials.woodBarrel
        );
        lid.rotation.z = Math.PI / 2;
        lid.position.set(0, 0, 0.35);
        lid.castShadow = true;
        lidPivot.add(lid);
        objGroup.add(lidPivot);
      } else if (def.type === 'brazier') {
        // Iron tripod standing brazier
        const basePedestal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.36, 0.48, 0.32, 8),
          this.materials.pillarStone
        );
        basePedestal.position.y = 0.16;
        objGroup.add(basePedestal);

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.18, 0.72, 8),
          this.materials.forgedIron
        );
        stem.position.y = 0.62;
        objGroup.add(stem);

        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.28, 0.32, 10),
          this.materials.forgedIron
        );
        bowl.position.y = 1.06;
        bowl.castShadow = true;
        objGroup.add(bowl);

        const coals = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 8, 6),
          this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({
              color: 0x3b1206,
              emissive: 0xff5a12,
              emissiveIntensity: 1.2,
              roughness: 0.9,
            })
          )
        );
        coals.scale.y = 0.38;
        coals.position.y = 1.18;
        objGroup.add(coals);

        flameGroup = new THREE.Group();
        flameGroup.position.set(0, 1.26, 0);
        const outerFlame = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.76, 7),
          this.materials.torchFlameOuter
        );
        outerFlame.position.y = 0.32;
        flameGroup.add(outerFlame);

        const coreFlame = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.48, 6),
          this.materials.torchFlameCore
        );
        coreFlame.position.y = 0.22;
        flameGroup.add(coreFlame);

        const halo = new THREE.Sprite(
          this.tracker.trackMaterial(
            new THREE.SpriteMaterial({
              map: this.materials.torchHaloTexture,
              blending: THREE.AdditiveBlending,
              transparent: true,
              depthWrite: false,
              opacity: 0.72,
            })
          )
        );
        halo.scale.set(2.3, 2.3, 1);
        halo.position.y = 0.38;
        flameGroup.add(halo);
        flameGroup.scale.setScalar(0.55); // Grows bright when stoked!
        objGroup.add(flameGroup);
      } else if (def.type === 'pedestal') {
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(0.74, 0.22, 0.74),
          this.materials.pillarStone
        );
        plinth.position.y = 0.11;
        objGroup.add(plinth);

        const column = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.3, 0.92, 8),
          this.materials.pillarStone
        );
        column.position.y = 0.65;
        column.castShadow = true;
        objGroup.add(column);

        const desk = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.08, 0.52),
          this.materials.antiqueBrass
        );
        desk.position.set(0, 1.15, 0);
        desk.rotation.x = 0.35;
        objGroup.add(desk);

        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.07, 0.34),
          this.materials.woodBarrel
        );
        book.position.set(0, 1.21, 0.02);
        book.rotation.x = 0.35;
        objGroup.add(book);
      } else if (def.type === 'monolith') {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.85, 0.36, 6),
          this.materials.pillarStone
        );
        base.position.y = 0.18;
        objGroup.add(base);

        const stele = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 2.45, 0.42),
          this.materials.pillarStone
        );
        stele.position.y = 1.5;
        stele.castShadow = true;
        objGroup.add(stele);

        crystalMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          this.materials.arcaneCrystal
        );
        crystalMesh.position.set(0, 2.95, 0);
        objGroup.add(crystalMesh);

        const halo = new THREE.Sprite(
          this.tracker.trackMaterial(
            new THREE.SpriteMaterial({
              map: this.materials.arcaneGlowTexture,
              blending: THREE.AdditiveBlending,
              transparent: true,
              depthWrite: false,
              opacity: 0.78,
            })
          )
        );
        halo.scale.set(2.1, 2.1, 1);
        halo.position.set(0, 2.95, 0);
        objGroup.add(halo);
      } else if (def.type === 'beacon') {
        // Astral Beacon Altar on the Sanctum dais (y offset +0.24)
        objGroup.position.y = 0.24;

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 1.08, 0.88, 8),
          this.materials.pillarStone
        );
        base.position.y = 0.44;
        base.castShadow = true;
        base.receiveShadow = true;
        objGroup.add(base);

        const brassCrown = new THREE.Mesh(
          new THREE.TorusGeometry(0.76, 0.06, 8, 24),
          this.materials.antiqueBrass
        );
        brassCrown.rotation.x = Math.PI / 2;
        brassCrown.position.y = 0.92;
        objGroup.add(brassCrown);

        // Rotating astrolabe rings
        ringMesh = new THREE.Group();
        ringMesh.position.y = 1.95;
        const outerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.036, 8, 28),
          this.materials.antiqueBrass
        );
        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.52, 0.03, 8, 24),
          this.materials.antiqueBrass
        );
        innerRing.rotation.x = Math.PI / 3;
        ringMesh.add(outerRing, innerRing);
        objGroup.add(ringMesh);

        crystalMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36, 0),
          this.materials.arcaneCrystal
        );
        crystalMesh.position.y = 1.95;
        objGroup.add(crystalMesh);

        const glowSprite = new THREE.Sprite(
          this.tracker.trackMaterial(
            new THREE.SpriteMaterial({
              map: this.materials.arcaneGlowTexture,
              blending: THREE.AdditiveBlending,
              transparent: true,
              depthWrite: false,
              opacity: 0.85,
            })
          )
        );
        glowSprite.scale.set(3.2, 3.2, 1);
        glowSprite.position.y = 1.95;
        objGroup.add(glowSprite);

        accentLight = new THREE.PointLight(0x7c8dff, 14, 15, 1.6);
        accentLight.position.set(0, 2.1, 0);
        objGroup.add(accentLight);
      }

      // Subtle interactive proximity highlight ring on floor (hidden until player approaches)
      const ringInner = Math.max(0.55, def.radius + 0.16);
      const ringOuter = ringInner + 0.16;
      const highlightRing = new THREE.Mesh(
        new THREE.RingGeometry(ringInner, ringOuter, 28),
        this.tracker.trackMaterial(
          new THREE.MeshBasicMaterial({
            color: def.type === 'door' ? 0x6ee7b7 : 0xf5b84c,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      highlightRing.rotation.x = -Math.PI / 2;
      highlightRing.position.y = 0.04;
      objGroup.add(highlightRing);

      group.add(objGroup);
      out.push({
        def,
        group: objGroup,
        activated: false,
        lidPivot,
        crystalMesh,
        flameGroup,
        ringMesh,
        accentLight,
        highlightRing,
      });
    }

    root.add(group);
  }
}
