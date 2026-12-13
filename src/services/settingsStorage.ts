import { GameSettings } from '../game/core/GameStateTypes';
import { detectRecommendedQuality } from '../game/rendering/GraphicsConfig';

const STORAGE_KEY = 'ai_living_world_settings_v1';

export function getDefaultGameSettings(): GameSettings {
  return {
    graphicsQuality: detectRecommendedQuality(),
    autoQualityFallback: true,
    cameraDistance: 12.6,
    cameraAngleDeg: 48,
    soundEnabled: true,
    soundVolume: 0.45,
    joystickSize: 'standard',
    showPerformanceStats: false,
  };
}

export function loadGameSettings(): GameSettings {
  const defaults = getDefaultGameSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...defaults,
      ...parsed,
    };
  } catch {
    return defaults;
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}
