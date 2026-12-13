import * as THREE from 'three';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { ResourceTracker } from '../core/ResourceTracker';

/**
 * Lightweight floating dungeon dust & rising torch ember particle cloud.
 * Adapts active drawRange to the graphics quality preset without reallocating buffers.
 */
export class AtmosphereParticles {
  readonly points: THREE.Points;
  private readonly maxCount = 180;
  private activeCount = 160;
  private readonly positions: Float32Array;
  private readonly speeds: Float32Array;
  private readonly phases: Float32Array;
  private readonly geometry: THREE.BufferGeometry;

  constructor(materials: MaterialLibrary, tracker: ResourceTracker) {
    this.positions = new Float32Array(this.maxCount * 3);
    const colors = new Float32Array(this.maxCount * 3);
    this.speeds = new Float32Array(this.maxCount);
    this.phases = new Float32Array(this.maxCount);

    const warmColor = new THREE.Color(0xff9c40);
    const coolColor = new THREE.Color(0x8fa3ff);

    for (let i = 0; i < this.maxCount; i++) {
      this.positions[i * 3] = (Math.random() - 0.5) * 32;
      this.positions[i * 3 + 1] = 0.4 + Math.random() * 4.6;
      this.positions[i * 3 + 2] = -20 + Math.random() * 39;

      this.speeds[i] = 0.16 + Math.random() * 0.36;
      this.phases[i] = Math.random() * Math.PI * 2;

      const isEmber = i % 3 !== 0;
      const c = isEmber ? warmColor : coolColor;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    this.geometry = tracker.trackGeometry(new THREE.BufferGeometry());
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setDrawRange(0, this.activeCount);

    const material = tracker.trackMaterial(
      new THREE.PointsMaterial({
        size: 0.26,
        map: materials.torchHaloTexture,
        vertexColors: true,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
  }

  setParticleCount(count: number): void {
    this.activeCount = Math.min(this.maxCount, Math.max(0, count));
    this.geometry.setDrawRange(0, this.activeCount);
  }

  update(dt: number, elapsed: number): void {
    if (this.activeCount <= 0) return;

    const attr = this.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

    for (let i = 0; i < this.activeCount; i++) {
      const idx = i * 3;
      arr[idx] += Math.sin(elapsed * 0.7 + this.phases[i]) * dt * 0.14;
      arr[idx + 1] += this.speeds[i] * dt;
      arr[idx + 2] += Math.cos(elapsed * 0.6 + this.phases[i]) * dt * 0.12;

      if (arr[idx + 1] > 5.2) {
        arr[idx + 1] = 0.35;
      }
    }
    attr.needsUpdate = true;
  }
}
