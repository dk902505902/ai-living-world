import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { BoxCollider, CircleCollider } from '../../physics/CollisionSystem';
import { LaunchPhase } from '../../technology/TechnologyTypes';
import {
  VILLAGE_LAUNCH_PAD_DEF,
  VILLAGE_SCIENCE_CENTRE_DEF,
  VILLAGE_SPACE_FACILITY_DEF,
} from '../regions/VillageMapData';

export interface SpaceportBuildState {
  scienceCentreBuilt: boolean;
  scienceCentreExpanded: boolean;
  spaceFacilityBuilt: boolean;
  researchSecurityActive: boolean;
  launchSiteSecured: boolean;
  spaceshipStage: number; // 0..8
  activeConstructionSite: 'science_centre' | 'expand_science_centre' | 'space_facility' | null;
}

/**
 * Builds and animates the Phase 8 + Phase 9 Northern Science & Aerospace Plateau:
 * - Flagstone North Science Avenue extending seamlessly north from North Watch Gate
 * - 3D Science & Research Centre (observatory dome, lab benches, glowing apparatus, expansion wing)
 * - 3D Space Research Facility (aerospace hangar, rotating telemetry dish, holographic blueprint bay)
 * - 3D Spaceship Construction & Launch Site with progressive 8-stage modular 3D exploration spacecraft
 * - Live countdown, engine ignition flame plume, exhaust steam, and animated orbital liftoff
 */
export class SpaceportBuilder {
  readonly root = new THREE.Group();

  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly concreteMat: THREE.MeshStandardMaterial;
  private readonly darkSteelMat: THREE.MeshStandardMaterial;
  private readonly brushedAlloyMat: THREE.MeshStandardMaterial;
  private readonly hullWhiteMat: THREE.MeshStandardMaterial;
  private readonly thermalDarkMat: THREE.MeshStandardMaterial;
  private readonly brassMat: THREE.MeshStandardMaterial;
  private readonly copperMat: THREE.MeshStandardMaterial;
  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly cyanGlowMat: THREE.MeshStandardMaterial;
  private readonly amberGlowMat: THREE.MeshStandardMaterial;
  private readonly crimsonTrimMat: THREE.MeshStandardMaterial;
  private readonly flameCoreMat: THREE.MeshBasicMaterial;
  private readonly flameOuterMat: THREE.MeshBasicMaterial;
  private readonly smokeMat: THREE.MeshBasicMaterial;

  private readonly scienceCentreGroup = new THREE.Group();
  private readonly scienceCentreScaffold = new THREE.Group();
  private readonly scienceCentreExpansionGroup = new THREE.Group();
  private readonly researchSecurityGroup = new THREE.Group();

  private readonly spaceFacilityGroup = new THREE.Group();
  private readonly spaceFacilityScaffold = new THREE.Group();

  private readonly launchSecurityGroup = new THREE.Group();
  private readonly stageGroups: Record<number, THREE.Group> = {};
  private readonly scaffoldingGroup = new THREE.Group();
  private readonly gantryArmGroup = new THREE.Group();
  private readonly spaceshipLiftoffRoot = new THREE.Group();
  private readonly ignitionPlumeGroup = new THREE.Group();
  private readonly exhaustPuffs: THREE.Mesh[] = [];
  private ignitionLight: THREE.PointLight | null = null;

  private observatoryDome: THREE.Group | null = null;
  private orrerySpinner: THREE.Group | null = null;
  private telemetryDish: THREE.Group | null = null;
  private holoShip: THREE.Group | null = null;
  private navBeaconMat: THREE.MeshStandardMaterial;

  private readonly scienceCollider: BoxCollider;
  private readonly spaceCollider: BoxCollider;
  private readonly launchPadCollider: BoxCollider;
  private readonly staticPlateauBoxes: BoxCollider[] = [];
  private readonly staticPlateauCircles: CircleCollider[] = [];

  private state: SpaceportBuildState = {
    scienceCentreBuilt: false,
    scienceCentreExpanded: false,
    spaceFacilityBuilt: false,
    researchSecurityActive: false,
    launchSiteSecured: false,
    spaceshipStage: 0,
    activeConstructionSite: null,
  };

