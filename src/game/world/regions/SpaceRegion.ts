import * as THREE from 'three';
import { WorldRegionId } from '../../core/GameStateTypes';
import { ResourceTracker } from '../../core/ResourceTracker';
import { RegionCollisionSet } from '../../physics/CollisionSystem';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { AnimatedPropRef, InteractableSceneObject } from '../DungeonBuilder';
import { RegionLocationInfo, WorldRegion } from './DungeonRegion';

export const SPACE_CAMERA_BOUNDS = {
  minX: -90,
  maxX: 90,
  minZ: -90,
  maxZ: 90,
};

const SPACE_FLIGHT_BOUNDS = {
  minX: -52,
  maxX: 52,
  minZ: -52,
  maxZ: 52,
};

/**
 * Initial 3D Space Region (Phase 9 Orbital Experience).
 * Lazily loaded after liftoff: features deep-space starfield, procedural 3D home planet
 * Oakridge Prime with cloud layer & atmospheric halo, cratered moon, and the constructed
 * 3D Oakridge Explorer spacecraft piloted smoothly in Low Planetary Orbit.
 */
export class SpaceRegion implements WorldRegion {
  readonly id: WorldRegionId = 'space';
  readonly name = 'Low Planetary Orbit';
  readonly isOutdoor = false;
  readonly root = new THREE.Group();
  readonly cameraBounds = SPACE_CAMERA_BOUNDS;
  readonly interactables: InteractableSceneObject[] = [];
  readonly props: AnimatedPropRef[] = [];
  readonly runeCircles: THREE.Mesh[] = [];

  readonly spacecraftPos = new THREE.Vector3(0, 6, 0);
  readonly spacecraftVel = new THREE.Vector3(0, 0, 0);
  spacecraftYaw = Math.PI;

  private readonly spacecraftRoot = new THREE.Group();
  private readonly planetGroup = new THREE.Group();
  private readonly cloudMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly starsPoints: THREE.Points;
  private readonly enginePlumes: THREE.Mesh[] = [];
  private readonly engineLight: THREE.PointLight;
  private thrustAmount = 0.25;

