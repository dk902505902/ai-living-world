import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';

export interface OutdoorTextureBundle {
  meadowGrass: THREE.Texture | null;
  cobblestone: THREE.Texture | null;
  cobblestoneBump: THREE.Texture | null;
  cobblestoneRoughness: THREE.Texture | null;
  flagstone: THREE.Texture | null;
  plasterTimber: THREE.Texture | null;
  plasterTimberBump: THREE.Texture | null;
  stoneMasonry: THREE.Texture | null;
  stoneMasonryBump: THREE.Texture | null;
  roofShingle: THREE.Texture | null;
  roofShingleBump: THREE.Texture | null;
  woodPlank: THREE.Texture | null;
  woodPlankBump: THREE.Texture | null;
  awningRedCream: THREE.Texture | null;
  awningSlateCream: THREE.Texture | null;
  windowGlass: THREE.Texture | null;
  lampGlowPool: THREE.Texture | null;
  wheatField: THREE.Texture | null;
  dirtCartPath: THREE.Texture | null;
  hayStraw: THREE.Texture | null;
  smokePuff: THREE.Texture | null;
}

function createDeterministicRand(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  tracker: ResourceTracker,
  wrap = true,
  isDataMap = false
): THREE.CanvasTexture {
  const tex = tracker.trackTexture(new THREE.CanvasTexture(canvas));
  tex.colorSpace = isDataMap ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (wrap) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 6;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates paired stylized PBR procedural textures (albedo + bump + roughness maps) in-memory
 * for offline PWA builds. Crafted for a chunky, sculpted storybook twilight diorama aesthetic:
 * - Rounded mossy cobblestone with deep mortar crevices & glossy worn stone domes
 * - Chunky beveled ashlar stone masonry with mossy joints & strong bump depth
 * - Thick curved terracotta barrel roof tiles with bold overlapping ridge relief
 * - Cozy stone-and-timber shopfront plaster & honey-oak planks
 * - Diamond-mullion glowing tavern windows, crisp woven striped awnings, and golden lamp light pools
 * Gracefully returns nulls in headless Node environments where `document` is absent.
 */
export function createOutdoorTextures(
  tracker: ResourceTracker,
  size = 512
): OutdoorTextureBundle {
  if (typeof document === 'undefined') {
    return {
      meadowGrass: null,
      cobblestone: null,
      cobblestoneBump: null,
      cobblestoneRoughness: null,
      flagstone: null,
      plasterTimber: null,
      plasterTimberBump: null,
      stoneMasonry: null,
      stoneMasonryBump: null,
      roofShingle: null,
      roofShingleBump: null,
      woodPlank: null,
      woodPlankBump: null,
      awningRedCream: null,
      awningSlateCream: null,
      windowGlass: null,
      lampGlowPool: null,
      wheatField: null,
      dirtCartPath: null,
      hayStraw: null,
      smokePuff: null,
    };
  }

  const cobble = buildCobblestoneSet(size, tracker);
  const stone = buildStoneMasonrySet(size, tracker);
  const roof = buildRoofShingleSet(size, tracker);
  const plaster = buildPlasterTimberSet(size, tracker);
  const wood = buildWoodPlankSet(Math.min(size, 512), tracker);

  return {
    meadowGrass: buildMeadowGrassTexture(size, tracker),
    cobblestone: cobble.albedo,
    cobblestoneBump: cobble.bump,
    cobblestoneRoughness: cobble.roughness,
    flagstone: buildFlagstonePromenadeTexture(size, tracker),
    plasterTimber: plaster.albedo,
    plasterTimberBump: plaster.bump,
    stoneMasonry: stone.albedo,
    stoneMasonryBump: stone.bump,
    roofShingle: roof.albedo,
    roofShingleBump: roof.bump,
    woodPlank: wood.albedo,
    woodPlankBump: wood.bump,
    awningRedCream: buildStripedAwningTexture(256, '#b8322c', '#f5ebd6', tracker),
    awningSlateCream: buildStripedAwningTexture(256, '#3c4a46', '#f2ead9', tracker),
    windowGlass: buildWarmWindowTexture(256, tracker),
    lampGlowPool: buildLampGlowPoolTexture(256, tracker),
    wheatField: buildWheatFieldTexture(256, tracker),
    dirtCartPath: buildDirtCartPathTexture(256, tracker),
    hayStraw: buildHayStrawTexture(256, tracker),
    smokePuff: buildSmokePuffTexture(128, tracker),
  };
}

function buildMeadowGrassTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createDeterministicRand(4127);

  ctx.fillStyle = '#3c6e32';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = (size / 256) * (10 + rand() * 28);
    const shade = rand();
    ctx.fillStyle =
      shade < 0.35
        ? 'rgba(38, 78, 32, 0.34)'
        : shade < 0.72
          ? 'rgba(84, 138, 52, 0.28)'
          : 'rgba(132, 168, 66, 0.20)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = (size / 256) * (4 + rand() * 8);
    const tilt = (rand() - 0.5) * 4;
    ctx.strokeStyle =
      rand() > 0.45 ? 'rgba(138, 186, 78, 0.48)' : 'rgba(30, 58, 24, 0.44)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tilt, y - len);
    ctx.stroke();
  }

  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const p = rand();
    ctx.fillStyle =
      p < 0.45
        ? 'rgba(253, 224, 130, 0.7)'
        : p < 0.78
          ? 'rgba(255, 148, 178, 0.6)'
          : 'rgba(255, 251, 235, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 18, 18, tracker);
}

