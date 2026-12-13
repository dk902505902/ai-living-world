export type WeatherType = 'sunny' | 'cloudy' | 'rain' | 'thunderstorm' | 'snow' | 'frozen';

export interface WeatherProfile {
  type: WeatherType;
  label: string;
  description: string;
  cloudCover: number; // 0..1
  rainRate: number; // 0..1
  snowRate: number; // 0..1
  windStrength: number; // 0..1
  sunMultiplier: number; // 0..1
  fogMultiplier: number; // 1..3.2
  wetness: number; // 0..1
  snowCoverage: number; // 0..1
  frozenFactor: number; // 0..1
  skyTintHex: number;
  skyTintWeight: number; // 0..1
}

export interface WeatherSnapshot {
  current: WeatherType;
  target: WeatherType;
  transitionProgress: number;
  label: string;
  description: string;
  intensity: number; // 0..1
  windStrength: number;
  wetness: number;
  snowCoverage: number;
  frozenFactor: number;
  cloudCover: number;
  lightningFlash: number;
  autoCycleEnabled: boolean;
}

export const WEATHER_PROFILES: Record<WeatherType, WeatherProfile> = {
  sunny: {
    type: 'sunny',
    label: 'Sunny',
    description: 'Clear sky with warm natural sunlight and crisp visibility.',
    cloudCover: 0.08,
    rainRate: 0,
    snowRate: 0,
    windStrength: 0.16,
    sunMultiplier: 1.0,
    fogMultiplier: 1.0,
    wetness: 0,
    snowCoverage: 0,
    frozenFactor: 0,
    skyTintHex: 0x8ec3e8,
    skyTintWeight: 0,
  },
  cloudy: {
    type: 'cloudy',
    label: 'Cloudy',
    description: 'Overcast clouds drifting overhead with softer cooler light.',
    cloudCover: 0.72,
    rainRate: 0,
    snowRate: 0,
    windStrength: 0.34,
    sunMultiplier: 0.56,
    fogMultiplier: 1.32,
    wetness: 0.08,
    snowCoverage: 0,
    frozenFactor: 0,
    skyTintHex: 0x8998aa,
    skyTintWeight: 0.55,
  },
  rain: {
    type: 'rain',
    label: 'Rain',
    description: 'Steady rainfall darkening the sky, dampening stone and soil.',
    cloudCover: 0.88,
    rainRate: 0.68,
    snowRate: 0,
    windStrength: 0.54,
    sunMultiplier: 0.36,
    fogMultiplier: 1.9,
    wetness: 0.85,
    snowCoverage: 0,
    frozenFactor: 0,
    skyTintHex: 0x526478,
    skyTintWeight: 0.72,
  },
  thunderstorm: {
    type: 'thunderstorm',
    label: 'Thunderstorm',
    description: 'Heavy driving rain, dark storm clouds, wind gusts, lightning and thunder.',
    cloudCover: 0.98,
    rainRate: 1.0,
    snowRate: 0,
    windStrength: 0.95,
    sunMultiplier: 0.22,
    fogMultiplier: 2.45,
    wetness: 1.0,
    snowCoverage: 0,
    frozenFactor: 0,
    skyTintHex: 0x2e3b4f,
    skyTintWeight: 0.84,
  },
  snow: {
    type: 'snow',
    label: 'Snow',
    description: 'Quiet swirling snowfall dusting trees, stone, and pathways in white.',
    cloudCover: 0.78,
    rainRate: 0,
    snowRate: 0.85,
    windStrength: 0.38,
    sunMultiplier: 0.54,
    fogMultiplier: 2.05,
    wetness: 0.15,
    snowCoverage: 0.82,
    frozenFactor: 0.3,
    skyTintHex: 0xbfd0e0,
    skyTintWeight: 0.64,
  },
  frozen: {
    type: 'frozen',
    label: 'Frozen',
    description: 'Crisp freezing air with frosted foliage, cold blue light, and frozen water.',
    cloudCover: 0.42,
    rainRate: 0,
    snowRate: 0.22,
    windStrength: 0.28,
    sunMultiplier: 0.76,
    fogMultiplier: 1.65,
    wetness: 0,
    snowCoverage: 0.92,
    frozenFactor: 1.0,
    skyTintHex: 0x9ec4e8,
    skyTintWeight: 0.52,
  },
};

export const ALL_WEATHER_TYPES: WeatherType[] = [
  'sunny',
  'cloudy',
  'rain',
  'thunderstorm',
  'snow',
  'frozen',
];
