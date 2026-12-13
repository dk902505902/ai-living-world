import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { CelestialLighting, CelestialLightingState } from './CelestialLighting';
import { WorldClock, WorldClockSnapshot } from './WorldClock';

/**
 * Manages the live world clock, celestial sun/moon discs, night starfield,
 * and smooth outdoor Day/Night lighting updates (throttled cleanly to stay lightweight on mobile).
 */
export class DayNightManager {
  readonly clock: WorldClock;
  readonly lighting = new CelestialLighting();
  readonly skyGroup = new THREE.Group();

  private readonly sunMesh: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly starPoints: THREE.Points;
  private readonly starMaterial: THREE.PointsMaterial;
  private evalAccum = 99;
  private currentState: CelestialLightingState;

  constructor(tracker: ResourceTracker, initialMinutes = 9.5 * 60, initialDay = 1) {
    this.clock = new WorldClock(initialMinutes, initialDay, 1.0);
    this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());

    this.skyGroup.name = 'CelestialSky';

    // Stylized sun orb
    const sunMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xfff2c2,
        fog: false,
      })
    );
    this.sunMesh = new THREE.Mesh(tracker.trackGeometry(new THREE.SphereGeometry(4.2, 12, 10)), sunMat);
    this.skyGroup.add(this.sunMesh);

    // Stylized pale moon orb
    const moonMat = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        fog: false,
      })
    );
    this.moonMesh = new THREE.Mesh(tracker.trackGeometry(new THREE.SphereGeometry(3.2, 12, 10)), moonMat);
    this.skyGroup.add(this.moonMesh);

    // Lightweight dome of 140 stars visible during evening/night
    const starCount = 140;
    const starPos = new Float32Array(starCount * 3);
    let seed = 9173;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42; // Upper sky hemisphere
      const r = 135;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = tracker.trackGeometry(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMaterial = tracker.trackMaterial(
      new THREE.PointsMaterial({
        color: 0xe2ecff,
        size: 1.15,
        transparent: true,
        opacity: 0,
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

    // Re-evaluate smooth lighting curves at ~10 Hz (plenty smooth for 24-min cycle, saves mobile CPU)
    this.evalAccum += dt;
    if (this.evalAccum >= 0.1) {
      this.evalAccum = 0;
      this.currentState = this.lighting.evaluate(this.clock.getTimeMinutes());
    }

    this.skyGroup.visible = isOutdoor;
    if (isOutdoor) {
      this.skyGroup.position.set(playerX, 0, playerZ);

      const orbitDist = 128;
      this.sunMesh.position.copy(this.currentState.sunDir).multiplyScalar(orbitDist);
      this.sunMesh.visible = this.currentState.sunDir.y > -0.08 && cloudOcclusion < 0.82;

      this.moonMesh.position.copy(this.currentState.moonDir).multiplyScalar(orbitDist);
      this.moonMesh.visible = this.currentState.moonDir.y > -0.05 && cloudOcclusion < 0.78;

      const starVis = this.currentState.nightFactor * (1 - cloudOcclusion * 0.9);
      this.starMaterial.opacity = THREE.MathUtils.clamp(starVis * 0.85, 0, 0.85);
      this.starPoints.visible = this.starMaterial.opacity > 0.02;
    }

    return this.currentState;
  }
}
