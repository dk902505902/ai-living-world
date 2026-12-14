import { GameSettings } from '../game/core/GameStateTypes';
import { detectRecommendedQuality } from '../game/rendering/GraphicsConfig';

const STORAGE_KEY = 'ai_living_world_settings_v1';

export function getDefaultGameSettings(): GameSettings {
  return {
    graphicsQuality: detectRecommendedQuality(),
    autoQualityFallback: true,
    cameraMode: 'shoulder',
    cameraDistance: 4.8,
    cameraAngleDeg: 14,
    cameraSensitivity: 1.0,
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
    const hasCameraMode = parsed.cameraMode === 'shoulder' || parsed.cameraMode === 'top';
    // Migrate older settings saved before over-the-shoulder mode so new camera activates cleanly
    const migratedCamera = hasCameraMode
      ? {
          cameraMode: parsed.cameraMode!,
          cameraDistance:
            typeof parsed.cameraDistance === 'number' && Number.isFinite(parsed.cameraDistance)
              ? parsed.cameraDistance
              : defaults.cameraDistance,
          cameraAngleDeg:
            typeof parsed.cameraAngleDeg === 'number' && Number.isFinite(parsed.cameraAngleDeg)
              ? parsed.cameraAngleDeg
              : defaults.cameraAngleDeg,
        }
      : {
          cameraMode: defaults.cameraMode,
          cameraDistance: defaults.cameraDistance,
          cameraAngleDeg: defaults.cameraAngleDeg,
        };
    const sensitivity =
      typeof parsed.cameraSensitivity === 'number' && Number.isFinite(parsed.cameraSensitivity)
        ? Math.max(0.3, Math.min(2.5, parsed.cameraSensitivity))
        : defaults.cameraSensitivity;
    return {
      ...defaults,
      ...parsed,
      ...migratedCamera,
      cameraSensitivity: sensitivity,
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
