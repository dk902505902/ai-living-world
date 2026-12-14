import React, { useState } from 'react';
import {
  Bot,
  CloudRain,
  RotateCcw,
  Sliders,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CAMERA_PRESETS } from '../../game/camera/CameraController';
import { GameSettings, JoystickSize } from '../../game/core/GameStateTypes';
import { PerformanceMetrics } from '../../game/core/PerformanceMonitor';
import { AICitizensSettings } from '../../game/future-ai/components/AICitizensSettings';
import { AIProviderSettings } from '../../game/future-ai/components/AIProviderSettings';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../game/rendering/GraphicsConfig';
import { WorldClockSnapshot } from '../../game/world/time/WorldClock';
import { WeatherSnapshot, WeatherType } from '../../game/world/weather/WeatherTypes';
import { PWAInstallButton } from './PWAInstallButton';

export type SettingsTab = 'game' | 'ai' | 'citizens';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  settings: GameSettings;
  metrics: PerformanceMetrics | null;
  worldClock?: WorldClockSnapshot;
  worldWeather?: WeatherSnapshot;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onReset: () => void;
  onSetWorldTimeHours?: (hours: number) => void;
  onSetWorldTimeScale?: (scale: number) => void;
  onSetWeather?: (weather: WeatherType, instant?: boolean) => void;
  onSetWeatherAutoCycle?: (enabled: boolean) => void;
  onAllAIDataCleared?: () => void;
  onClose: () => void;
}

const QUALITY_ORDER: GraphicsQuality[] = ['high', 'balanced', 'performance'];
const JOYSTICK_SIZES: Array<{ value: JoystickSize; label: string }> = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'large', label: 'Large' },
];

const TIME_PRESETS: Array<{ label: string; hours: number }> = [
  { label: 'Sunrise', hours: 6.0 },
  { label: 'Morning', hours: 9.5 },
  { label: 'Noon', hours: 12.5 },
  { label: 'Sunset', hours: 18.2 },
  { label: 'Night', hours: 23.0 },
];

const TIME_SCALES: Array<{ label: string; scale: number }> = [
  { label: '1x (24m)', scale: 1 },
  { label: '6x', scale: 6 },
  { label: '24x', scale: 24 },
];

