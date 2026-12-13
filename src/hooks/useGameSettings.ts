import { useCallback, useState } from 'react';
import { GameSettings } from '../game/core/GameStateTypes';
import {
  getDefaultGameSettings,
  loadGameSettings,
  saveGameSettings,
} from '../services/settingsStorage';

export function useGameSettings() {
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveGameSettings(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    const defaults = getDefaultGameSettings();
    saveGameSettings(defaults);
    setSettings(defaults);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}
