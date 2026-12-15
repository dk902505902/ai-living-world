import * as THREE from 'three';

let cachedClothBump: THREE.CanvasTexture | null = null;
let cachedLeatherBump: THREE.CanvasTexture | null = null;

/**
 * Tiny 128x128 procedural cloth weave bump map (shared across all characters).
 */
export function getClothBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedClothBump) return cachedClothBump;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, 0, 1, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedClothBump = tex;
  return tex;
}

/**
 * Tiny 128x128 procedural leather grain bump map (shared across boots/belts/straps).
 */
export function getLeatherBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedLeatherBump) return cachedLeatherBump;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#7e7e7e';
  ctx.fillRect(0, 0, size, size);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedLeatherBump = tex;
  return tex;
}
