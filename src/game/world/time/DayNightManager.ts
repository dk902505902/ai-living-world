import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import { createRadialGlowTexture } from '../../rendering/ProceduralTextures';
import { StylizedSky } from '../environment/StylizedSky';
import { CelestialLighting, CelestialLightingState } from './CelestialLighting';
import { WorldClock, WorldClockSnapshot } from './WorldClock';

/**
 * Manages the live world clock, celestial sun/moon discs with soft atmospheric halos,
 * rich multi-color starry night dome, and smooth outdoor Day/Night lighting updates.
 */
export class DayNightManager {
  readonly clock: WorldClock;
  readonly lighting = new CelestialLighting();
  readonly skyGroup = new THREE.Group();

  private readonly sunMesh: THREE.Mesh;
  private readonly sunHaloMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly moonHaloMesh: THREE.Mesh;
  private readonly starPoints: THREE.Points;
  private readonly starMaterial: THREE.PointsMaterial;
  private readonly stylizedSky: StylizedSky;
  private evalAccum = 99;
  private elapsedSeconds = 0;
  private currentState: CelestialLightingState;

  constructor(
    tracker: ResourceTracker,
    initialMinutes = 9.5 * 60,
    initialDay = 1,
    quality: GraphicsQuality = 'balanced'
  ) {
    this.clock = new WorldClock(initialMinutes, initialDay, 1.0);
    this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());

    this.skyGroup.name = 'CelestialSky';
    this.stylizedSky = new StylizedSky(tracker, quality);
    this.skyGroup.add(this.stylizedSky.group);

    // Stylized warm sun orb + subtle solar corona halo
    const sunMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xfff5d4,
        fog: false,
      })
    );
    this.sunMesh = new THREE.Mesh(tracker.trackGeometry(new THREE.SphereGeometry(4.4, 14, 12)), sunMat);
    this.skyGroup.add(this.sunMesh);

    const sunHaloMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xffd584,
        transparent: true,
        opacity: 0.24,
        fog: false,
        depthWrite: false,
      })
    );
    this.sunHaloMesh = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(7.8, 12, 10)),
      sunHaloMat
    );
    this.skyGroup.add(this.sunHaloMesh);

    // Pale silver-blue moon orb + atmospheric lunar glow
    const moonMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xe6f1ff,
        fog: false,
      })
    );
    this.moonMesh = new THREE.Mesh(tracker.trackGeometry(new THREE.SphereGeometry(3.4, 14, 12)), moonMat);
    this.skyGroup.add(this.moonMesh);

    const moonHaloMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.2,
        fog: false,
        depthWrite: false,
      })
    );
    this.moonHaloMesh = new THREE.Mesh(
      tracker.trackGeometry(new THREE.SphereGeometry(6.4, 12, 10)),
      moonHaloMat
    );
    this.skyGroup.add(this.moonHaloMesh);

    // Rich starry night dome (260 subtly tinted stars visible at dusk & night)
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    let seed = 9173;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const palette = [
      new THREE.Color(0xe6f0ff),
      new THREE.Color(0xfff4d6),
      new THREE.Color(0xc7dcff),
      new THREE.Color(0xffffff),
    ];
    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(1 - rand() * 0.84); // Even upper dome distribution
      const r = 136;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;

      const c = palette[Math.floor(rand() * palette.length)];
      const brightness = 0.72 + rand() * 0.28;
      starCols[i * 3] = c.r * brightness;
      starCols[i * 3 + 1] = c.g * brightness;
      starCols[i * 3 + 2] = c.b * brightness;
    }

    const starGeo = tracker.trackGeometry(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starGlow = tracker.trackTexture(
      createRadialGlowTexture('rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, 0.32)')
    );
    this.starMaterial = tracker.trackMaterial(
      new THREE.PointsMaterial({
        color: 0xffffff,
        map: starGlow,
        vertexColors: true,
        size: 1.7,
        transparent: true,
        opacity: 0,
        alphaTest: 0.01,
        fog: false,
        depthWrite: false,
      })
    );
    this.starPoints = new THREE.Points(starGeo, this.starMaterial);
    this.skyGroup.add(this.starPoints);
    this.skyGroup.visible = false;
  }

  getState(): CelestialLightingState {
    return this.currentState;
  }

  getClockSnapshot(): WorldClockSnapshot {
    return this.clock.getSnapshot();
  }

  setTimeHours(hours: number): void {
    this.clock.setTimeHours(hours);
    this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());
    this.evalAccum = 0;
  }

  setTimeScale(scale: number): void {
    this.clock.setTimeScale(scale);
  }

  applyQuality(quality: GraphicsQuality): void {
    this.stylizedSky.setQuality(quality);
  }

  restoreTime(timeMinutes: number, dayCount: number): void {
    this.clock.setTimeMinutes(timeMinutes, dayCount);
    this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());
    this.evalAccum = 0;
  }

  update(
    dt: number,
    isOutdoor: boolean,
    playerX: number,
    playerZ: number,
    cloudOcclusion = 0
  ): CelestialLightingState {
    this.clock.update(dt);
    this.elapsedSeconds += dt;

    // Re-evaluate smooth lighting curves at ~10 Hz (plenty smooth for 24-min cycle, saves mobile CPU)
    this.evalAccum += dt;
    if (this.evalAccum >= 0.1) {
      this.evalAccum = 0;
      this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());
    }

    this.skyGroup.visible = isOutdoor;
    if (isOutdoor) {
      this.skyGroup.position.set(playerX, 0, playerZ);
      this.stylizedSky.update(dt, this.elapsedSeconds, this.currentState, playerX, playerZ, cloudOcclusion);

      const orbitDist = 128;
      this.sunMesh.position.copy(this.currentState.sunDir).multiplyScalar(orbitDist);
      this.sunHaloMesh.position.copy(this.sunMesh.position);
      const sunVis = this.currentState.sunDir.y > -0.08 && cloudOcclusion < 0.82;
      this.sunMesh.visible = sunVis;
      this.sunHaloMesh.visible = sunVis;

      this.moonMesh.position.copy(this.currentState.moonDir).multiplyScalar(orbitDist);
      this.moonHaloMesh.position.copy(this.moonMesh.position);
      const moonVis = this.currentState.moonDir.y > -0.05 && cloudOcclusion < 0.78;
      this.moonMesh.visible = moonVis;
      this.moonHaloMesh.visible = moonVis;

      // Stars only emerge after true dusk so they never speckle the golden-hour sky
      const starVis =
        THREE.MathUtils.smoothstep(this.currentState.nightFactor, 0.55, 0.95) *
        (1 - cloudOcclusion * 0.9);
      this.starMaterial.opacity = THREE.MathUtils.clamp(starVis * 0.92, 0, 0.92);
      this.starPoints.visible = this.starMaterial.opacity > 0.02;
    }

    return this.currentState;
  }
}
