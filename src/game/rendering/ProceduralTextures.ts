import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a grayscale heightmap canvas into a tangent-space normal map CanvasTexture.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;

      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Generates weathered medieval dungeon stone wall masonry textures (albedo, normal, roughness).
 */
export function createStoneWallTextures(size: number, anisotropy: number): PBRTextureSet {
  const rand = seededRandom(4207);

  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  // Dark mortar base
  aCtx.fillStyle = '#1b1d28';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#141414';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e6e6e6';
  rCtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  const mortar = Math.max(2, Math.round(size * 0.016));

  for (let row = 0; row < rows; row++) {
    const cols = row % 2 === 0 ? 4 : 3;
    const offset = row % 2 === 0 ? 0 : (size / cols) * 0.45;
    const colW = size / cols;

    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = row * rowH;
      const bw = colW - mortar;
      const bh = rowH - mortar;

      // Cool slate stone with subtle warm ochre/mineral variation
      const baseLum = 62 + Math.floor(rand() * 34);
      const rShift = Math.floor((rand() - 0.45) * 14);
      const bShift = Math.floor(6 + rand() * 14);
      const rCol = Math.max(28, Math.min(130, baseLum + rShift));
      const gCol = Math.max(30, Math.min(132, baseLum + Math.floor(rShift * 0.4)));
      const bCol = Math.max(38, Math.min(150, baseLum + bShift));

      const grad = aCtx.createLinearGradient(x, y, x, y + bh);
      grad.addColorStop(0, `rgb(${rCol + 12}, ${gCol + 12}, ${bCol + 14})`);
      grad.addColorStop(0.55, `rgb(${rCol}, ${gCol}, ${bCol})`);
      grad.addColorStop(1, `rgb(${Math.max(18, rCol - 14)}, ${Math.max(18, gCol - 14)}, ${Math.max(24, bCol - 10)})`);

      aCtx.fillStyle = grad;
      aCtx.fillRect(x + mortar * 0.5, y + mortar * 0.5, bw, bh);

      // Subtle bevel edge highlight on heightmap
      const hVal = 170 + Math.floor(rand() * 55);
      hCtx.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      hCtx.fillRect(x + mortar * 0.7, y + mortar * 0.7, bw - mortar * 0.4, bh - mortar * 0.4);

      const roughVal = 175 + Math.floor(rand() * 50);
      rCtx.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`;
      rCtx.fillRect(x + mortar * 0.5, y + mortar * 0.5, bw, bh);

      // Chiseled speckles & cracks
      const specks = Math.max(6, Math.floor(size / 24));
      for (let s = 0; s < specks; s++) {
        const sx = x + mortar + rand() * (bw - mortar);
        const sy = y + mortar + rand() * (bh - mortar);
        const sr = 1 + rand() * (size * 0.014);
        const dark = rand() > 0.45;
        aCtx.fillStyle = dark ? 'rgba(12, 14, 22, 0.25)' : 'rgba(180, 188, 212, 0.14)';
        aCtx.fillRect(sx, sy, sr, sr * 0.8);
        hCtx.fillStyle = dark ? 'rgba(60, 60, 60, 0.4)' : 'rgba(240, 240, 240, 0.35)';
        hCtx.fillRect(sx, sy, sr, sr * 0.8);
      }

      // Occasional subtle moss/damp stain along lower seam
      if (rand() > 0.76) {
        aCtx.fillStyle = 'rgba(38, 62, 56, 0.24)';
        aCtx.fillRect(x + mortar, y + bh - bh * 0.22, bw * (0.4 + rand() * 0.5), bh * 0.22);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(height, 2.2, anisotropy);

  return { map, normalMap, roughnessMap };
}

/**
 * Generates carved stone flagstone floor tile textures with damp sheen variation.
 */
export function createStoneFloorTextures(size: number, anisotropy: number): PBRTextureSet {
  const rand = seededRandom(9913);

  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  aCtx.fillStyle = '#151722';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#181818';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  const grid = 4;
  const cell = size / grid;
  const gap = Math.max(2, Math.round(size * 0.015));

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const x = gx * cell + gap * 0.5;
      const y = gy * cell + gap * 0.5;
      const w = cell - gap;
      const h = cell - gap;

      const lum = 54 + Math.floor(rand() * 26);
      const rC = lum + Math.floor((rand() - 0.5) * 10);
      const gC = lum + Math.floor((rand() - 0.4) * 10);
      const bC = lum + 12 + Math.floor(rand() * 12);

      aCtx.fillStyle = `rgb(${rC}, ${gC}, ${bC})`;
      aCtx.fillRect(x, y, w, h);

      // Subtle inner carved border
      aCtx.strokeStyle = 'rgba(165, 175, 205, 0.14)';
      aCtx.lineWidth = Math.max(1, size * 0.005);
      aCtx.strokeRect(x + gap, y + gap, w - gap * 2, h - gap * 2);

      const hVal = 185 + Math.floor(rand() * 45);
      hCtx.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      hCtx.fillRect(x + 1, y + 1, w - 2, h - 2);

      // Slightly glossy damp stone patches catch torchlight beautifully!
      const isDamp = rand() > 0.65;
      const roughVal = isDamp ? 108 + Math.floor(rand() * 35) : 168 + Math.floor(rand() * 45);
      rCtx.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`;
      rCtx.fillRect(x, y, w, h);

      // Wear scratches and pits
      const pits = Math.max(5, Math.floor(size / 28));
      for (let p = 0; p < pits; p++) {
        const px = x + rand() * w;
        const py = y + rand() * h;
        const ps = 1 + rand() * (size * 0.015);
        aCtx.fillStyle = rand() > 0.5 ? 'rgba(10, 12, 20, 0.22)' : 'rgba(185, 195, 220, 0.1)';
        aCtx.fillRect(px, py, ps, ps);
        hCtx.fillStyle = 'rgba(70, 70, 70, 0.35)';
        hCtx.fillRect(px, py, ps, ps);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(height, 1.8, anisotropy);

  return { map, normalMap, roughnessMap };
}

/**
 * Generates weathered oak wood plank & stave texture for barrels, crates, and tables.
 */
export function createWoodTextures(size: number, anisotropy: number): PBRTextureSet {
  const rand = seededRandom(7731);

  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  aCtx.fillStyle = '#3b2415';
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const staves = 8;
  const staveW = size / staves;
  for (let i = 0; i < staves; i++) {
    const x = i * staveW;
    const tone = Math.floor((rand() - 0.5) * 26);
    aCtx.fillStyle = `rgb(${84 + tone}, ${52 + Math.floor(tone * 0.6)}, ${30 + Math.floor(tone * 0.4)})`;
    aCtx.fillRect(x + 1, 0, staveW - 2, size);

    // Grain streaks
    for (let g = 0; g < 10; g++) {
      const gx = x + 2 + rand() * (staveW - 4);
      aCtx.fillStyle = rand() > 0.5 ? 'rgba(28, 14, 7, 0.25)' : 'rgba(138, 92, 56, 0.16)';
      aCtx.fillRect(gx, 0, Math.max(1, size * 0.006), size);
    }

    // Stave groove in heightmap
    hCtx.fillStyle = '#242424';
    hCtx.fillRect(x, 0, Math.max(2, size * 0.012), size);
    hCtx.fillStyle = '#d4d4d4';
    hCtx.fillRect(x + Math.max(2, size * 0.012), 0, staveW - Math.max(3, size * 0.018), size);
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(height, 1.5, anisotropy);
  return { map, normalMap, roughnessMap };
}

/**
 * Generates a soft radial glow texture for torch halos, embers, and arcane motes.
 */
export function createRadialGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.35, midHex);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft dark radial contact shadow texture for grounding characters and props.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(4, 5, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(4, 5, 12, 0.34)');
  grad.addColorStop(1, 'rgba(4, 5, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an arcane runic floor medallion texture for the Sanctum & Reliquary rooms.
 */
export function createRuneCircleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Outer glow
  const grad = ctx.createRadialGradient(c, c, 12, c, c, c);
  grad.addColorStop(0, 'rgba(99, 102, 241, 0.35)');
  grad.addColorStop(0.65, 'rgba(79, 70, 229, 0.16)');
  grad.addColorStop(1, 'rgba(79, 70, 229, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(147, 197, 253, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  // Octagram star geometry
  ctx.strokeStyle = 'rgba(165, 180, 252, 0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2;
    const a2 = ((i + 3) / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a1) * c * 0.68, c + Math.sin(a1) * c * 0.68);
    ctx.lineTo(c + Math.cos(a2) * c * 0.68, c + Math.sin(a2) * c * 0.68);
    ctx.stroke();
  }

  // Runic tick marks around ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * c * 0.72, c + Math.sin(a) * c * 0.72);
    ctx.lineTo(c + Math.cos(a) * c * 0.82, c + Math.sin(a) * c * 0.82);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