/**
 * Paired stylized hand-laid cobblestone PBR set (albedo + bump + roughness).
 * Rounded warm sandstone, dove-grey, and cream-ochre cobbles with dark earth mortar seams,
 * mossy tufts, fallen golden leaves, glossy worn stone tops, and deep sculpted bump relief.
 */
function buildCobblestoneSet(
  size: number,
  tracker: ResourceTracker
): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cAlbedo.width = cBump.width = cRough.width = size;
  cAlbedo.height = cBump.height = cRough.height = size;

  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const rand = createDeterministicRand(7823);

  // Deep recessed mortar bed
  ctxA.fillStyle = '#2d2b3a';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#0e0e0e';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#f2f2f2'; // Mortar is matte (high roughness ~0.95)
  ctxR.fillRect(0, 0, size, size);

  const rows = 9;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8 + (r % 2);
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.48);

    for (let c = -1; c <= cols; c++) {
      const jitterX = (rand() - 0.5) * (colW * 0.16);
      const jitterY = (rand() - 0.5) * (rowH * 0.14);
      const sx = c * colW + offset + jitterX;
      const sy = r * rowH + jitterY;
      const pad = Math.max(3, size * 0.008);
      const w = colW - pad * 2;
      const h = rowH - pad * 2;
      const radius = Math.min(w, h) * 0.34;

      // Cozy golden-hour palette: sun-baked sandstone, warm dove-grey, soft cream-ochre
      const palette = rand();
      let cr = 162;
      let cg = 152;
      let cb = 140;
      if (palette < 0.34) {
        // Sun-baked sandstone cobble
        cr = 184 + Math.floor(rand() * 22);
        cg = 158 + Math.floor(rand() * 20);
        cb = 136 + Math.floor(rand() * 18);
      } else if (palette < 0.68) {
        // Warm dove-grey slate cobble
        cr = 148 + Math.floor(rand() * 22);
        cg = 144 + Math.floor(rand() * 20);
        cb = 136 + Math.floor(rand() * 18);
      } else {
        // Cream-ochre accent cobble
        cr = 194 + Math.floor(rand() * 20);
        cg = 172 + Math.floor(rand() * 18);
        cb = 144 + Math.floor(rand() * 16);
      }

      const cx = sx + pad + w * 0.5;
      const cy = sy + pad + h * 0.5;
      const gradA = ctxA.createRadialGradient(
        cx - w * 0.12,
        cy - h * 0.14,
        w * 0.06,
        cx,
        cy,
        Math.max(w, h) * 0.68
      );
      gradA.addColorStop(
        0,
        `rgb(${Math.min(242, cr + 24)}, ${Math.min(236, cg + 22)}, ${Math.min(244, cb + 22)})`
      );
      gradA.addColorStop(0.68, `rgb(${cr}, ${cg}, ${cb})`);
      gradA.addColorStop(
        1,
        `rgb(${Math.max(52, cr - 52)}, ${Math.max(48, cg - 52)}, ${Math.max(62, cb - 44)})`
      );

      drawRoundedRect(ctxA, sx + pad, sy + pad, w, h, radius);
      ctxA.fillStyle = gradA;
      ctxA.fill();

      // Subtle rim highlight on upper-left of each cobble
      ctxA.strokeStyle = 'rgba(255, 242, 232, 0.24)';
      ctxA.lineWidth = 1.6;
      ctxA.stroke();

      // Sculpted dome height in bump map (bright center, smooth rolloff into dark mortar)
      const bumpPeak = 185 + Math.floor(rand() * 65);
      const gradB = ctxB.createRadialGradient(cx, cy, w * 0.08, cx, cy, Math.max(w, h) * 0.62);
      gradB.addColorStop(0, `rgb(${bumpPeak}, ${bumpPeak}, ${bumpPeak})`);
      gradB.addColorStop(0.7, `rgb(${Math.floor(bumpPeak * 0.72)}, ${Math.floor(bumpPeak * 0.72)}, ${Math.floor(bumpPeak * 0.72)})`);
      gradB.addColorStop(1, 'rgb(28, 28, 28)');
      drawRoundedRect(ctxB, sx + pad, sy + pad, w, h, radius);
      ctxB.fillStyle = gradB;
      ctxB.fill();

      // Worn satin top in roughness map (darker = smoother = catches golden streetlamp sheen!)
      const roughVal = 112 + Math.floor(rand() * 44); // ~0.44 - 0.61 roughness
      drawRoundedRect(ctxR, sx + pad + 2, sy + pad + 2, w - 4, h - 4, radius * 0.85);
      ctxR.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`;
      ctxR.fill();
    }
  }

  // Lush moss pockets in seams + warm scattered amber petals/leaves
  for (let i = 0; i < 85; i++) {
    const mx = rand() * size;
    const my = rand() * size;
    const mr = 3.5 + rand() * 7.5;
    if (rand() > 0.24) {
      ctxA.fillStyle = 'rgba(72, 122, 46, 0.36)';
      ctxA.beginPath();
      ctxA.arc(mx, my, mr, 0, Math.PI * 2);
      ctxA.fill();

      ctxR.fillStyle = 'rgba(235, 235, 235, 0.65)';
      ctxR.beginPath();
      ctxR.arc(mx, my, mr, 0, Math.PI * 2);
      ctxR.fill();
    } else {
      ctxA.fillStyle = 'rgba(236, 168, 62, 0.42)';
      ctxA.beginPath();
      ctxA.ellipse(mx, my, mr * 0.65, mr * 0.38, rand() * Math.PI, 0, Math.PI * 2);
      ctxA.fill();
    }
  }

  return {
    albedo: finalizeTexture(cAlbedo, 16, 16, tracker, true, false),
    bump: finalizeTexture(cBump, 16, 16, tracker, true, true),
    roughness: finalizeTexture(cRough, 16, 16, tracker, true, true),
  };
}

/**
 * Warm travertine/sandstone flagstones for Town Hall plaza & garden inlays.
 */
function buildFlagstonePromenadeTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createDeterministicRand(9137);

  ctx.fillStyle = '#3d3744';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 3 : 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.35);

    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const pad = 4;
      const w = colW - pad * 2;
      const h = rowH - pad * 2;

      const baseR = 192 + Math.floor((rand() - 0.4) * 26);
      const baseG = 176 + Math.floor((rand() - 0.4) * 24);
      const baseB = 166 + Math.floor((rand() - 0.4) * 22);

      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(
        0,
        `rgb(${Math.min(238, baseR + 14)}, ${Math.min(224, baseG + 12)}, ${Math.min(216, baseB + 12)})`
      );
      grad.addColorStop(
        1,
        `rgb(${Math.max(122, baseR - 22)}, ${Math.max(110, baseG - 22)}, ${Math.max(112, baseB - 18)})`
      );

      drawRoundedRect(ctx, x + pad, y + pad, w, h, 8);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 246, 236, 0.28)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, x + pad + 1, y + pad + 1, w - 2, h - 2, 7);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, 3, 3, tracker);
}

/**
 * Paired chunky stylized ashlar stone block masonry (albedo + bump) for retaining walls,
 * stone steps, chimneys, arched cellar alcoves, and shop facades.
 */
function buildStoneMasonrySet(
  size: number,
  tracker: ResourceTracker
): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cAlbedo.width = cBump.width = size;
  cAlbedo.height = cBump.height = size;

  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = createDeterministicRand(6421);

  ctxA.fillStyle = '#2c2b36';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#121212';
  ctxB.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);

    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const pad = Math.max(4, size * 0.009);
      const w = colW - pad * 2;
      const h = rowH - pad * 2;

      const tone = 148 + Math.floor(rand() * 40);
      const warm = Math.floor((rand() - 0.42) * 22);
      const cool = Math.floor((rand() - 0.35) * 18);

      const gradA = ctxA.createLinearGradient(x, y, x, y + rowH);
      gradA.addColorStop(
        0,
        `rgb(${Math.min(235, tone + warm + 18)}, ${Math.min(230, tone + 14)}, ${Math.min(240, tone + cool + 20)})`
      );
      gradA.addColorStop(
        1,
        `rgb(${Math.max(70, tone + warm - 26)}, ${Math.max(68, tone - 28)}, ${Math.max(78, tone + cool - 20)})`
      );

      drawRoundedRect(ctxA, x + pad, y + pad, w, h, 7);
      ctxA.fillStyle = gradA;
      ctxA.fill();

      // Chiseled upper bevel highlight
      ctxA.strokeStyle = 'rgba(255, 248, 240, 0.28)';
      ctxA.lineWidth = 2;
      ctxA.stroke();

      // Strong protruding stone block in bump map
      const bVal = 190 + Math.floor(rand() * 55);
      drawRoundedRect(ctxB, x + pad, y + pad, w, h, 7);
      ctxB.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      ctxB.fill();

      // Inner chiseled flat face
      drawRoundedRect(ctxB, x + pad + 4, y + pad + 4, w - 8, h - 8, 4);
      ctxB.fillStyle = `rgb(${Math.min(255, bVal + 18)}, ${Math.min(255, bVal + 18)}, ${Math.min(255, bVal + 18)})`;
      ctxB.fill();
    }
  }

  // Creeping moss tucked along upper & lower mortar seams
  for (let i = 0; i < 55; i++) {
    const mx = rand() * size;
    const my = rand() < 0.6 ? rand() * size * 0.28 : size * (0.74 + rand() * 0.26);
    const mr = 6 + rand() * 14;
    ctxA.fillStyle = rand() > 0.35 ? 'rgba(72, 126, 44, 0.44)' : 'rgba(104, 152, 52, 0.32)';
    ctxA.beginPath();
    ctxA.arc(mx, my, mr, 0, Math.PI * 2);
    ctxA.fill();
  }

  return {
    albedo: finalizeTexture(cAlbedo, 2, 2, tracker, true, false),
    bump: finalizeTexture(cBump, 2, 2, tracker, true, true),
  };
}

/**
 * Paired chunky cozy stone-and-timber shopfront plaster (albedo + bump).
 */
function buildPlasterTimberSet(
  size: number,
  tracker: ResourceTracker
): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cAlbedo.width = cBump.width = size;
  cAlbedo.height = cBump.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = createDeterministicRand(3191);

  ctxA.fillStyle = '#ddd2c4';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, size, size);

  // Hand-troweled storybook stone/stucco variation
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 20;
    ctxA.fillStyle =
      rand() > 0.5 ? 'rgba(196, 178, 162, 0.25)' : 'rgba(248, 240, 228, 0.24)';
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();

    const b = rand() > 0.5 ? 160 : 124;
    ctxB.fillStyle = `rgba(${b}, ${b}, ${b}, 0.18)`;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Chunky ashlar stone courses on lower 38% of wall
  const stoneTop = size * 0.62;
  ctxA.fillStyle = '#383642';
  ctxA.fillRect(0, stoneTop, size, size - stoneTop);
  ctxB.fillStyle = '#202020';
  ctxB.fillRect(0, stoneTop, size, size - stoneTop);

  const sRows = 3;
  const sRowH = (size - stoneTop) / sRows;
  for (let r = 0; r < sRows; r++) {
    const cols = 5;
    const colW = size / cols;
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + off + 3;
      const by = stoneTop + r * sRowH + 3;
      const bw = colW - 6;
      const bh = sRowH - 6;
      const lum = 136 + Math.floor(rand() * 34);
      drawRoundedRect(ctxA, bx, by, bw, bh, 5);
      ctxA.fillStyle = `rgb(${lum + 6}, ${lum + 2}, ${lum + 10})`;
      ctxA.fill();

      drawRoundedRect(ctxB, bx, by, bw, bh, 5);
      ctxB.fillStyle = 'rgb(210, 210, 210)';
      ctxB.fill();
    }
  }

  // Protruding rich chestnut timber half-timbering beams
  const beam = Math.max(12, Math.floor(size * 0.056));
  const drawBeam = (x: number, y: number, w: number, h: number) => {
    ctxA.fillStyle = '#4a3121';
    ctxA.fillRect(x, y, w, h);
    ctxA.strokeStyle = 'rgba(26, 15, 10, 0.5)';
    ctxA.lineWidth = 2;
    ctxA.strokeRect(x + 1, y + 1, w - 2, h - 2);

    ctxB.fillStyle = '#e8e8e8';
    ctxB.fillRect(x, y, w, h);
  };

  drawBeam(0, 0, size, beam);
  drawBeam(0, stoneTop - beam * 0.6, size, beam);
  drawBeam(0, 0, beam, stoneTop);
  drawBeam(size - beam, 0, beam, stoneTop);
  drawBeam(size * 0.5 - beam * 0.45, 0, beam * 0.9, stoneTop);

  // Diagonal timber braces
  ctxA.strokeStyle = '#4a3121';
  ctxA.lineWidth = beam * 0.65;
  ctxA.beginPath();
  ctxA.moveTo(beam, stoneTop - beam * 0.4);
  ctxA.lineTo(size * 0.5, beam);
  ctxA.moveTo(size - beam, stoneTop - beam * 0.4);
  ctxA.lineTo(size * 0.5, beam);
  ctxA.stroke();

  ctxB.strokeStyle = '#dcdcdc';
  ctxB.lineWidth = beam * 0.65;
  ctxB.beginPath();
  ctxB.moveTo(beam, stoneTop - beam * 0.4);
  ctxB.lineTo(size * 0.5, beam);
  ctxB.moveTo(size - beam, stoneTop - beam * 0.4);
  ctxB.lineTo(size * 0.5, beam);
  ctxB.stroke();

  return {
    albedo: finalizeTexture(cAlbedo, 2, 1, tracker, true, false),
    bump: finalizeTexture(cBump, 2, 1, tracker, true, true),
  };
}

/**
 * Paired chunky curved terracotta barrel roof tiles (albedo + deep bump relief).
 * Matches the bold sculpted clay tile roofs in the reference screenshot!
 */
function buildRoofShingleSet(
  size: number,
  tracker: ResourceTracker
): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cAlbedo.width = cBump.width = size;
  cAlbedo.height = cBump.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = createDeterministicRand(5519);

  ctxA.fillStyle = '#4e2c2c';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#141414';
  ctxB.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const cols = 8;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const lum = 188 + Math.floor(rand() * 44);
      const warmShift = Math.floor((rand() - 0.5) * 18);

      // Barrel-curved horizontal shading across each clay tile
      const gradX = ctxA.createLinearGradient(x + 2, y, x + colW - 2, y);
      gradX.addColorStop(0, `rgb(${Math.max(85, lum - 58)}, ${Math.max(70, lum - 62)}, ${Math.max(70, lum - 58)})`);
      gradX.addColorStop(
        0.42,
        `rgb(${Math.min(250, lum + 24 + warmShift)}, ${Math.min(242, lum + 16)}, ${Math.min(240, lum + 14)})`
      );
      gradX.addColorStop(
        1,
        `rgb(${Math.max(75, lum - 64)}, ${Math.max(64, lum - 68)}, ${Math.max(66, lum - 62)})`
      );

      drawRoundedRect(ctxA, x + 2, y + 2, colW - 4, rowH - 3, 12);
      ctxA.fillStyle = gradX;
      ctxA.fill();

      // Deep dark shadow lip along bottom edge of each shingle course
      ctxA.fillStyle = 'rgba(26, 14, 22, 0.52)';
      ctxA.fillRect(x + 2, y + rowH - 7, colW - 4, 6);

      // Cylindrical arch height profile in bump map
      const gradB = ctxB.createLinearGradient(x + 2, y, x + colW - 2, y);
      gradB.addColorStop(0, 'rgb(35, 35, 35)');
      gradB.addColorStop(0.5, 'rgb(245, 245, 245)');
      gradB.addColorStop(1, 'rgb(35, 35, 35)');
      drawRoundedRect(ctxB, x + 2, y + 2, colW - 4, rowH - 4, 12);
      ctxB.fillStyle = gradB;
      ctxB.fill();
    }
  }

  return {
    albedo: finalizeTexture(cAlbedo, 3, 2, tracker, true, false),
    bump: finalizeTexture(cBump, 3, 2, tracker, true, true),
  };
}

/**
 * Warm stylized oak/cedar plank texture with bump grain (for barrels, crates, shutters, benches).
 */
function buildWoodPlankSet(
  size: number,
  tracker: ResourceTracker
): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const cAlbedo = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cAlbedo.width = cBump.width = size;
  cAlbedo.height = cBump.height = size;
  const ctxA = cAlbedo.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = createDeterministicRand(2297);

  ctxA.fillStyle = '#3a2214';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#202020';
  ctxB.fillRect(0, 0, size, size);

  const planks = 6;
  const plankH = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const baseR = 132 + Math.floor(rand() * 28);
    const baseG = 84 + Math.floor(rand() * 20);
    const baseB = 48 + Math.floor(rand() * 16);

    ctxA.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
    ctxA.fillRect(0, y + 2, size, plankH - 4);
    ctxB.fillStyle = '#d4d4d4';
    ctxB.fillRect(0, y + 2, size, plankH - 4);

    // Subtle wood grain fibers
    for (let g = 0; g < 18; g++) {
      const gy = y + 4 + rand() * (plankH - 8);
      ctxA.strokeStyle =
        rand() > 0.5 ? 'rgba(64, 34, 18, 0.25)' : 'rgba(198, 146, 94, 0.2)';
      ctxA.lineWidth = 1.5;
      ctxA.beginPath();
      ctxA.moveTo(0, gy);
      ctxA.lineTo(size, gy + (rand() - 0.5) * 4);
      ctxA.stroke();
    }
  }

  return {
    albedo: finalizeTexture(cAlbedo, 1, 1, tracker, true, false),
    bump: finalizeTexture(cBump, 1, 1, tracker, true, true),
  };
}

/**
 * Crisp striped cloth shop/market canopy awning texture (red & cream or slate-olive & cream).
 */
function buildStripedAwningTexture(
  size: number,
  stripeColorA: string,
  stripeColorB: string,
  tracker: ResourceTracker
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const stripes = 8;
  const stripeW = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeColorA : stripeColorB;
    ctx.fillRect(i * stripeW, 0, stripeW + 1, size);

    ctx.fillStyle = 'rgba(18, 16, 28, 0.16)';
    ctx.fillRect(i * stripeW, 0, 3, size);
  }

  ctx.fillStyle = 'rgba(24, 16, 24, 0.28)';
  ctx.fillRect(0, size - 16, size, 16);

  return finalizeTexture(canvas, 1, 1, tracker);
}

/**
 * Cozy blazing amber-gold diamond-mullion tavern window texture (matching the screenshot!).
 */
function buildWarmWindowTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.48,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.68
  );
  grad.addColorStop(0, '#fff9d6');
  grad.addColorStop(0.42, '#ffc954');
  grad.addColorStop(0.82, '#e87e22');
  grad.addColorStop(1, '#9c3f12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Chunky dark oak outer window frame
  ctx.strokeStyle = '#3d2415';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, size - 18, size - 18);

  // Diagonal X diamond-lattice wooden mullions (exact tavern window pattern from screenshot!)
  ctx.strokeStyle = '#4c2d1a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, size);
  ctx.moveTo(size, 0);
  ctx.lineTo(0, size);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  return finalizeTexture(canvas, 1, 1, tracker, false);
}

/**
 * Soft additive golden streetlamp & fruit-stall light pool decal for cobblestones (0 extra GPU lights).
 */
function buildLampGlowPoolTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.04,
    size * 0.5,
    size * 0.5,
    size * 0.49
  );
  grad.addColorStop(0, 'rgba(255, 224, 134, 0.92)');
  grad.addColorStop(0.32, 'rgba(255, 174, 66, 0.54)');
  grad.addColorStop(0.68, 'rgba(238, 118, 38, 0.18)');
  grad.addColorStop(1, 'rgba(220, 100, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeTexture(canvas, 1, 1, tracker, false);
}

/**
 * Golden wheat/crop field albedo: dense sunlit stalk strokes, warm golden heads and
 * dark green undergrowth, tuned to tile across rolling countryside patches.
 */
function buildWheatFieldTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createDeterministicRand(8643);

  ctx.fillStyle = '#6b6324';
  ctx.fillRect(0, 0, size, size);

  // Soft glowing crop bands (sun-scorched gold -> ripe amber)
  for (let i = 0; i < 26; i++) {
    const y = rand() * size;
    const g = ctx.createLinearGradient(0, y, 0, y + size * 0.09);
    g.addColorStop(0, 'rgba(214, 176, 68, 0.34)');
    g.addColorStop(1, 'rgba(150, 122, 42, 0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, size * 0.09);
  }

  // Individual golden stalks with lit tips
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = size * (0.055 + rand() * 0.075);
    const tilt = (rand() - 0.5) * size * 0.03;
    ctx.strokeStyle =
      rand() > 0.55
        ? 'rgba(250, 214, 116, 0.72)'
        : rand() > 0.4
          ? 'rgba(212, 168, 70, 0.62)'
          : 'rgba(134, 122, 44, 0.56)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + tilt * 0.4, y - len * 0.55, x + tilt, y - len);
    ctx.stroke();

    // Chunky wheat head
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 226, 138, 0.85)' : 'rgba(228, 186, 84, 0.8)';
    ctx.beginPath();
    ctx.ellipse(x + tilt, y - len, size * 0.007, size * 0.019, tilt * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered crimson poppies & pale daisies for vivid countryside charm
  for (let i = 0; i < 26; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const p = rand();
    ctx.fillStyle =
      p < 0.45 ? 'rgba(226, 74, 62, 0.85)' : p < 0.75 ? 'rgba(255, 250, 232, 0.8)' : 'rgba(248, 206, 96, 0.8)';
    ctx.beginPath();
    ctx.arc(x, y, 2.6 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 6, 6, tracker);
}

/**
 * Warm sun-baked dirt cart path with twin wheel ruts, trodden grass fringe and pebbles.
 */
function buildDirtCartPathTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createDeterministicRand(4771);

  ctx.fillStyle = '#c79c68';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 300; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 18;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(176, 134, 88, 0.3)' : 'rgba(230, 200, 158, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep twin wheel ruts running along the path
  for (const rx of [size * 0.3, size * 0.7]) {
    const g = ctx.createLinearGradient(rx - size * 0.06, 0, rx + size * 0.06, 0);
    g.addColorStop(0, 'rgba(150, 110, 70, 0)');
    g.addColorStop(0.5, 'rgba(132, 94, 58, 0.55)');
    g.addColorStop(1, 'rgba(150, 110, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx - size * 0.06, 0, size * 0.12, size);
  }

  // Pebbles & small stones
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.6 + rand() * 3.4;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(208, 196, 178, 0.85)' : 'rgba(120, 104, 82, 0.8)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trodden green grass creeping in from the path edges
  for (let i = 0; i < 60; i++) {
    const edge = rand() > 0.5;
    const x = edge ? rand() * size * 0.1 : size * (0.9 + rand() * 0.1);
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(96, 138, 58, 0.5)' : 'rgba(140, 170, 76, 0.4)';
    ctx.beginPath();
    ctx.arc(x, y, 3 + rand() * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 4, 4, tracker);
}

/**
 * Bright golden straw texture for haystacks & wheat sheaves.
 */
function buildHayStrawTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createDeterministicRand(6121);

  ctx.fillStyle = '#c79a3e';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 760; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = size * (0.05 + rand() * 0.14);
    const angle = (rand() - 0.5) * 0.7;
    ctx.strokeStyle =
      rand() > 0.55
        ? 'rgba(255, 226, 140, 0.8)'
        : rand() > 0.35
          ? 'rgba(214, 172, 74, 0.72)'
          : 'rgba(150, 112, 44, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(angle) * len, y - Math.cos(angle) * len);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 2, 2, tracker);
}

/**
 * Soft neutral chimney-smoke puff sprite (radial falloff, perfectly round, additive-friendly white).
 */
function buildSmokePuffTexture(size: number, tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.52,
    size * 0.02,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(255, 252, 245, 0.72)');
  grad.addColorStop(0.42, 'rgba(232, 230, 226, 0.4)');
  grad.addColorStop(0.78, 'rgba(210, 210, 214, 0.14)');
  grad.addColorStop(1, 'rgba(200, 202, 210, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeTexture(canvas, 1, 1, tracker, false);
}
