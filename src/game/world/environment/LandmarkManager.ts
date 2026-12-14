import * as THREE from 'three';
import { MaterialLibrary } from '../../assets/MaterialLibrary';
import { ResourceTracker } from '../../core/ResourceTracker';
import { BoxCollider, CircleCollider } from '../../physics/CollisionSystem';
import { InteractableSceneObject } from '../DungeonBuilder';
import {
  FOREST_DUNGEON_RETURN,
  FOREST_INTERACTABLES,
  FOREST_VILLAGE_GATE,
  getForestTerrainHeight,
  getStreamCenterZ,
} from './TerrainManager';

export interface BuiltForestLandmarks {
  root: THREE.Group;
  interactables: InteractableSceneObject[];
  boxes: BoxCollider[];
  circles: CircleCollider[];
}

/**
 * Builds recognizable handcrafted outdoor landmarks for the Whispering Forest:
 * - Ancient Dungeon Entrance cliff facade & return portal
 * - Whispering Crossroads wooden signpost
 * - Walkable Timber Stream Bridge + stream bank blockers
 * - Sunlit Wayshrine stone circle (East)
 * - Elder Tree Hollow giant oak sanctuary (West)
 * - Starlight Ruin Arch & Astral Sundial (North)
 * - Granite boulders & cliff rocks
 */
export class LandmarkManager {
  readonly rockMaterial: THREE.MeshStandardMaterial;
  readonly mossyRockMaterial: THREE.MeshStandardMaterial;