  constructor(private readonly tracker: ResourceTracker, quality: GraphicsQuality) {
    this.root.name = 'Region_LowPlanetaryOrbit';

    // 1. Orbital Lighting (crisp sunlight + cool planetary earthshine bounce)
    const sun = new THREE.DirectionalLight(0xfff6e5, 2.35);
    sun.position.set(55, 42, 34);
    this.root.add(sun);

    const earthshine = new THREE.HemisphereLight(0x5288d8, 0x16294b, 0.72);
    this.root.add(earthshine);

    // 2. Deep-Space Starfield (multi-tinted stars surrounding orbit)
    this.starsPoints = this.buildStarfield(quality === 'performance' ? 950 : 1800);
    this.root.add(this.starsPoints);

    // 3. Home Planet: Oakridge Prime positioned beneath orbit
    const { planetGroup, cloudMesh } = this.buildHomePlanet();
    this.planetGroup = planetGroup;
    this.cloudMesh = cloudMesh;
    this.planetGroup.position.set(0, -45, -18);
    this.root.add(this.planetGroup);

    // 4. Distant Cratered Moon
    const moonMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.92,
        metalness: 0.04,
      })
    );
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(7.2, 24, 24), moonMat);
    this.moonMesh.position.set(54, 18, -72);
    this.root.add(this.moonMesh);

    // 5. Constructed 3D Oakridge Explorer Spacecraft
    this.engineLight = new THREE.PointLight(0x38bdf8, 6.0, 20, 1.5);
    this.buildOrbitalSpacecraft();
    this.spacecraftRoot.position.copy(this.spacecraftPos);
    this.root.add(this.spacecraftRoot);

    this.tracker.trackObject(this.root);
    this.root.visible = false;
  }

  private buildStarfield(count: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xcce7ff),
      new THREE.Color(0xffe8c2),
      new THREE.Color(0xb8c8ff),
    ];

    let seed = 13379;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const r = 135 + rand() * 85;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[Math.floor(rand() * palette.length)];
      const bright = 0.65 + rand() * 0.35;
      colors[i * 3] = c.r * bright;
      colors[i * 3 + 1] = c.g * bright;
      colors[i * 3 + 2] = c.b * bright;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = this.tracker.trackMaterial(
      new THREE.PointsMaterial({
        size: 1.35,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        sizeAttenuation: true,
        depthWrite: false,
      })
    );
    return new THREE.Points(geo, mat);
  }

  private buildHomePlanet(): { planetGroup: THREE.Group; cloudMesh: THREE.Mesh } {
    const g = new THREE.Group();
    g.name = 'OakridgePrimePlanet';

    const planetTex = this.createPlanetTexture();
    const planetMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        map: planetTex ?? undefined,
        color: planetTex ? 0xffffff : 0x2b6cb0,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    const surface = new THREE.Mesh(new THREE.SphereGeometry(36, 40, 32), planetMat);
    g.add(surface);

    // Subtle translucent cloud layer
    const cloudMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        transparent: true,
        opacity: 0.22,
        roughness: 0.95,
        depthWrite: false,
      })
    );
    const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(36.7, 32, 24), cloudMat);
    g.add(cloudMesh);

    // Atmospheric cyan rim glow
    const atmoMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(38.8, 32, 24), atmoMat);
    g.add(atmo);

    return { planetGroup: g, cloudMesh };
  }

  private createPlanetTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Deep ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#dbeafe');
    grad.addColorStop(0.11, '#1d4ed8');
    grad.addColorStop(0.5, '#1e40af');
    grad.addColorStop(0.89, '#1d4ed8');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Stylized emerald/ochre continents (including Oakridge landmass)
    const continents: Array<[number, number, number, number, string]> = [
      [115, 92, 68, 34, '#2f855a'],
      [148, 108, 42, 22, '#68a357'],
      [272, 128, 88, 38, '#2b7a53'],
      [304, 140, 44, 18, '#a38956'],
      [410, 88, 56, 26, '#388e5c'],
      [215, 182, 54, 24, '#3d8b62'],
    ];
    for (const [cx, cy, rx, ry, col] of continents) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft white weather swirls
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 18; i++) {
      const cx = (i * 53 + 24) % 512;
      const cy = 40 + ((i * 37) % 176);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34 + (i % 3) * 14, 7 + (i % 2) * 5, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.tracker.trackTexture(tex);
    return tex;
  }

  private buildOrbitalSpacecraft(): void {
    // Orient ship horizontally along -Z (forward nose = -Z) for intuitive orbital flight
    const hull = new THREE.Group();
    hull.rotation.x = -Math.PI / 2;

    const hullWhite = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.34, metalness: 0.28 })
    );
    const alloyMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xb0becd, roughness: 0.3, metalness: 0.82 })
    );
    const darkTile = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1e2632, roughness: 0.65, metalness: 0.42 })
    );
    const crimson = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xbe3445, roughness: 0.45, metalness: 0.24 })
    );
    const canopyMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x0e7490,
        emissiveIntensity: 0.55,
        roughness: 0.14,
        metalness: 0.45,
      })
    );
    const glowMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );

    // Main fuselage & heat shield nosecone
    const lowerBody = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 3.4, 16), hullWhite);
    lowerBody.position.y = 0;
    hull.add(lowerBody);

    const upperModule = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 1.8, 16), hullWhite);
    upperModule.position.y = 2.6;
    hull.add(upperModule);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.9, 16), darkTile);
    nose.position.y = 4.45;
    hull.add(nose);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.19, 0.36, 16), crimson);
    stripe.position.y = 1.45;
    hull.add(stripe);

    // Illuminated Crew Cabin Canopy & Reactor Ring
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 14, 12, 0, Math.PI),
      canopyMat
    );
    canopy.position.set(0, 2.75, 0.52);
    hull.add(canopy);

    const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.08, 10, 24), glowMat);
    reactorRing.rotation.x = Math.PI / 2;
    reactorRing.position.y = 0.2;
    hull.add(reactorRing);

    // 3 Swept Delta Stabilizer Wings + Solar Arrays
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.8, 1.5), darkTile);
      fin.position.set(Math.cos(a) * 1.68, -0.95, Math.sin(a) * 1.68);
      fin.rotation.y = -a + Math.PI / 2;
      hull.add(fin);
    }

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.08), alloyMat);
      panel.position.set(side * 2.45, 0.7, 0);
      hull.add(panel);
      const cellStrip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.78, 0.1), canopyMat);
      cellStrip.position.set(side * 2.45, 0.7, 0);
      hull.add(cellStrip);
    }

    // Main + Vernier Thruster Nozzles & Ion Plumes
    const plumeMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const engineOffsets: Array<[number, number, number]> = [
      [0, 0, 0.56],
      [-0.74, -0.45, 0.34],
      [0.74, -0.45, 0.34],
      [0, 0.78, 0.34],
    ];
    for (const [ex, ez, rad] of engineOffsets) {
      const bell = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.55, rad, 0.75, 12),
        darkTile
      );
      bell.position.set(ex, -2.05, ez);
      hull.add(bell);

      const plume = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.85, 2.2, 12), plumeMat);
      plume.rotation.x = Math.PI;
      plume.position.set(ex, -3.45, ez);
      hull.add(plume);
      this.enginePlumes.push(plume);
    }

    this.engineLight.position.set(0, -3.2, 0);
    hull.add(this.engineLight);

    this.spacecraftRoot.add(hull);
  }

  resetOrbitalPosition(): void {
    this.spacecraftPos.set(0, 6, 0);
    this.spacecraftVel.set(0, 0, 0);
    this.spacecraftYaw = Math.PI;
    this.spacecraftRoot.position.copy(this.spacecraftPos);
    this.spacecraftRoot.rotation.set(0, this.spacecraftYaw, 0);
  }

  /**
   * Smooth zero-gravity orbital flight controlled by joystick / WASD relative to camera view.
   */
  updateFlight(
    dt: number,
    worldMoveX: number,
    worldMoveZ: number,
    magnitude: number
  ): void {
    const accel = 18;
    const maxSpeed = 14.5;
    const damping = Math.exp(-2.4 * dt);

    if (magnitude > 0.05) {
      this.spacecraftVel.x += worldMoveX * accel * dt;
      this.spacecraftVel.z += worldMoveZ * accel * dt;
      const spd = Math.hypot(this.spacecraftVel.x, this.spacecraftVel.z);
      if (spd > maxSpeed) {
        this.spacecraftVel.x = (this.spacecraftVel.x / spd) * maxSpeed;
        this.spacecraftVel.z = (this.spacecraftVel.z / spd) * maxSpeed;
      }

      const targetYaw = Math.atan2(-this.spacecraftVel.x, -this.spacecraftVel.z);
      let diff = targetYaw - this.spacecraftYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.spacecraftYaw += diff * Math.min(1, dt * 5.2);
      this.thrustAmount = THREE.MathUtils.lerp(this.thrustAmount, 1.0, Math.min(1, dt * 6));
    } else {
      this.spacecraftVel.multiplyScalar(damping);
      this.thrustAmount = THREE.MathUtils.lerp(this.thrustAmount, 0.28, Math.min(1, dt * 4));
    }

    this.spacecraftPos.x = THREE.MathUtils.clamp(
      this.spacecraftPos.x + this.spacecraftVel.x * dt,
      SPACE_FLIGHT_BOUNDS.minX,
      SPACE_FLIGHT_BOUNDS.maxX
    );
    this.spacecraftPos.z = THREE.MathUtils.clamp(
      this.spacecraftPos.z + this.spacecraftVel.z * dt,
      SPACE_FLIGHT_BOUNDS.minZ,
      SPACE_FLIGHT_BOUNDS.maxZ
    );

    this.spacecraftRoot.position.copy(this.spacecraftPos);
    this.spacecraftRoot.rotation.y = this.spacecraftYaw;
    // Gentle bank on turn
    const bankTarget = THREE.MathUtils.clamp(-worldMoveX * 0.24, -0.32, 0.32);
    this.spacecraftRoot.rotation.z = THREE.MathUtils.lerp(
      this.spacecraftRoot.rotation.z,
      bankTarget,
      Math.min(1, dt * 5)
    );
  }

  getCollisionSet(): RegionCollisionSet {
    return {
      boxes: [],
      circles: [],
      bounds: SPACE_FLIGHT_BOUNDS,
    };
  }

  getGroundHeight(_x: number, _z: number): number {
    return 6;
  }

  getLocationInfo(_x: number, _z: number): RegionLocationInfo {
    return {
      id: 'low_orbit',
      name: 'Low Orbit · Oakridge Prime',
      subtitle: 'Oakridge Explorer — First Orbital Voyage',
      nearbyLandmarks: ['Oakridge Prime', 'Lunar Horizon', 'Starfield'],
    };
  }

  setActive(active: boolean, scene: THREE.Scene, quality: GraphicsQuality): void {
    this.root.visible = active;
    if (active) {
      scene.background = new THREE.Color(0x030612);
      scene.fog = new THREE.FogExp2(0x030612, quality === 'performance' ? 0.0022 : 0.0012);
    }
  }

  applyQuality(quality: GraphicsQuality, _isSoftwareGl: boolean): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.cloudMesh.visible = preset.quality !== 'performance';
  }

  update(dt: number, elapsed: number, _playerX: number, _playerZ: number): void {
    if (!this.root.visible) return;
    this.planetGroup.rotation.y += dt * 0.025;
    this.cloudMesh.rotation.y += dt * 0.012;
    this.moonMesh.rotation.y += dt * 0.015;
    this.starsPoints.rotation.y += dt * 0.002;

    // Gentle orbital float & thruster shimmer
    this.spacecraftPos.y = 6 + Math.sin(elapsed * 1.1) * 0.28;
    this.spacecraftRoot.position.y = this.spacecraftPos.y;
    for (const plume of this.enginePlumes) {
      const pulse = 0.85 + Math.sin(elapsed * 28) * 0.14;
      plume.scale.set(
        0.75 + this.thrustAmount * 0.35,
        (0.55 + this.thrustAmount * 1.1) * pulse,
        0.75 + this.thrustAmount * 0.35
      );
    }
    this.engineLight.intensity = 3.5 + this.thrustAmount * 5.5;
  }
}