const WEATHER_OPTIONS: Array<{ type: WeatherType; label: string }> = [
  { type: 'sunny', label: 'Sunny' },
  { type: 'cloudy', label: 'Cloudy' },
  { type: 'rain', label: 'Rain' },
  { type: 'thunderstorm', label: 'Thunderstorm' },
  { type: 'snow', label: 'Snow' },
  { type: 'frozen', label: 'Frozen' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'game',
  settings,
  metrics,
  worldClock,
  worldWeather,
  onUpdate,
  onReset,
  onSetWorldTimeHours,
  onSetWorldTimeScale,
  onSetWeather,
  onSetWeatherAutoCycle,
  onAllAIDataCleared,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  React.useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const activePreset = GRAPHICS_PRESETS[settings.graphicsQuality];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-heading"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-xl bg-[#0e1120] border border-amber-200/25 shadow-2xl overflow-hidden">
        {/* Header with compact Game / AI Settings / AI Citizens switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
            <h2
              id="settings-heading"
              className="font-display text-base sm:text-lg font-semibold tracking-wide text-amber-100 whitespace-nowrap"
            >
              Settings
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#151a2f] border border-white/10 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('game')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'game'
                  ? 'bg-amber-500 text-[#0b0d17]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Game
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTab === 'ai'
                  ? 'bg-cyan-400 text-[#0b0d17]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Providers</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('citizens')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTab === 'citizens'
                  ? 'bg-amber-400 text-[#0b0d17]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>AI Citizens</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-11 w-11 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-6">
          {activeTab === 'ai' ? (
            <AIProviderSettings onAllAIDataCleared={onAllAIDataCleared} />
          ) : activeTab === 'citizens' ? (
            <AICitizensSettings onOpenProvidersTab={() => setActiveTab('ai')} />
          ) : (
            <>
              {/* Graphics Section */}
              <section className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-amber-100">Adaptive Graphics</h3>
                  <span className="text-xs text-slate-400">4 GB RAM Mobile Ready</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {QUALITY_ORDER.map((q) => {
                    const preset = GRAPHICS_PRESETS[q];
                    const selected = settings.graphicsQuality === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onUpdate({ graphicsQuality: q })}
                        className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                          selected
                            ? 'bg-amber-500 text-[#0b0d17] border-amber-300'
                            : 'bg-[#151a2f] text-slate-200 border-white/10 hover:border-amber-300/40'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{activePreset.description}</p>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer min-h-[44px]">
                  <div>
                    <div className="text-sm text-slate-200">Automatic Performance Fallback</div>
                    <div className="text-xs text-slate-400">
                      Step down preset if frame rate drops below 24 FPS
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoQualityFallback}
                    onChange={(e) => onUpdate({ autoQualityFallback: e.target.checked })}
                    className="h-5 w-5 accent-amber-500 cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer min-h-[44px]">
                  <div>
                    <div className="text-sm text-slate-200">Show Performance Overlay</div>
                    <div className="text-xs text-slate-400">
                      Display live FPS, draw calls, and memory on HUD
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showPerformanceStats}
                    onChange={(e) => onUpdate({ showPerformanceStats: e.target.checked })}
                    className="h-5 w-5 accent-amber-500 cursor-pointer shrink-0"
                  />
                </label>

                {metrics && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-400 font-mono-num">
                    <span>{metrics.fps} FPS</span>
                    <span aria-hidden="true">·</span>
                    <span>{metrics.drawCalls} calls</span>
                    <span aria-hidden="true">·</span>
                    <span>{metrics.triangles.toLocaleString()} tris</span>
                    {metrics.memoryMB !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{metrics.memoryMB} MB heap</span>
                      </>
                    )}
                  </div>
                )}
              </section>

              <hr className="border-white/10" />

              {/* World Time & Weather Test Controls (Phase 3B + 3C) */}
              {(onSetWorldTimeHours || onSetWeather) && (
                <>
                  <section className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-amber-100 flex items-center gap-1.5">
                        <Sun className="w-4 h-4 text-amber-400" />
                        <span>Day/Night &amp; Weather Controls</span>
                      </h3>
                      {worldClock && worldWeather && (
                        <span className="font-mono-num text-xs text-sky-300">
                          Day {worldClock.dayCount} · {worldClock.formattedTime} ·{' '}
                          {worldWeather.label}
                        </span>
                      )}
                    </div>

                    {onSetWorldTimeHours && (
                      <div className="space-y-2">
                        <div className="text-xs text-slate-300">Jump Time of Day</div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {TIME_PRESETS.map((tp) => (
                            <button
                              key={tp.label}
                              type="button"
                              onClick={() => onSetWorldTimeHours(tp.hours)}
                              className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[#151a2f] hover:border-amber-300/50 border border-white/10 text-xs text-slate-200 font-medium"
                            >
                              {tp.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {onSetWorldTimeScale && worldClock && (
                      <div className="space-y-2">
                        <div className="text-xs text-slate-300">Day/Night Speed</div>
                        <div className="grid grid-cols-3 gap-2">
                          {TIME_SCALES.map((ts) => (
                            <button
                              key={ts.label}
                              type="button"
                              onClick={() => onSetWorldTimeScale(ts.scale)}
                              className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold border ${
                                worldClock.timeScale === ts.scale
                                  ? 'bg-amber-500 text-[#0b0d17] border-amber-300'
                                  : 'bg-[#151a2f] text-slate-200 border-white/10'
                              }`}
                            >
                              {ts.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {onSetWeather && worldWeather && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-300 flex items-center gap-1.5">
                            <CloudRain className="w-3.5 h-3.5 text-sky-300" />
                            <span>Test Weather State</span>
                          </span>
                          {onSetWeatherAutoCycle && (
                            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={worldWeather.autoCycleEnabled}
                                onChange={(e) => onSetWeatherAutoCycle(e.target.checked)}
                                className="h-4 w-4 accent-sky-400"
                              />
                              <span>Auto Cycle</span>
                            </label>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {WEATHER_OPTIONS.map((w) => (
                            <button
                              key={w.type}
                              type="button"
                              onClick={() => onSetWeather(w.type, false)}
                              className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-medium border ${
                                worldWeather.current === w.type
                                  ? 'bg-sky-500 text-[#0b0d17] border-sky-300 font-semibold'
                                  : 'bg-[#151a2f] text-slate-200 border-white/10 hover:border-sky-300/40'
                              }`}
                            >
                              {w.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  <hr className="border-white/10" />
                </>
              )}

              {/* Camera Section */}
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-amber-100">Third-Person Camera</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const nextTop = settings.cameraMode !== 'top';
                      const preset = nextTop
                        ? CAMERA_PRESETS[CAMERA_PRESETS.length - 1]
                        : CAMERA_PRESETS[0];
                      onUpdate({
                        cameraMode: nextTop ? 'top' : 'shoulder',
                        cameraDistance: preset.distance,
                        cameraAngleDeg: preset.angleDeg,
                      });
                    }}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      settings.cameraMode === 'top'
                        ? 'bg-amber-500 text-[#0b0d17] border-amber-300'
                        : 'bg-[#151a2f] text-amber-200 border-amber-300/40 hover:border-amber-300/75'
                    }`}
                  >
                    {settings.cameraMode === 'top'
                      ? 'Switch to Over-the-Shoulder'
                      : 'Switch to Classic Top View'}
                  </button>
                </div>

                {/* Camera Angle Presets (Free Fire, GTA Close, GTA Wide, Classic Top) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CAMERA_PRESETS.map((preset) => {
                    const isSelected =
                      (preset.isOverTheShoulder
                        ? settings.cameraMode === 'shoulder'
                        : settings.cameraMode === 'top') &&
                      Math.abs(settings.cameraDistance - preset.distance) < 0.7;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onUpdate({
                            cameraMode: preset.isOverTheShoulder ? 'shoulder' : 'top',
                            cameraDistance: preset.distance,
                            cameraAngleDeg: preset.angleDeg,
                          })
                        }
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'bg-amber-500 text-[#0b0d17] border-amber-300'
                            : 'bg-[#151a2f] text-slate-200 border-white/10 hover:border-amber-300/45'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Look Sensitivity Slider */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Swipe Look Sensitivity</span>
                    <span className="font-mono-num text-amber-300">
                      {settings.cameraSensitivity.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={settings.cameraSensitivity}
                    onChange={(e) => onUpdate({ cameraSensitivity: Number(e.target.value) })}
                    className="fantasy-slider w-full"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Camera Distance</span>
                    <span className="font-mono-num text-amber-300">
                      {settings.cameraDistance.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3.0}
                    max={16.0}
                    step={0.2}
                    value={settings.cameraDistance}
                    onChange={(e) => {
                      const dist = Number(e.target.value);
                      onUpdate({
                        cameraDistance: dist,
                        cameraMode: dist >= 10.5 ? 'top' : 'shoulder',
                      });
                    }}
                    className="fantasy-slider w-full"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Camera Pitch Angle</span>
                    <span className="font-mono-num text-amber-300">
                      {Math.round(settings.cameraAngleDeg)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={60}
                    step={1}
                    value={settings.cameraAngleDeg}
                    onChange={(e) => onUpdate({ cameraAngleDeg: Number(e.target.value) })}
                    className="fantasy-slider w-full"
                  />
                </div>
              </section>

              <hr className="border-white/10" />

              {/* Touch & Audio Section */}
              <section className="space-y-4">
                <h3 className="text-sm font-semibold text-amber-100">Controls &amp; Audio</h3>

                <div className="space-y-2">
                  <div className="text-xs text-slate-300">Virtual Joystick Size</div>
                  <div className="grid grid-cols-3 gap-2">
                    {JOYSTICK_SIZES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdate({ joystickSize: opt.value })}
                        className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                          settings.joystickSize === opt.value
                            ? 'bg-indigo-600 text-white border-indigo-400'
                            : 'bg-[#151a2f] text-slate-200 border-white/10 hover:border-indigo-400/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
                    aria-label={settings.soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
                    className="h-11 w-11 rounded-lg bg-[#151a2f] border border-white/10 flex items-center justify-center text-amber-200 shrink-0"
                  >
                    {settings.soundEnabled ? (
                      <Volume2 className="w-5 h-5" />
                    ) : (
                      <VolumeX className="w-5 h-5 text-slate-500" />
                    )}
                  </button>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Sound Effects &amp; Weather Audio</span>
                      <span className="font-mono-num text-amber-300">
                        {settings.soundEnabled ? `${Math.round(settings.soundVolume * 100)}%` : 'Muted'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={!settings.soundEnabled}
                      value={settings.soundVolume}
                      onChange={(e) => onUpdate({ soundVolume: Number(e.target.value) })}
                      className="fantasy-slider w-full disabled:opacity-40"
                    />
                  </div>
                </div>
              </section>

              <hr className="border-white/10" />

              {/* PWA App Section */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-amber-100">Install App (PWA)</h3>
                <PWAInstallButton variant="full" />
                <p className="text-xs text-slate-400 leading-relaxed">
                  The 3D dungeon, Whispering Forest, and Oakridge Village work completely offline
                  once cached. AI chat with AETHER, Mayor Aldric, and Commander Lyra requires an
                  active internet connection and locally saved provider credentials.
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-white/10 bg-[#0b0d17] shrink-0">
          {activeTab === 'game' ? (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[42px] px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Game Defaults</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Stored locally in IndexedDB</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Resume Game
          </button>
        </div>
      </div>
    </div>
  );
};
