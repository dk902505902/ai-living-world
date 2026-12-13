import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GraphicsQuality } from '../../rendering/GraphicsConfig';
import { WindSystem } from './WindSystem';

const SNOW_FLAKES_BY_QUALITY: Record<GraphicsQuality, number> = {
  high: 300,
  balanced: 150,
  performance: 55,
};

function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.55, 'rgba(232, 244, 255, 0.72)');
  grad.addColorStop(1, 'rgba(220, 238, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Distinct gentle swirling snowfall particle system (soft radial flakes + sinusoidal drift,
 * slow fall speed — clearly distinct from fast rain streaks).
 */
export class SnowSystem {
  readonly points: THREE.Points;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  private readonly phases: Float32Array;
  private readonly fallSpeeds: Float32Array;
  private readonly maxFlakes = SNOW_FLAKES_BY_QUALITY.high;
  private activeFlakes = SNOW_FLAKES_BY_QUALITY.balanced;

  constructor(tracker: ResourceTracker, quality: GraphicsQuality) {
    this.positions = new Float32Array(this.maxFlakes * 3);
    this.phases = new Float32Array(this.maxFlakes);
    this.fallSpeeds = new Float32Array(this.maxFlakes);

    for (let i = 0; i < this.maxFlakes; i++) {
      this.positions[i * 3] = (Math.random() * 2 - 1) * 26;
      this.positions[i * 3 + 1] = Math.random() * 17;
      this.positions[i * 3 + 2] = (Math.random() * 2 - 1) * 26;
      this.phases[i] = Math.random() * Math.PI * 2;
      this.fallSpeeds[i] = 1.65 + Math.random() * 1.15;
    }

    const geo = tracker.trackGeometry(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    const flakeTex = tracker.trackTexture(createSnowflakeTexture());
    this.material = tracker.trackMaterial(
      new THREE.PointsMaterial({
        map: flakeTex,
        color: 0xf4f9ff,
        size: 0.42,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.setQuality(quality);
  }

  setQuality(quality: GraphicsQuality): void {
    this.activeFlakes = SNOW_FLAKES_BY_QUALITY[quality];
    this.points.geometry.setDrawRange(0, this.activeFlakes);
  }

  update(
    dt: number,
    elapsed: number,
    snowRate: number,
    isOutdoor: boolean,
    playerX: number,
    playerY: number,
    playerZ: number,
    wind: WindSystem
  ): void {
    if (!isOutdoor || snowRate <= 0.02) {
      this.points.visible = false;
      return;
    }

    this.points.visible = true;
    this.material.opacity = THREE.MathUtils.clamp(0.28 + snowRate * 0.62, 0, 0.9);

    const drawCount = Math.max(18, Math.floor(this.activeFlakes * (0.35 + snowRate * 0.65)));
    this.points.geometry.setDrawRange(0, drawCount);

    const minY = playerY - 0.8;
    const maxY = playerY + 16.5;
    const halfSpan = 24;
    const windX = wind.dirX * wind.strength * 1.4;
    const windZ = wind.dirZ * wind.strength * 1.4;

    for (let i = 0; i < drawCount; i++) {
      const idx = i * 3;
      const ph = this.phases[i];
      const swirlX = Math.sin(elapsed * 1.35 + ph) * 0.72;
      const swirlZ = Math.cos(elapsed * 1.15 + ph * 1.3) * 0.72;

      let x = this.positions[idx] + (windX + swirlX) * dt;
      let y = this.positions[idx + 1] - this.fallSpeeds[i] * dt;
      let z = this.positions[idx + 2] + (windZ + swirlZ) * dt;

      if (y < minY) {
        y = maxY;
        x = playerX + (Math.random() * 2 - 1) * halfSpan;
        z = playerZ + (Math.random() * 2 - 1) * halfSpan;
      }
      if (x - playerX > halfSpan) x -= halfSpan * 2;
      else if (x - playerX < -halfSpan) x += halfSpan * 2;
      if (z - playerZ > halfSpan) z -= halfSpan * 2;
      else if (z - playerZ < -halfSpan) z += halfSpan * 2;

      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
    }

    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
