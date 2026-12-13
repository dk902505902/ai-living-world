import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import { WindSystem } from './WindSystem';

const RAIN_DROPS_BY_QUALITY: Record<GraphicsQuality, number> = {
  high: 380,
  balanced: 190,
  performance: 75,
};

/**
 * Angled raindrop streak renderer built from a single THREE.LineSegments draw call.
 * Particle count adapts automatically to High / Balanced / Performance presets.
 */
export class RainSystem {
  readonly mesh: THREE.LineSegments;
  private readonly material: THREE.LineBasicMaterial;
  private readonly positions: Float32Array;
  private readonly dropX: Float32Array;
  private readonly dropY: Float32Array;
  private readonly dropZ: Float32Array;
  private readonly dropSpeed: Float32Array;
  private readonly maxDrops = RAIN_DROPS_BY_QUALITY.high;
  private activeDrops = RAIN_DROPS_BY_QUALITY.balanced;

  constructor(tracker: ResourceTracker, quality: GraphicsQuality) {
    this.positions = new Float32Array(this.maxDrops * 2 * 3);
    this.dropX = new Float32Array(this.maxDrops);
    this.dropY = new Float32Array(this.maxDrops);
    this.dropZ = new Float32Array(this.maxDrops);
    this.dropSpeed = new Float32Array(this.maxDrops);

    for (let i = 0; i < this.maxDrops; i++) {
      this.dropX[i] = (Math.random() * 2 - 1) * 26;
      this.dropY[i] = Math.random() * 20;
      this.dropZ[i] = (Math.random() * 2 - 1) * 26;
      this.dropSpeed[i] = 18 + Math.random() * 7;
    }

    const geo = tracker.trackGeometry(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = tracker.trackMaterial(
      new THREE.LineBasicMaterial({
        color: 0xcbe4ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    this.mesh = new THREE.LineSegments(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.setQuality(quality);
  }

  setQuality(quality: GraphicsQuality): void {
    this.activeDrops = RAIN_DROPS_BY_QUALITY[quality];
    this.mesh.geometry.setDrawRange(0, this.activeDrops * 2);
  }

  update(
    dt: number,
    rainRate: number,
    isOutdoor: boolean,
    playerX: number,
    playerY: number,
    playerZ: number,
    wind: WindSystem
  ): void {
    if (!isOutdoor || rainRate <= 0.02) {
      this.mesh.visible = false;
      return;
    }

    this.mesh.visible = true;
    this.material.opacity = THREE.MathUtils.clamp(0.18 + rainRate * 0.44, 0, 0.65);

    const drawDrops = Math.max(24, Math.floor(this.activeDrops * (0.45 + rainRate * 0.55)));
    this.mesh.geometry.setDrawRange(0, drawDrops * 2);

    const slantX = wind.dirX * wind.strength * 3.8;
    const slantZ = wind.dirZ * wind.strength * 3.8;
    const streakLen = 0.65 + rainRate * 0.45;
    const minY = playerY - 1.5;
    const maxY = playerY + 19.5;
    const halfSpan = 24;

    for (let i = 0; i < drawDrops; i++) {
      const spd = this.dropSpeed[i] * (0.85 + rainRate * 0.45);
      let x = this.dropX[i] + slantX * dt;
      let y = this.dropY[i] - spd * dt;
      let z = this.dropZ[i] + slantZ * dt;

      if (y < minY) {
        y = maxY;
        x = playerX + (Math.random() * 2 - 1) * halfSpan;
        z = playerZ + (Math.random() * 2 - 1) * halfSpan;
      }
      if (x - playerX > halfSpan) x -= halfSpan * 2;
      else if (x - playerX < -halfSpan) x += halfSpan * 2;
      if (z - playerZ > halfSpan) z -= halfSpan * 2;
      else if (z - playerZ < -halfSpan) z += halfSpan * 2;

      this.dropX[i] = x;
      this.dropY[i] = y;
      this.dropZ[i] = z;

      const pIdx = i * 6;
      this.positions[pIdx] = x;
      this.positions[pIdx + 1] = y;
      this.positions[pIdx + 2] = z;
      this.positions[pIdx + 3] = x - slantX * 0.06;
      this.positions[pIdx + 4] = y + streakLen;
      this.positions[pIdx + 5] = z - slantZ * 0.06;
    }

    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