  constructor(
    private materials: MaterialLibrary,
    private tracker: ResourceTracker
  ) {
    this.rockMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x6f7782,
        roughness: 0.92,
        metalness: 0.04,
        flatShading: true,
      })
    );
    this.mossyRockMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x5c6e60,
        roughness: 0.9,
        metalness: 0.04,
        flatShading: true,
      })
    );
  }

  build(): BuiltForestLandmarks {
    const root = new THREE.Group();
    root.name = 'ForestLandmarks';

    const interactables: InteractableSceneObject[] = [];
    const boxes: BoxCollider[] = [];
    const circles: CircleCollider[] = [];

    this.buildDungeonEntranceFacade(root, boxes);
    this.buildVillageNorthGate(root, boxes);
    this.buildTimberBridge(root, boxes);
    this.buildCrossroadsSignpost(root, circles);
    this.buildSunlitWayshrine(root, circles);
    this.buildElderTreeHollow(root, circles);
    this.buildStarlightRuins(root, circles);
    this.buildBouldersAndCliffs(root, circles);
    this.buildForestInteractables(root, interactables, circles);

    this.tracker.trackObject(root);
    return { root, interactables, boxes, circles };
  }

  private buildDungeonEntranceFacade(root: THREE.Group, boxes: BoxCollider[]): void {
    const g = new THREE.Group();
    g.name = 'AncientVaultEntrance';
    g.position.set(FOREST_DUNGEON_RETURN.x, 0, FOREST_DUNGEON_RETURN.z);

    // Massive mossy cliff buttresses framing the dungeon entrance
    const leftCliff = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.2, 4.4), this.mossyRockMaterial);
    leftCliff.position.set(-6.5, 3.0, 1.2);
    leftCliff.castShadow = true;
    leftCliff.receiveShadow = true;
    g.add(leftCliff);

    const rightCliff = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.2, 4.4), this.mossyRockMaterial);
    rightCliff.position.set(6.5, 3.0, 1.2);
    rightCliff.castShadow = true;
    rightCliff.receiveShadow = true;
    g.add(rightCliff);

    const topRidge = new THREE.Mesh(new THREE.BoxGeometry(20.0, 3.2, 4.8), this.mossyRockMaterial);
    topRidge.position.set(0, 6.3, 1.4);
    topRidge.castShadow = true;
    g.add(topRidge);

    // Carved stone portal frame matching the dungeon's architecture
    for (const sx of [-2.45, 2.45]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 4.9, 1.85),
        this.materials.pillarStone
      );
      pillar.position.set(sx, 2.45, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      g.add(pillar);

      // Flanking stone braziers with warm orange flame beacons
      const brazier = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.3, 1.05, 8),
        this.materials.forgedIron
      );
      brazier.position.set(sx * 1.42, 0.52, -1.65);
      brazier.castShadow = true;
      g.add(brazier);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.62, 6),
        this.materials.torchFlameOuter
      );
      flame.position.set(sx * 1.42, 1.32, -1.65);
      g.add(flame);
    }

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.35, 2.1),
      this.materials.archStone
    );
    lintel.position.set(0, 5.1, 0);
    lintel.castShadow = true;
    g.add(lintel);

    const crest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      this.materials.antiqueBrass
    );
    crest.position.set(0, 5.05, -1.1);
    g.add(crest);

    // Dark recessed dungeon archway interior beckoning back underground
    const darkPortal = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.7),
      this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: 0x090b16,
          side: THREE.DoubleSide,
        })
      )
    );
    darkPortal.position.set(0, 2.35, 0.55);
    g.add(darkPortal);

    // Stone courtyard paving stones leading out of the entrance
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 6.2),
      this.materials.floorStone
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.03, -2.5);
    apron.receiveShadow = true;
    g.add(apron);

    // Colliders on the flanking stone walls (leaving 4.4m center doorway open to walk into)
    boxes.push(
      { minX: -10.8, maxX: -2.15, minZ: 26.8, maxZ: 31.5 },
      { minX: 2.15, maxX: 10.8, minZ: 26.8, maxZ: 31.5 }
    );

    root.add(g);
  }

  private buildVillageNorthGate(root: THREE.Group, boxes: BoxCollider[]): void {
    const gx = FOREST_VILLAGE_GATE.x;
    const gz = FOREST_VILLAGE_GATE.z;
    const baseY = getForestTerrainHeight(gx, gz);

    const g = new THREE.Group();
    g.name = 'OakridgeVillageNorthGate';
    g.position.set(gx, baseY, gz);

    // Flanking mossy stone pillars + timber crossbeam welcoming travelers north to Oakridge Village
    for (const sx of [-1, 1]) {
      const stoneBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 2.2, 1.45),
        this.materials.wallStone
      );
      stoneBase.position.set(sx * 3.1, 1.1, 0);
      stoneBase.castShadow = true;
      stoneBase.receiveShadow = true;
      g.add(stoneBase);

      const timberPost = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 2.8, 0.65),
        this.materials.woodCrate
      );
      timberPost.position.set(sx * 3.1, 3.4, 0);
      timberPost.castShadow = true;
      g.add(timberPost);

      // Warm lantern hanging from each gate pillar
      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.44, 0.32),
        this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: 0xffd27a,
            emissive: 0xff9a2e,
            emissiveIntensity: 1.3,
            roughness: 0.3,
          })
        )
      );
      lantern.position.set(sx * 2.45, 3.45, 0.48);
      g.add(lantern);

      // Low split-rail wooden fence flanking the road into the trees
      const fenceRail = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.16, 0.14),
        this.materials.woodBarrel
      );
      fenceRail.position.set(sx * 5.8, 1.05, 0.1);
      g.add(fenceRail);
      const fenceRailLow = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.14, 0.14),
        this.materials.woodBarrel
      );
      fenceRailLow.position.set(sx * 5.8, 0.52, 0.1);
      g.add(fenceRailLow);
    }

    // Timber gable arch lintel
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.65, 0.9),
      this.materials.woodCrate
    );
    lintel.position.set(0, 4.75, 0);
    lintel.castShadow = true;
    g.add(lintel);

    const roofPitch = new THREE.Mesh(
      new THREE.ConeGeometry(4.3, 1.35, 4),
      this.materials.archStone
    );
    roofPitch.rotation.y = Math.PI / 4;
    roofPitch.scale.set(1.25, 0.72, 0.35);
    roofPitch.position.set(0, 5.45, 0);
    roofPitch.castShadow = true;
    g.add(roofPitch);

    // Village heraldry banner hanging under lintel
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.65, 0.08),
      this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: 0x2a4570,
          emissive: 0x101d32,
          emissiveIntensity: 0.25,
          roughness: 0.75,
        })
      )
    );
    banner.position.set(0, 4.18, 0.45);
    g.add(banner);

    // Cobblestone road apron transitioning smoothly into Oakridge Village
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.4),
      this.materials.floorStone
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.04, 1.2);
    apron.receiveShadow = true;
    g.add(apron);

    // Colliders on flanking gate piers (keeping center 4.9m road completely open to walk through)
    boxes.push(
      { minX: gx - 7.8, maxX: gx - 2.45, minZ: gz - 0.9, maxZ: gz + 0.9 },
      { minX: gx + 2.45, maxX: gx + 7.8, minZ: gz - 0.9, maxZ: gz + 0.9 }
    );

    root.add(g);
  }

  private buildTimberBridge(root: THREE.Group, boxes: BoxCollider[]): void {
    const g = new THREE.Group();
    g.name = 'TimberStreamBridge';

    const bridgeLanternMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffdf94,
        emissive: 0xff9b32,
        emissiveIntensity: 1.45,
        roughness: 0.25,
      })
    );

    // Arched plank deck spanning z = -16.8 to z = -7.2
    const plankCount = 15;
    const plankGeo = new THREE.BoxGeometry(4.8, 0.18, 0.56);
    for (let i = 0; i < plankCount; i++) {
      const z = -16.4 + (i / (plankCount - 1)) * 8.8;
      const arch = Math.cos(((z + 12.0) / 4.6) * (Math.PI * 0.5));
      const y = 0.36 + Math.max(0, arch) * 0.36;
      const plank = new THREE.Mesh(plankGeo, this.materials.woodBarrel);
      plank.position.set(0, y, z);
      plank.castShadow = true;
      plank.receiveShadow = true;
      g.add(plank);
    }

    // Carved stone bridge entrance abutments + arched handrails + corner glowing lanterns
    const postGeo = new THREE.CylinderGeometry(0.13, 0.15, 1.55, 8);
    const abutmentGeo = new THREE.BoxGeometry(0.92, 1.45, 0.92);
    for (const sideX of [-2.38, 2.38]) {
      for (const pz of [-16.0, -13.3, -10.7, -8.0]) {
        const y = getForestTerrainHeight(0, pz);
        const isEnd = pz === -16.0 || pz === -8.0;
        if (isEnd) {
          const abutment = new THREE.Mesh(abutmentGeo, this.materials.pillarStone);
          abutment.position.set(sideX, y + 0.65, pz);
          abutment.castShadow = true;
          abutment.receiveShadow = true;
          g.add(abutment);

          // Warm hanging bridge lantern crowning each corner abutment
          const lanternPost = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.08, 0.95, 6),
            this.materials.forgedIron
          );
          lanternPost.position.set(sideX, y + 1.75, pz);
          g.add(lanternPost);

          const lanternGlow = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.38, 0.28),
            bridgeLanternMat
          );
          lanternGlow.position.set(sideX, y + 2.28, pz);
          g.add(lanternGlow);
        } else {
          const post = new THREE.Mesh(postGeo, this.materials.woodCrate);
          post.position.set(sideX, y + 0.62, pz);
          post.castShadow = true;
          g.add(post);
        }
      }

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, 8.6),
        this.materials.woodBarrel
      );
      rail.position.set(sideX, 1.42, -12.0);
      g.add(rail);

      const lowerRail = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 8.6),
        this.materials.woodCrate
      );
      lowerRail.position.set(sideX, 0.96, -12.0);
      g.add(lowerRail);
    }

    // Stone piers anchored into the stream bed
    const pierGeo = new THREE.BoxGeometry(1.15, 2.0, 1.15);
    for (const sx of [-2.1, 2.1]) {
      for (const sz of [-14.8, -9.2]) {
        const pier = new THREE.Mesh(pierGeo, this.materials.pillarStone);
        pier.position.set(sx, -0.45, sz);
        g.add(pier);
      }
    }

    // Warm trailside guide lanterns along the northern forest road toward Oakridge Village
    const trailLanternSpots = [
      { x: -3.1, z: 15.0 },
      { x: 3.1, z: -2.0 },
      { x: -2.8, z: -25.0 },
      { x: 7.4, z: -34.0 },
      { x: 0.6, z: -48.0 },
    ];
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.9, 6);
    for (const spot of trailLanternSpots) {
      const sy = getForestTerrainHeight(spot.x, spot.z);
      const pole = new THREE.Mesh(poleGeo, this.materials.woodCrate);
      pole.position.set(spot.x, sy + 1.45, spot.z);
      pole.castShadow = true;
      g.add(pole);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.24, 6),
        this.materials.forgedIron
      );
      cap.position.set(spot.x, sy + 3.05, spot.z);
      g.add(cap);

      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.36, 0.26),
        bridgeLanternMat
      );
      bulb.position.set(spot.x, sy + 2.78, spot.z);
      g.add(bulb);
    }

    // Bridge side rail colliders so player walks across deck cleanly
    boxes.push(
      { minX: -2.65, maxX: -2.2, minZ: -16.4, maxZ: -7.6 },
      { minX: 2.2, maxX: 2.65, minZ: -16.4, maxZ: -7.6 }
    );

    // Stream bank water colliders outside the bridge so player crosses via the bridge
    for (let sx = -52; sx <= 52; sx += 3.2) {
      if (Math.abs(sx) < 3.4) continue;
      const sz = getStreamCenterZ(sx);
      boxes.push({
        minX: sx - 1.75,
        maxX: sx + 1.75,
        minZ: sz - 2.2,
        maxZ: sz + 2.2,
      });
    }

    root.add(g);
  }

  private buildCrossroadsSignpost(root: THREE.Group, circles: CircleCollider[]): void {
    const x = 2.3;
    const z = 6.2;
    const y = getForestTerrainHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.13, 2.8, 7),
      this.materials.woodCrate
    );
    post.position.y = 1.4;
    post.castShadow = true;
    g.add(post);

    const signs = [
      { y: 2.45, rotY: 0.15, offsetX: 0.48 },
      { y: 2.1, rotY: -1.45, offsetX: -0.42 },
      { y: 1.78, rotY: 1.4, offsetX: 0.44 },
    ];
    for (const s of signs) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.24, 0.08),
        this.materials.woodBarrel
      );
      board.position.set(s.offsetX * 0.6, s.y, 0);
      board.rotation.y = s.rotY;
      board.castShadow = true;
      g.add(board);
    }

    circles.push({ x, z, radius: 0.38 });
    root.add(g);
  }

  private buildSunlitWayshrine(root: THREE.Group, circles: CircleCollider[]): void {
    const cx = 28.0;
    const cz = 4.0;
    const cy = getForestTerrainHeight(cx, cz);
    const g = new THREE.Group();
    g.name = 'SunlitWayshrine';
    g.position.set(cx, cy, cz);

    // Mossy stone pavement circle
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.9, 0.24, 10),
      this.materials.pillarStone
    );
    dais.position.y = 0.08;
    dais.receiveShadow = true;
    g.add(dais);

    // 6 ancient standing stones in a ring
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const sx = Math.cos(ang) * 4.1;
      const sz = Math.sin(ang) * 4.1;
      const h = 2.6 + (i % 3) * 0.65;
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, h, 0.52),
        this.mossyRockMaterial
      );
      stone.position.set(sx, h * 0.5, sz);
      stone.rotation.y = -ang + Math.PI / 2;
      stone.rotation.z = ((i % 2) * 2 - 1) * 0.06;
      stone.castShadow = true;
      stone.receiveShadow = true;
      g.add(stone);

      circles.push({ x: cx + sx, z: cz + sz, radius: 0.55 });
    }

    root.add(g);
  }

  private buildElderTreeHollow(root: THREE.Group, circles: CircleCollider[]): void {
    const cx = -28.0;
    const cz = 2.0;
    const cy = getForestTerrainHeight(cx, cz);
    const g = new THREE.Group();
    g.name = 'ElderTreeHollow';
    g.position.set(cx, cy, cz);

    // Massive ancient gnarled trunk
    const barkMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x4b3523,
        roughness: 0.94,
        flatShading: true,
      })
    );
    const leafMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b8c52,
        emissive: 0x102a1a,
        emissiveIntensity: 0.18,
        roughness: 0.8,
        flatShading: true,
      })
    );

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 2.2, 6.2, 8), barkMat);
    trunk.position.y = 3.0;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // Radiating buttress roots
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const rootMesh = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.2, 5), barkMat);
      rootMesh.position.set(Math.cos(ang) * 1.9, 0.6, Math.sin(ang) * 1.9);
      rootMesh.rotation.z = Math.cos(ang) * -1.05;
      rootMesh.rotation.x = Math.sin(ang) * 1.05;
      g.add(rootMesh);
    }

    // Lush multi-tiered ancient oak canopy
    const crownSpecs = [
      { x: 0, y: 7.4, z: 0, r: 4.5 },
      { x: -2.4, y: 6.4, z: 1.5, r: 3.1 },
      { x: 2.5, y: 6.6, z: -1.4, r: 3.2 },
      { x: 0.4, y: 8.9, z: 0.3, r: 3.0 },
    ];
    for (const c of crownSpecs) {
      const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(c.r, 1), leafMat);
      foliage.position.set(c.x, c.y, c.z);
      foliage.scale.y = 0.72;
      foliage.castShadow = true;
      g.add(foliage);
    }

    circles.push({ x: cx, z: cz, radius: 2.15 });
    root.add(g);
  }

  private buildStarlightRuins(root: THREE.Group, circles: CircleCollider[]): void {
    const cx = 4.0;
    const cz = -40.0;
    const cy = getForestTerrainHeight(cx, cz);
    const g = new THREE.Group();
    g.name = 'StarlightRuinArch';
    g.position.set(cx, cy, cz);

    // Flagstone ruin platform overlooking the valley
    const terrace = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.9, 0.36, 8),
      this.materials.pillarStone
    );
    terrace.position.y = 0.14;
    terrace.receiveShadow = true;
    g.add(terrace);

    // Ancient ruined stone columns flanking the overlook
    const colOffsets = [
      { x: -4.2, z: -2.4, h: 4.8 },
      { x: 4.2, z: -2.4, h: 4.8 },
      { x: -4.8, z: 2.2, h: 3.2 },
      { x: 4.8, z: 2.2, h: 2.4 },
    ];
    for (const col of colOffsets) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.56, col.h, 8),
        this.materials.pillarStone
      );
      mesh.position.set(col.x, col.h * 0.5 + 0.2, col.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      circles.push({ x: cx + col.x, z: cz + col.z, radius: 0.65 });
    }

    // Broken upper stone arch beam connecting the tall northern columns
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.82, 1.15),
      this.materials.archStone
    );
    beam.position.set(0, 5.2, -2.4);
    beam.castShadow = true;
    g.add(beam);

    root.add(g);
  }

  private buildBouldersAndCliffs(root: THREE.Group, circles: CircleCollider[]): void {
    const boulderSpecs = [
      { x: -12, z: 19, r: 1.5 },
      { x: 13.5, z: 18, r: 1.75 },
      { x: -19, z: 12, r: 1.35 },
      { x: 18, z: -4, r: 1.6 },
      { x: -16, z: -24, r: 1.9 },
      { x: 22, z: -26, r: 2.1 },
      { x: -34, z: -28, r: 2.4 },
      { x: 35, z: -18, r: 2.2 },
      { x: -10, z: -44, r: 2.0 },
      { x: 19, z: -45, r: 2.2 },
    ];

    const rockGeo = this.tracker.trackGeometry(new THREE.DodecahedronGeometry(1, 0));

    for (let i = 0; i < boulderSpecs.length; i++) {
      const b = boulderSpecs[i];
      const y = getForestTerrainHeight(b.x, b.z);
      const rock = new THREE.Mesh(
        rockGeo,
        i % 2 === 0 ? this.rockMaterial : this.mossyRockMaterial
      );
      rock.position.set(b.x, y + b.r * 0.42, b.z);
      rock.scale.set(b.r * 1.15, b.r * 0.78, b.r);
      rock.rotation.set(i * 0.4, i * 1.1, 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      root.add(rock);

      circles.push({ x: b.x, z: b.z, radius: b.r * 0.95 });
    }
  }

  private buildForestInteractables(
    root: THREE.Group,
    out: InteractableSceneObject[],
    circles: CircleCollider[]
  ): void {
    const group = new THREE.Group();
    group.name = 'ForestInteractables';

    for (const def of FOREST_INTERACTABLES) {
      const y = getForestTerrainHeight(def.x, def.z);
      const objGroup = new THREE.Group();
      objGroup.position.set(def.x, y, def.z);
      if (def.rotationY) objGroup.rotation.y = def.rotationY;

      let crystalMesh: THREE.Object3D | undefined;
      let ringMesh: THREE.Object3D | undefined;

      if (def.type === 'shrine') {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.8, 0.48, 6),
          this.materials.pillarStone
        );
        base.position.y = 0.24;
        base.castShadow = true;
        objGroup.add(base);

        const stele = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 1.7, 0.34),
          this.mossyRockMaterial
        );
        stele.position.y = 1.25;
        stele.castShadow = true;
        objGroup.add(stele);

        crystalMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          this.materials.arcaneCrystal
        );
        crystalMesh.position.y = 2.45;
        objGroup.add(crystalMesh);

        circles.push({ x: def.x, z: def.z, radius: def.radius });
      } else if (def.type === 'beacon') {
        // Astral Sundial at Starlight Ruin Arch
        const plinth = new THREE.Mesh(
          new THREE.CylinderGeometry(0.74, 0.95, 0.95, 8),
          this.materials.pillarStone
        );
        plinth.position.y = 0.55;
        plinth.castShadow = true;
        objGroup.add(plinth);

        ringMesh = new THREE.Group();
        ringMesh.position.y = 1.75;
        const outer = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.04, 8, 24),
          this.materials.antiqueBrass
        );
        const inner = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.032, 8, 20),
          this.materials.antiqueBrass
        );
        inner.rotation.x = Math.PI / 3;
        ringMesh.add(outer, inner);
        objGroup.add(ringMesh);

        crystalMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          this.materials.arcaneCrystal
        );
        crystalMesh.position.y = 1.75;
        objGroup.add(crystalMesh);

        circles.push({ x: def.x, z: def.z, radius: def.radius });
      }

      // Ground proximity highlight ring
      const highlightRing = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(0.55, def.radius + 0.16), Math.max(0.7, def.radius + 0.32), 28),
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
      highlightRing.position.y = 0.09;
      objGroup.add(highlightRing);

      group.add(objGroup);
      out.push({
        def,
        group: objGroup,
        activated: false,
        crystalMesh,
        ringMesh,
        highlightRing,
      });
    }

    root.add(group);
  }
}
