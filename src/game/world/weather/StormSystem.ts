import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { WindSystem } from './WindSystem';

/**
 * Manages moving overhead cloud canopy meshes (for Cloudy, Rain, Storm, Snow)
 * and dramatic lightning flash envelopes + delayed thunder triggers during thunderstorms.
 */
export class StormSystem {
  readonly cloudGroup = new THREE.Group();
  private readonly cloudMaterial: THREE.MeshBasicMaterial;
  private readonly cloudPuffs: Array<{ mesh: THREE.Mesh; offsetX: number; offsetZ: number; speed: number }> = [];

  lightningFlash = 0;
  private nextLightningTimer = 5.5;
  private pendingThunderDelay: number | null = null;
  private pendingThunderStrength = 0.8;

  constructor(tracker: ResourceTracker) {
    this.cloudGroup.name = 'WeatherClouds';

    this.cloudMaterial = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xdbe5f0,
        transparent: true,
        opacity: 0,
        fog: true,
        depthWrite: false,
      })
    );

    const puffGeo = tracker.trackGeometry(new THREE.DodecahedronGeometry(1, 0));
    let seed = 3107;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 14 lightweight stylized cloud puffs drifting high overhead
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(puffGeo, this.cloudMaterial);
      const offsetX = (rand() * 2 - 1) * 68;
      const offsetZ = (rand() * 2 - 1) * 68;
      const y = 34 + rand() * 8;
      mesh.position.set(offsetX, y, offsetZ);
      mesh.scale.set(9 + rand() * 8, 2.2 + rand() * 1.4, 7 + rand() * 6);
      this.cloudGroup.add(mesh);
      this.cloudPuffs.push({ mesh, offsetX, offsetZ, speed: 0.7 + rand() * 0.65 });
    }
    this.cloudGroup.visible = false;
  }

  update(
    dt: number,
    isOutdoor: boolean,
    cloudCover: number,
    stormIntensity: number,
    nightFactor: number,
    playerX: number,
    playerZ: number,
    wind: WindSystem,
    onThunder?: (strength: number) => void
  ): number {
    // Cloud canopy drift & tint
    if (!isOutdoor || cloudCover <= 0.12) {
      this.cloudGroup.visible = false;
    } else {
      this.cloudGroup.visible = true;
      this.cloudGroup.position.set(playerX, 0, playerZ);
      this.cloudMaterial.opacity = THREE.MathUtils.clamp((cloudCover - 0.1) * 0.72, 0, 0.66);

      // Darker slate during storms & night, lighter misty gray on overcast days
      const baseBright = THREE.MathUtils.lerp(0.82, 0.28, stormIntensity);
      const nightDim = THREE.MathUtils.lerp(1.0, 0.34, nightFactor);
      const flashBoost = this.lightningFlash * 0.55;
      const lum = THREE.MathUtils.clamp(baseBright * nightDim + flashBoost, 0.12, 0.98);
      this.cloudMaterial.color.setRGB(lum * 0.92, lum * 0.96, Math.min(1, lum * 1.05));

      for (let i = 0; i < this.cloudPuffs.length; i++) {
        const c = this.cloudPuffs[i];
        c.offsetX += wind.dirX * (1.2 + wind.strength * 4.5) * c.speed * dt;
        c.offsetZ += wind.dirZ * (1.2 + wind.strength * 4.5) * c.speed * dt;
        if (c.offsetX > 72) c.offsetX -= 144;
        if (c.offsetX < -72) c.offsetX += 144;
        if (c.offsetZ > 72) c.offsetZ -= 144;
        if (c.offsetZ < -72) c.offsetZ += 144;
        c.mesh.position.x = c.offsetX;
        c.mesh.position.z = c.offsetZ;
      }
    }

    // Decay active lightning flash rapidly
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.8);
    }

    // Delayed thunder crack after a lightning flash
    if (this.pendingThunderDelay !== null) {
      this.pendingThunderDelay -= dt;
      if (this.pendingThunderDelay <= 0) {
        this.pendingThunderDelay = null;
        if (isOutdoor) {
          onThunder?.(this.pendingThunderStrength);
        }
      }
    }

    // Schedule lightning strikes during thunderstorms
    if (isOutdoor && stormIntensity > 0.45) {
      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        this.lightningFlash = 0.78 + Math.random() * 0.22;
        this.pendingThunderStrength = 0.55 + stormIntensity * 0.45;
        this.pendingThunderDelay = 0.45 + Math.random() * 1.1;
        this.nextLightningTimer = 5.5 + Math.random() * 8.5;
      }
    } else {
      this.nextLightningTimer = Math.min(this.nextLightningTimer, 4.0);
    }

    return this.lightningFlash;
  }
}