  constructor(private readonly tracker: ResourceTracker) {
    this.root.name = 'OakridgeSpaceportPlateau';

    this.stoneMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xcbc2b5, roughness: 0.86, metalness: 0.04 })
    );
    this.concreteMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x878d96, roughness: 0.9, metalness: 0.08 })
    );
    this.darkSteelMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x2f3845, roughness: 0.44, metalness: 0.72 })
    );
    this.brushedAlloyMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb6c2cf, roughness: 0.32, metalness: 0.82 })
    );
    this.hullWhiteMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xecf1f7, roughness: 0.38, metalness: 0.25 })
    );
    this.thermalDarkMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.72, metalness: 0.35 })
    );
    this.brassMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xd4a44a, roughness: 0.34, metalness: 0.78 })
    );
    this.copperMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb8683c, roughness: 0.42, metalness: 0.68 })
    );
    this.woodMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x7b5436, roughness: 0.8, metalness: 0.05 })
    );
    this.glassMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x74c6e8,
        emissive: 0x0f3b52,
        emissiveIntensity: 0.45,
        roughness: 0.14,
        metalness: 0.2,
        transparent: true,
        opacity: 0.82,
      })
    );
    this.cyanGlowMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      })
    );
    this.amberGlowMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      })
    );
    this.crimsonTrimMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb92c34, roughness: 0.42, metalness: 0.3 })
    );
    this.navBeaconMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      })
    );
    this.flameCoreMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.flameOuterMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xff6a1a,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.smokeMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xdbe4ee,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );

    const sc = VILLAGE_SCIENCE_CENTRE_DEF;
    this.scienceCollider = {
      minX: sc.x - sc.width * 0.52,
      maxX: sc.x + sc.width * 0.48,
      minZ: sc.z - sc.depth * 0.52,
      maxZ: sc.z + sc.depth * 0.52,
    };

    const sf = VILLAGE_SPACE_FACILITY_DEF;
    this.spaceCollider = {
      minX: sf.x - sf.width * 0.48,
      maxX: sf.x + sf.width * 0.52,
      minZ: sf.z - sf.depth * 0.52,
      maxZ: sf.z + sf.depth * 0.52,
    };

    const lp = VILLAGE_LAUNCH_PAD_DEF;
    this.launchPadCollider = {
      minX: lp.x - 4.6,
      maxX: lp.x + 4.6,
      minZ: lp.z - 4.6,
      maxZ: lp.z + 4.6,
    };

    this.buildPlateauAvenueAndConsoles();
    this.buildScienceCentre();
    this.buildSpaceResearchFacility();
    this.buildSpaceshipLaunchSite();
    this.applyState(this.state);

    this.tracker.trackObject(this.root);
  }

  getActiveBoxes(): BoxCollider[] {
    const out = [...this.staticPlateauBoxes];
    if (this.state.scienceCentreBuilt) out.push(this.scienceCollider);
    if (this.state.spaceFacilityBuilt) out.push(this.spaceCollider);
    if (this.state.spaceshipStage >= 2) out.push(this.launchPadCollider);
    return out;
  }

  getStaticCircles(): CircleCollider[] {
    return [...this.staticPlateauCircles];
  }

  applyState(next: Partial<SpaceportBuildState>): void {
    this.state = { ...this.state, ...next };
    const s = this.state;

    this.scienceCentreGroup.visible = s.scienceCentreBuilt;
    this.scienceCentreExpansionGroup.visible = s.scienceCentreBuilt && s.scienceCentreExpanded;
    this.scienceCentreScaffold.visible =
      (!s.scienceCentreBuilt && s.activeConstructionSite === 'science_centre') ||
      (s.scienceCentreBuilt && !s.scienceCentreExpanded && s.activeConstructionSite === 'expand_science_centre');
    this.researchSecurityGroup.visible = s.researchSecurityActive;

    this.spaceFacilityGroup.visible = s.spaceFacilityBuilt;
    this.spaceFacilityScaffold.visible =
      !s.spaceFacilityBuilt && s.activeConstructionSite === 'space_facility';

    this.launchSecurityGroup.visible = s.launchSiteSecured;

    const stage = Math.max(0, Math.min(8, Math.floor(s.spaceshipStage)));
    for (let i = 1; i <= 8; i++) {
      const grp = this.stageGroups[i];
      if (grp) {
        grp.visible = stage >= i;
      }
    }
    // Scaffolding visible during active frame/hull/systems assembly (Stages 2..7), cleared at Stage 8
    this.scaffoldingGroup.visible = stage >= 2 && stage < 8;
  }

  private buildPlateauAvenueAndConsoles(): void {
    const g = new THREE.Group();
    g.name = 'PlateauAvenueAndTerminals';

    // Wide flagstone ground paving connecting North Watch Gate (z=-35.8) to Launch Pad (z=-65.5)
    const avenue = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 34.0), this.stoneMat);
    avenue.position.set(0, 0.04, -52.0);
    avenue.receiveShadow = true;
    g.add(avenue);

    // East-West cross plaza linking Science Centre (-16.5) and Space Research Facility (+16.5)
    const crossPlaza = new THREE.Mesh(new THREE.BoxGeometry(44.0, 0.12, 13.5), this.stoneMat);
    crossPlaza.position.set(0, 0.03, -47.0);
    crossPlaza.receiveShadow = true;
    g.add(crossPlaza);

    // Surveyed Launch Pad apron (always visible so players see where the spaceship will rise)
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(11.4, 12.2, 0.16, 16), this.concreteMat);
    apron.position.set(VILLAGE_LAUNCH_PAD_DEF.x, 0.05, VILLAGE_LAUNCH_PAD_DEF.z);
    apron.receiveShadow = true;
    g.add(apron);

    // Subtle yellow-and-dark pad perimeter ring markings
    const hazardRing = new THREE.Mesh(
      new THREE.RingGeometry(9.1, 9.75, 24),
      this.amberGlowMat
    );
    hazardRing.rotation.x = -Math.PI / 2;
    hazardRing.position.set(VILLAGE_LAUNCH_PAD_DEF.x, 0.145, VILLAGE_LAUNCH_PAD_DEF.z);
    g.add(hazardRing);

    // Glowing guide bollards along the North Science Avenue
    for (const z of [-39, -43.5, -51.5, -56]) {
      for (const sx of [-4.6, 4.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.05, 8), this.darkSteelMat);
        post.position.set(sx, 0.52, z);
        post.castShadow = true;
        g.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), this.cyanGlowMat);
        cap.position.set(sx, 1.1, z);
        g.add(cap);
      }
    }

    // 3 Interactable Terminal Pedestals (Science, Space Engineering, Launch Control)
    const terminals = [
      { x: -9.2, z: -45.2, rot: Math.PI / 2, glow: this.cyanGlowMat },
      { x: 9.2, z: -45.2, rot: -Math.PI / 2, glow: this.amberGlowMat },
      { x: 0, z: -54.0, rot: 0, glow: this.cyanGlowMat },
    ];
    for (const t of terminals) {
      const consoleGrp = new THREE.Group();
      consoleGrp.position.set(t.x, 0, t.z);
      consoleGrp.rotation.y = t.rot;

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.68), this.darkSteelMat);
      base.position.y = 0.475;
      base.castShadow = true;
      consoleGrp.add(base);

      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.08), t.glow);
      screen.position.set(0, 1.12, 0.08);
      screen.rotation.x = -0.45;
      consoleGrp.add(screen);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.6, 0.07), this.brushedAlloyMat);
      frame.position.set(0, 1.11, 0.05);
      frame.rotation.x = -0.45;
      consoleGrp.add(frame);

      g.add(consoleGrp);
      this.staticPlateauCircles.push({ x: t.x, z: t.z, radius: 0.68 });
    }

    // Material Staging Depot beside Launch Pad (always visible crates & steel beams)
    const depot = new THREE.Group();
    depot.position.set(-12.8, 0, -63.0);
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 5.2), this.concreteMat);
    pallet.position.y = 0.11;
    depot.add(pallet);
    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.15), this.woodMat);
      crate.position.set(-1.1 + i * 1.1, 0.7, -1.2);
      crate.castShadow = true;
      depot.add(crate);
    }
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.24), this.brushedAlloyMat);
      beam.position.set(0, 0.35 + (i % 2) * 0.24, 1.1 + Math.floor(i / 2) * 0.4);
      depot.add(beam);
    }
    g.add(depot);
    this.staticPlateauBoxes.push({
      minX: -15.2,
      maxX: -10.4,
      minZ: -65.8,
      maxZ: -60.2,
    });

    // Low stone border wall along the far north boundary (z = -77.5)
    const northCurb = new THREE.Mesh(new THREE.BoxGeometry(72, 1.1, 1.0), this.stoneMat);
    northCurb.position.set(0, 0.55, -77.4);
    northCurb.receiveShadow = true;
    g.add(northCurb);
    this.staticPlateauBoxes.push({ minX: -38, maxX: 38, minZ: -78.2, maxZ: -76.6 });

    this.root.add(g);
  }

  private buildScienceCentre(): void {
    const { x, z, width, depth } = VILLAGE_SCIENCE_CENTRE_DEF;
    this.scienceCentreGroup.name = 'OakridgeScienceCentre';
    this.scienceCentreGroup.position.set(x, 0, z);

    // 1. Stone foundation plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(width + 1.0, 0.55, depth + 1.0),
      this.stoneMat
    );
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.scienceCentreGroup.add(plinth);

    // 2. Main stone-and-alloy laboratory hall
    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(width - 1.2, 4.6, depth - 1.2),
      this.hullWhiteMat
    );
    hall.position.set(-0.6, 2.8, 0);
    hall.castShadow = true;
    hall.receiveShadow = true;
    this.scienceCentreGroup.add(hall);

    // Steel structural corner pilasters & roof cornice
    for (const sx of [-width * 0.5 + 0.2, width * 0.5 - 1.4]) {
      for (const sz of [-depth * 0.5 + 0.7, depth * 0.5 - 0.7]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), this.darkSteelMat);
        pillar.position.set(sx, 2.9, sz);
        pillar.castShadow = true;
        this.scienceCentreGroup.add(pillar);
      }
    }

    const roofBand = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.4, 0.48, depth - 0.4),
      this.darkSteelMat
    );
    roofBand.position.set(-0.6, 5.25, 0);
    this.scienceCentreGroup.add(roofBand);

    // Large glowing cyan skylight windows along the east & south laboratory walls
    for (const sz of [-2.3, 0, 2.3]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 1.55), this.glassMat);
      win.position.set(width * 0.5 - 1.15, 2.9, sz);
      this.scienceCentreGroup.add(win);
    }
    for (const sx of [-3.4, -0.6, 2.0]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.9, 0.14), this.glassMat);
      win.position.set(sx, 2.9, depth * 0.5 - 0.58);
      this.scienceCentreGroup.add(win);
    }

    // 3. Rooftop Brass & Glass Astronomical Observatory Dome
    const domeGrp = new THREE.Group();
    domeGrp.position.set(-1.2, 5.45, 0);
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.95, 0.75, 16), this.darkSteelMat);
    domeBase.position.y = 0.37;
    domeGrp.add(domeBase);

    const domeShell = new THREE.Mesh(
      new THREE.SphereGeometry(2.65, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      this.brushedAlloyMat
    );
    domeShell.position.y = 0.72;
    domeShell.castShadow = true;
    domeGrp.add(domeShell);

    const domeBand = new THREE.Mesh(new THREE.TorusGeometry(2.66, 0.12, 8, 24), this.brassMat);
    domeBand.rotation.x = Math.PI / 2;
    domeBand.position.y = 0.75;
    domeGrp.add(domeBand);

    // Telescope barrel protruding slightly through observatory slit
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.8, 10), this.brassMat);
    scope.position.set(1.2, 2.1, 0);
    scope.rotation.z = -0.78;
    domeGrp.add(scope);

    this.observatoryDome = domeGrp;
    this.scienceCentreGroup.add(domeGrp);

    // 4. Open-Air Covered Lab Porch (east side facing the plaza — visible benches, flasks & spinning brass orrery!)
    const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, depth - 1.2), this.concreteMat);
    porchFloor.position.set(width * 0.5 + 0.6, 0.35, 0);
    porchFloor.receiveShadow = true;
    this.scienceCentreGroup.add(porchFloor);

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, depth - 0.8), this.darkSteelMat);
    porchRoof.position.set(width * 0.5 + 0.6, 3.65, 0);
    this.scienceCentreGroup.add(porchRoof);

    // Lab workbench + glowing glassware
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, 3.6), this.woodMat);
    bench.position.set(width * 0.5 + 0.25, 0.9, -1.4);
    bench.castShadow = true;
    this.scienceCentreGroup.add(bench);

    for (let i = 0; i < 3; i++) {
      const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.42, 8), this.cyanGlowMat);
      flask.position.set(width * 0.5 + 0.25, 1.56, -2.4 + i * 0.95);
      this.scienceCentreGroup.add(flask);
    }

    // Spinning Brass Orrery pedestal on porch
    const orreryPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.0, 10), this.darkSteelMat);
    orreryPed.position.set(width * 0.5 + 0.5, 0.95, 2.2);
    this.scienceCentreGroup.add(orreryPed);

    const orrery = new THREE.Group();
    orrery.position.set(width * 0.5 + 0.5, 1.75, 2.2);
    const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), this.amberGlowMat);
    orrery.add(sunOrb);
    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 6, 20), this.brassMat);
    orbitRing.rotation.x = Math.PI / 2.2;
    orrery.add(orbitRing);
    const planetOrb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.cyanGlowMat);
    planetOrb.position.set(0.58, 0.08, 0);
    orrery.add(planetOrb);
    this.orrerySpinner = orrery;
    this.scienceCentreGroup.add(orrery);

    // 5. Expansion Lab Wing (visible after World Owner approves Science Centre Expansion)
    this.scienceCentreExpansionGroup.name = 'ScienceCentreExpansionWing';
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 5.2), this.brushedAlloyMat);
    wing.position.set(-width * 0.5 - 2.0, 2.1, 0);
    wing.castShadow = true;
    this.scienceCentreExpansionGroup.add(wing);

    for (const sz of [-1.4, 1.4]) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.6, 10), this.copperMat);
      coil.position.set(-width * 0.5 - 2.0, 5.1, sz);
      this.scienceCentreExpansionGroup.add(coil);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), this.cyanGlowMat);
      orb.position.set(-width * 0.5 - 2.0, 6.55, sz);
      this.scienceCentreExpansionGroup.add(orb);
    }
    this.scienceCentreGroup.add(this.scienceCentreExpansionGroup);

    this.root.add(this.scienceCentreGroup);

    // Construction scaffold preview
    this.buildScaffoldFrame(this.scienceCentreScaffold, x, z, width, depth, 5.2);
    this.root.add(this.scienceCentreScaffold);

    // Research Centre Security Pylons (toggled by Commander Lyra's Secure Research Centre order)
    this.researchSecurityGroup.name = 'ResearchCentreSecurityPylons';
    for (const [px, pz] of [
      [x - 6.6, z - 5.4],
      [x + 6.8, z - 5.4],
      [x - 6.6, z + 5.4],
      [x + 6.8, z + 5.4],
    ]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.6, 8), this.darkSteelMat);
      pylon.position.set(px, 1.3, pz);
      this.researchSecurityGroup.add(pylon);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), this.amberGlowMat);
      beacon.position.set(px, 2.75, pz);
      this.researchSecurityGroup.add(beacon);
    }
    this.root.add(this.researchSecurityGroup);
  }

  private buildSpaceResearchFacility(): void {
    const { x, z, width, depth } = VILLAGE_SPACE_FACILITY_DEF;
    this.spaceFacilityGroup.name = 'OakridgeSpaceResearchFacility';
    this.spaceFacilityGroup.position.set(x, 0, z);

    // Heavy reinforced aerospace hangar foundation
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width + 1.0, 0.55, depth + 1.0),
      this.concreteMat
    );
    base.position.y = 0.275;
    base.receiveShadow = true;
    this.spaceFacilityGroup.add(base);

    // Main vaulted hangar body
    const hangar = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.8, 4.8, depth - 0.8),
      this.brushedAlloyMat
    );
    hangar.position.set(0.4, 2.9, 0);
    hangar.castShadow = true;
    hangar.receiveShadow = true;
    this.spaceFacilityGroup.add(hangar);

    // Curved steel vaulted roof
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(depth * 0.48, depth * 0.48, width - 0.6, 14, 1, false, 0, Math.PI),
      this.darkSteelMat
    );
    vault.rotation.z = Math.PI / 2;
    vault.position.set(0.4, 5.2, 0);
    vault.castShadow = true;
    this.spaceFacilityGroup.add(vault);

    // Wide illuminated aerospace bay door facing west toward plaza
    const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 4.6), this.thermalDarkMat);
    bayDoor.position.set(-width * 0.5 + 0.78, 2.35, 0);
    this.spaceFacilityGroup.add(bayDoor);

    const doorLightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 4.8), this.amberGlowMat);
    doorLightStrip.position.set(-width * 0.5 + 0.76, 4.35, 0);
    this.spaceFacilityGroup.add(doorLightStrip);

    // Rotating Deep-Space Telemetry Dish on rooftop
    const dishGrp = new THREE.Group();
    dishGrp.position.set(1.2, 7.6, -1.6);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 8), this.darkSteelMat);
    mast.position.y = 0.9;
    dishGrp.add(mast);
    const dishBowl = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      this.hullWhiteMat
    );
    dishBowl.position.set(0, 2.1, 0);
    dishBowl.rotation.x = -0.85;
    dishGrp.add(dishBowl);
    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6), this.cyanGlowMat);
    feedHorn.position.set(0, 2.55, 0.65);
    feedHorn.rotation.x = 0.75;
    dishGrp.add(feedHorn);
    this.telemetryDish = dishGrp;
    this.spaceFacilityGroup.add(dishGrp);

    // Exterior Spacecraft Blueprint Holo-Table on the west forecourt
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.9, 12), this.darkSteelMat);
    tableBase.position.set(-width * 0.5 - 1.2, 0.75, 2.2);
    this.spaceFacilityGroup.add(tableBase);

    const holo = new THREE.Group();
    holo.position.set(-width * 0.5 - 1.2, 1.85, 2.2);
    const miniBody = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 10), this.cyanGlowMat);
    holo.add(miniBody);
    const miniRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.03, 6, 18), this.cyanGlowMat);
    miniRing.rotation.x = Math.PI / 2;
    miniRing.position.y = -0.2;
    holo.add(miniRing);
    this.holoShip = holo;
    this.spaceFacilityGroup.add(holo);

    this.root.add(this.spaceFacilityGroup);

    // Construction scaffold preview
    this.buildScaffoldFrame(this.spaceFacilityScaffold, x, z, width, depth, 5.6);
    this.root.add(this.spaceFacilityScaffold);
  }

  private buildSpaceshipLaunchSite(): void {
    const { x, z } = VILLAGE_LAUNCH_PAD_DEF;
    const siteRoot = new THREE.Group();
    siteRoot.name = 'OakridgeLaunchSiteRoot';
    siteRoot.position.set(x, 0, z);

    for (let i = 1; i <= 8; i++) {
      const grp = new THREE.Group();
      grp.name = `SpaceshipStage_${i}`;
      this.stageGroups[i] = grp;
    }

    // --- STAGE 1: Reinforced Launch Platform, Blast Deflector Trench, Hold-Down Clamps & Gantry Tower ---
    const s1 = this.stageGroups[1];
    const octPad = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.6, 1.15, 8), this.concreteMat);
    octPad.position.y = 0.575;
    octPad.receiveShadow = true;
    octPad.castShadow = true;
    s1.add(octPad);

    const blastRing = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.3, 1.28, 12), this.thermalDarkMat);
    blastRing.position.y = 0.64;
    s1.add(blastRing);

    // 4 heavy steel launch hold-down clamps
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.9, 1.35), this.darkSteelMat);
      clamp.position.set(Math.cos(ang) * 3.1, 1.45, Math.sin(ang) * 3.1);
      clamp.rotation.y = -ang;
      clamp.castShadow = true;
      s1.add(clamp);
    }

    // Tall Steel Launch Gantry Service Tower (west side of pad)
    const gantry = new THREE.Group();
    gantry.position.set(-6.4, 0, 0);
    for (const gx of [-1.05, 1.05]) {
      for (const gz of [-1.05, 1.05]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.28, 20.5, 0.28), this.crimsonTrimMat);
        col.position.set(gx, 10.25, gz);
        col.castShadow = true;
        gantry.add(col);
      }
    }
    for (let lvl = 1; lvl <= 5; lvl++) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 2.5), this.darkSteelMat);
      deck.position.y = lvl * 3.8;
      gantry.add(deck);
    }
    const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), this.navBeaconMat);
    towerBeacon.position.y = 21.0;
    gantry.add(towerBeacon);

    // Retractable Umbilical Crew Access Arm
    this.gantryArmGroup.position.set(1.1, 13.4, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 0.85), this.brushedAlloyMat);
    arm.position.set(2.2, 0, 0);
    this.gantryArmGroup.add(arm);
    gantry.add(this.gantryArmGroup);
    s1.add(gantry);
    siteRoot.add(s1);

    // Removable Construction Scaffolding around spacecraft (Stages 2..7)
    this.scaffoldingGroup.name = 'SpaceshipAssemblyScaffolding';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 16.5, 6), this.brassMat);
      pole.position.set(Math.cos(ang) * 4.4, 9.2, Math.sin(ang) * 4.4);
      this.scaffoldingGroup.add(pole);
    }
    for (const y of [4.8, 9.4, 14.0]) {
      const walkway = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.12, 6, 18), this.woodMat);
      walkway.rotation.x = Math.PI / 2;
      walkway.position.y = y;
      this.scaffoldingGroup.add(walkway);
    }
    siteRoot.add(this.scaffoldingGroup);

    // --- LIFTOFF ROOT (holds Spacecraft Stages 2..8 + Engine Plume!) ---
    this.spaceshipLiftoffRoot.name = 'OakridgeExplorerSpaceship';
    this.spaceshipLiftoffRoot.position.set(0, 1.3, 0);

    // --- STAGE 2: Main Structural Frame ---
    const s2 = this.stageGroups[2];
    const centralSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 15.2, 10), this.darkSteelMat);
    centralSpine.position.y = 8.4;
    centralSpine.castShadow = true;
    s2.add(centralSpine);

    for (const [ry, rad] of [
      [2.6, 2.35],
      [6.2, 2.25],
      [10.0, 1.95],
      [13.4, 1.48],
    ]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.16, 8, 18), this.brushedAlloyMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      s2.add(ring);
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 13.8, 6), this.brushedAlloyMat);
      strut.position.set(Math.cos(ang) * 1.9, 8.2, Math.sin(ang) * 1.9);
      s2.add(strut);
    }
    this.spaceshipLiftoffRoot.add(s2);

    // --- STAGE 3: Main Hull Assembly (tapered Lathe fuselage + 4 swept aerodynamic fins) ---
    const s3 = this.stageGroups[3];
    const hullProfile = [
      new THREE.Vector2(1.95, 1.4),
      new THREE.Vector2(2.35, 2.4),
      new THREE.Vector2(2.38, 6.8),
      new THREE.Vector2(2.15, 10.6),
      new THREE.Vector2(1.62, 13.8),
      new THREE.Vector2(0.95, 16.0),
      new THREE.Vector2(0.05, 17.6),
    ];
    const hullMesh = new THREE.Mesh(new THREE.LatheGeometry(hullProfile, 20), this.hullWhiteMat);
    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    s3.add(hullMesh);

    // Dark thermal heat-shield lower band
    const heatBand = new THREE.Mesh(new THREE.CylinderGeometry(2.41, 2.39, 2.1, 20), this.thermalDarkMat);
    heatBand.position.y = 3.2;
    s3.add(heatBand);

    // 4 swept aerodynamic stabilizer fins
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(2.4, -0.7);
    finShape.lineTo(2.1, 1.9);
    finShape.lineTo(0, 4.4);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 2,
    });
    finGeo.translate(0, 0, -0.12);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(finGeo, this.darkSteelMat);
      fin.position.y = 2.0;
      fin.rotation.y = (i / 4) * Math.PI * 2;
      fin.translateX(2.05);
      fin.castShadow = true;
      s3.add(fin);
    }
    this.spaceshipLiftoffRoot.add(s3);

    // --- STAGE 4: Engine Installation (5 thruster bells + turbopump manifolds) ---
    const s4 = this.stageGroups[4];
    const bellProfile = [
      new THREE.Vector2(0.32, 1.35),
      new THREE.Vector2(0.46, 0.9),
      new THREE.Vector2(0.72, 0.3),
      new THREE.Vector2(0.84, 0.0),
    ];
    const bellGeo = new THREE.LatheGeometry(bellProfile, 14);
    const centerBell = new THREE.Mesh(bellGeo, this.thermalDarkMat);
    centerBell.position.set(0, 0.1, 0);
    s4.add(centerBell);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bell = new THREE.Mesh(bellGeo, this.darkSteelMat);
      bell.scale.setScalar(0.74);
      bell.position.set(Math.cos(ang) * 1.25, 0.28, Math.sin(ang) * 1.25);
      s4.add(bell);

      const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 8), this.copperMat);
      manifold.position.set(Math.cos(ang) * 1.75, 1.9, Math.sin(ang) * 1.75);
      s4.add(manifold);
    }
    this.spaceshipLiftoffRoot.add(s4);

    // --- STAGE 5: Energy & Electrical Systems (glowing cyan reactor ring + gold power pods) ---
    const s5 = this.stageGroups[5];
    const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(2.38, 0.16, 8, 24), this.cyanGlowMat);
    reactorRing.rotation.x = Math.PI / 2;
    reactorRing.position.y = 6.9;
    s5.add(reactorRing);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cellPod = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.3, 0.45), this.brassMat);
      cellPod.position.set(Math.cos(ang) * 2.35, 6.2, Math.sin(ang) * 2.35);
      cellPod.rotation.y = -ang;
      s5.add(cellPod);

      const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.4, 6), this.copperMat);
      conduit.position.set(Math.cos(ang) * 2.25, 9.2, Math.sin(ang) * 2.25);
      s5.add(conduit);
    }
    this.spaceshipLiftoffRoot.add(s5);

    // --- STAGE 6: Navigation & Communication Systems (cockpit canopy, nose spire, dish & strobes) ---
    const s6 = this.stageGroups[6];
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 12, 8, 0, Math.PI, 0, Math.PI * 0.65),
      this.glassMat
    );
    canopy.position.set(0, 14.3, 1.05);
    canopy.scale.set(1.05, 1.15, 0.72);
    s6.add(canopy);

    const noseSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 2.3, 8), this.brushedAlloyMat);
    noseSpire.position.y = 18.6;
    s6.add(noseSpire);

    const tipBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), this.cyanGlowMat);
    tipBeacon.position.y = 19.8;
    s6.add(tipBeacon);

    const commDish = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.35, 10), this.brassMat);
    commDish.position.set(1.62, 12.6, 0);
    commDish.rotation.z = -Math.PI / 2;
    s6.add(commDish);
    this.spaceshipLiftoffRoot.add(s6);

    // --- STAGE 7: Life-Support Installation (pressurized cabin portholes, O2 tanks & radiators) ---
    const s7 = this.stageGroups[7];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const porthole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10), this.amberGlowMat);
      porthole.position.set(Math.cos(ang) * 1.98, 11.7, Math.sin(ang) * 1.98);
      porthole.rotation.z = Math.PI / 2;
      porthole.rotation.y = -ang;
      s7.add(porthole);
    }
    for (const sx of [-1.95, 1.95]) {
      const o2Tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.5, 6, 10), this.hullWhiteMat);
      o2Tank.position.set(sx, 10.6, 0.85);
      s7.add(o2Tank);
    }
    this.spaceshipLiftoffRoot.add(s7);

    // --- STAGE 8: Final Assembly & Oakridge Emblem Trim ---
    const s8 = this.stageGroups[8];
    const crimsonCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.32, 0.72, 20), this.crimsonTrimMat);
    crimsonCollar.position.y = 9.3;
    s8.add(crimsonCollar);

    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.09, 8, 20), this.brassMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 13.1;
    s8.add(goldRing);
    this.spaceshipLiftoffRoot.add(s8);

    // --- Engine Ignition Plume & Exhaust Smoke (hidden until ignition/liftoff) ---
    this.ignitionPlumeGroup.name = 'SpaceshipIgnitionPlume';
    this.ignitionPlumeGroup.visible = false;
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(2.25, 11.5, 14, 1, true), this.flameOuterMat);
    outerCone.rotation.x = Math.PI;
    outerCone.position.y = -5.6;
    this.ignitionPlumeGroup.add(outerCone);

    const innerCone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 7.2, 12, 1, true), this.flameCoreMat);
    innerCone.rotation.x = Math.PI;
    innerCone.position.y = -3.4;
    this.ignitionPlumeGroup.add(innerCone);

    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), this.smokeMat);
      this.exhaustPuffs.push(puff);
      this.ignitionPlumeGroup.add(puff);
    }

    this.ignitionLight = new THREE.PointLight(0xff8c2b, 0, 42, 1.6);
    this.ignitionLight.position.set(0, -1.8, 0);
    this.ignitionPlumeGroup.add(this.ignitionLight);

    this.spaceshipLiftoffRoot.add(this.ignitionPlumeGroup);
    siteRoot.add(this.spaceshipLiftoffRoot);

    // --- Perimeter Launch Security Floodlight Towers (toggled by Commander Lyra's Secure Launch Site order) ---
    this.launchSecurityGroup.name = 'LaunchSiteSecurityTowers';
    for (const [tx, tz] of [
      [-11.8, -8.8],
      [11.8, -8.8],
      [-11.8, 8.8],
      [11.8, 8.8],
    ]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 6.4, 8), this.darkSteelMat);
      tower.position.set(tx, 3.2, tz);
      tower.castShadow = true;
      this.launchSecurityGroup.add(tower);

      const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.55), this.cyanGlowMat);
      lampHead.position.set(tx, 6.55, tz);
      this.launchSecurityGroup.add(lampHead);
    }
    siteRoot.add(this.launchSecurityGroup);

    this.root.add(siteRoot);
  }

  private buildScaffoldFrame(
    target: THREE.Group,
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number
  ): void {
    target.position.set(cx, 0, cz);
    const hw = w * 0.52;
    const hd = d * 0.52;
    for (const sx of [-hw, hw]) {
      for (const sz of [-hd, hd]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, h, 6), this.woodMat);
        post.position.set(sx, h * 0.5, sz);
        target.add(post);
      }
    }
    for (const y of [h * 0.45, h * 0.88]) {
      const barN = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.14, 0.14), this.woodMat);
      barN.position.set(0, y, -hd);
      target.add(barN);
      const barS = barN.clone();
      barS.position.z = hd;
      target.add(barS);
    }
  }

  update(elapsed: number, launchPhase: LaunchPhase, launchProgress: number): void {
    // Gentle scientific kinetic accents (observatory dome sweep, orrery spin, telemetry dish scan, holo rotation)
    if (this.observatoryDome && this.scienceCentreGroup.visible) {
      this.observatoryDome.rotation.y = Math.sin(elapsed * 0.14) * 0.55;
    }
    if (this.orrerySpinner && this.scienceCentreGroup.visible) {
      this.orrerySpinner.rotation.y = elapsed * 0.75;
    }
    if (this.telemetryDish && this.spaceFacilityGroup.visible) {
      this.telemetryDish.rotation.y = Math.sin(elapsed * 0.28) * 0.7;
    }
    if (this.holoShip && this.spaceFacilityGroup.visible) {
      this.holoShip.rotation.y = elapsed * 0.9;
      this.holoShip.position.y = 1.85 + Math.sin(elapsed * 2.2) * 0.08;
    }

    // Blinking aviation/spaceport warning strobe
    const pulseRate = launchPhase === 'countdown' ? 9.0 : launchPhase === 'ignition' ? 16.0 : 2.4;
    this.navBeaconMat.emissiveIntensity = 0.8 + Math.max(0, Math.sin(elapsed * pulseRate)) * 2.0;

    // Launch sequence 3D animation
    if (launchPhase === 'idle') {
      this.spaceshipLiftoffRoot.position.set(0, 1.3, 0);
      this.spaceshipLiftoffRoot.rotation.set(0, 0, 0);
      this.gantryArmGroup.rotation.y = this.state.spaceshipStage >= 8 ? -0.45 : 0;
      this.ignitionPlumeGroup.visible = false;
      if (this.ignitionLight) this.ignitionLight.intensity = 0;
      return;
    }

    if (launchPhase === 'countdown') {
      this.gantryArmGroup.rotation.y = THREE.MathUtils.lerp(this.gantryArmGroup.rotation.y, -1.25, 0.08);
      this.spaceshipLiftoffRoot.position.set(0, 1.3, 0);
      this.ignitionPlumeGroup.visible = false;
      if (this.ignitionLight) this.ignitionLight.intensity = 0;
      return;
    }

    if (launchPhase === 'ignition') {
      this.gantryArmGroup.rotation.y = -1.25;
      this.ignitionPlumeGroup.visible = true;
      const tremor = 0.08 * (0.4 + launchProgress);
      this.spaceshipLiftoffRoot.position.set(
        Math.sin(elapsed * 55) * tremor,
        1.3 + launchProgress * 0.35,
        Math.cos(elapsed * 49) * tremor
      );
      const flameScale = 0.45 + launchProgress * 0.9 + Math.sin(elapsed * 38) * 0.12;
      this.ignitionPlumeGroup.scale.set(1, flameScale, 1);
      if (this.ignitionLight) this.ignitionLight.intensity = 35 * (0.4 + launchProgress);
      this.animateExhaustPuffs(elapsed, 1.0 + launchProgress * 2.4);
      return;
    }

    if (launchPhase === 'liftoff' || launchPhase === 'orbit') {
      this.gantryArmGroup.rotation.y = -1.25;
      this.ignitionPlumeGroup.visible = true;
      const ease = launchProgress * launchProgress * (1.2 + 0.8 * launchProgress);
      const altitude = 1.65 + ease * 118;
      const pitchDownrange = Math.min(0.28, launchProgress * 0.34);
      this.spaceshipLiftoffRoot.position.set(0, altitude, -ease * 14);
      this.spaceshipLiftoffRoot.rotation.set(-pitchDownrange, 0, 0);
      this.ignitionPlumeGroup.scale.set(1.15, 1.45 + Math.sin(elapsed * 44) * 0.16, 1.15);
      if (this.ignitionLight) {
        this.ignitionLight.intensity = Math.max(0, 48 * (1 - launchProgress * 0.7));
      }
      this.animateExhaustPuffs(elapsed, 2.2 + launchProgress * 2.0);
    }
  }

  private animateExhaustPuffs(elapsed: number, spread: number): void {
    for (let i = 0; i < this.exhaustPuffs.length; i++) {
      const puff = this.exhaustPuffs[i];
      const ang = (i / this.exhaustPuffs.length) * Math.PI * 2 + elapsed * 1.4;
      const cycle = (elapsed * 1.8 + i * 0.37) % 1;
      const r = 1.2 + cycle * 4.4 * spread;
      puff.position.set(Math.cos(ang) * r, -1.6 - cycle * 2.8, Math.sin(ang) * r);
      const s = 0.65 + cycle * 1.55;
      puff.scale.setScalar(s);
    }
  }
}
