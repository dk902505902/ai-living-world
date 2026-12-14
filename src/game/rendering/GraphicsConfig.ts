export type GraphicsQuality = 'high' | 'balanced' | 'performance';

export interface GraphicsPresetConfig {
  quality: GraphicsQuality;
  label: string;
  description: string;
  maxPixelRatio: number;
  textureSize: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  maxActiveTorchLights: number;
  particleCount: number;
  fogDensity: number;
  outdoorFogMultiplier: number;
  viewDistance: number;
  antialias: boolean;
  /** Scales every instanced outdoor prop population (grass tufts, slabs, wheat, clouds). */
  propDensity: number;
  /** Animated stylized sky dome & low-poly cloud puffs. */
  stylizedSky: boolean;
  /** Rolling countryside fields, fences & windmills beyond the village walls. */
  countrysideEnabled: boolean;
}

/**
 * Mobile-first quality presets. DPR is capped at 1.5 on phones (WebView GPU/RAM safety),
 * and only ever uses a single 1024x1024 sun shadow map at Balanced / High.
 */
export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPresetConfig> = {
  high: {
    quality: 'high',
    label: 'High',
    description: 'Detailed stone textures, selective shadows, long view distance',
    maxPixelRatio: 1.5,
    textureSize: 512,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    maxActiveTorchLights: 6,
    particleCount: 140,
    fogDensity: 0.026,
    outdoorFogMultiplier: 1.0,
    viewDistance: 220,
    antialias: true,
    propDensity: 1.0,
    stylizedSky: true,
    countrysideEnabled: true,
  },
  balanced: {
    quality: 'balanced',
    label: 'Balanced',
    description: 'Optimized for 4 GB RAM phones, smooth 30+ FPS',
    maxPixelRatio: 1.35,
    textureSize: 256,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    maxActiveTorchLights: 4,
    particleCount: 80,
    fogDensity: 0.03,
    outdoorFogMultiplier: 1.15,
    viewDistance: 150,
    antialias: true,
    propDensity: 0.62,
    stylizedSky: true,
    countrysideEnabled: true,
  },
  performance: {
    quality: 'performance',
    label: 'Performance',
    description: 'Maximum FPS with shorter view distance, atmospheric fog & minimal shadows',
    maxPixelRatio: 0.9,
    textureSize: 128,
    shadowsEnabled: false,
    shadowMapSize: 256,
    maxActiveTorchLights: 2,
    particleCount: 32,
    fogDensity: 0.038,
    outdoorFogMultiplier: 2.15,
    viewDistance: 92,
    antialias: false,
    propDensity: 0.28,
    stylizedSky: true,
    countrysideEnabled: true,
  },
};

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile) return true;
  return /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(navigator.userAgent || '');
}

export function detectRecommendedQuality(): GraphicsQuality {
  if (typeof navigator === 'undefined') return 'balanced';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory;
  const cores = navigator.hardwareConcurrency || 4;
  // Start with High when possible, drop to Balanced on low-memory devices (<3GB)
  if (typeof mem === 'number' && mem <= 2) {
    return 'performance';
  }
  if ((typeof mem === 'number' && mem <= 4) && cores <= 4) {
    return 'balanced';
  }
  return 'high';
}
