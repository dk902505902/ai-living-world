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
  antialias: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPresetConfig> = {
  high: {
    quality: 'high',
    label: 'High',
    description: 'Detailed stone textures, selective shadows, rich torchlight',
    maxPixelRatio: 1.75,
    textureSize: 512,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    maxActiveTorchLights: 6,
    particleCount: 160,
    fogDensity: 0.028,
    antialias: true,
  },
  balanced: {
    quality: 'balanced',
    label: 'Balanced',
    description: 'Optimized for 4 GB RAM phones, smooth 30+ FPS',
    maxPixelRatio: 1.25,
    textureSize: 256,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    maxActiveTorchLights: 4,
    particleCount: 80,
    fogDensity: 0.03,
    antialias: true,
  },
  performance: {
    quality: 'performance',
    label: 'Performance',
    description: 'Maximum stability, reduced resolution & minimal shadows',
    maxPixelRatio: 0.9,
    textureSize: 128,
    shadowsEnabled: false,
    shadowMapSize: 256,
    maxActiveTorchLights: 2,
    particleCount: 32,
    fogDensity: 0.032,
    antialias: false,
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
