import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Rocket, RotateCcw, Settings, Sparkles, Users } from 'lucide-react';
import {
  EngineHudSnapshot,
  GameSettings,
  HudNotification,
} from '../../game/core/GameStateTypes';
import { PerformanceMetrics } from '../../game/core/PerformanceMonitor';
import { GRAPHICS_PRESETS } from '../../game/rendering/GraphicsConfig';
import { PWAInstallButton } from '../settings/PWAInstallButton';
import { ActionControls } from './ActionControls';
import { CameraLookPad } from './CameraLookPad';
import { Minimap } from './Minimap';
import { OfflineIndicator } from './OfflineIndicator';
import { VirtualJoystick } from './VirtualJoystick';

interface GameHUDProps {
  hud: EngineHudSnapshot;
  settings: GameSettings;
  metrics: PerformanceMetrics | null;
  notification: HudNotification | null;
  compactLandscape: boolean;
  controlsDisabled: boolean;
  companionName: string;
  aiReady: boolean;
  chatOpen: boolean;
  villagePanelOpen: boolean;
  onJoystickChange: (x: number, y: number, mag: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onZoomDelta: (deltaMeters: number) => void;
  onAction: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
  onOpenSettings: () => void;
  onToggleChat: () => void;
  onToggleVillagePanel: () => void;
  onReturnFromSpace?: () => void;
  onRequestLandscapeLock: () => Promise<boolean>;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  settings,
  metrics,
  notification,
  compactLandscape,
  controlsDisabled,
  companionName,
  aiReady,
  chatOpen,
  villagePanelOpen,
  onJoystickChange,
  onLookDelta,
  onZoomDelta,
  onAction,
  onInteract,
  onCycleCamera,
  onOpenSettings,
  onToggleChat,
  onToggleVillagePanel,
  onReturnFromSpace,
  onRequestLandscapeLock,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        void onRequestLandscapeLock();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may not be supported on iOS Safari
    }
  };

  const healthPct = Math.round((hud.health / hud.maxHealth) * 100);
  const staminaPct = Math.round((hud.stamina / hud.maxStamina) * 100);
  const weatherLabel = hud.clock?.isNight && hud.weather?.label === 'Sunny' ? 'Clear' : hud.weather?.label;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between hud-safe-padding">
      <OfflineIndicator />

      {/* TOP BAR: Player Health & Room Status (Left) | Minimap & Controls (Right) */}
      <div className="relative z-20 flex items-start justify-between gap-2.5">
        {/* Top-Left: Adventurer status */}
        <div
          className={`pointer-events-auto rounded-xl bg-[#0b0d17]/82 border border-amber-200/20 shadow-lg ${
            compactLandscape
              ? 'min-w-[195px] max-w-[260px] px-2.5 py-1.5'
              : 'min-w-[220px] max-w-[290px] sm:max-w-[320px] px-3.5 py-2.5'
          }`}
        >
          <div className="flex items-baseline justify-between gap-2.5">
            <span className="font-display text-xs sm:text-sm font-semibold text-amber-100 leading-tight">
              {hud.roomName}
            </span>
            <span className="font-mono-num text-[11px] text-amber-300/90 shrink-0">
              {hud.health}/{hud.maxHealth}
            </span>
          </div>

          {/* Health bar */}
          <div className="mt-1 h-2 w-full rounded-full bg-slate-900 border border-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-700 via-red-500 to-amber-500 transition-[width] duration-150"
              style={{ width: `${healthPct}%` }}
            />
          </div>

          {/* Stamina sub-bar */}
          <div className="mt-1 h-1 w-full rounded-full bg-slate-900/90 overflow-hidden">
            <div
              className="h-full bg-indigo-400/90 transition-[width] duration-100"
              style={{ width: `${staminaPct}%` }}
            />
          </div>

          {/* Quiet unboxed metadata line */}
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300/90 whitespace-nowrap">
            <span>
              Relics{' '}
              <strong className="font-mono-num text-amber-200">
                {hud.relicsFound}/{hud.totalRelics}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-slate-400">
              {GRAPHICS_PRESETS[hud.activeQuality].label}
            </span>
          </div>

          {/* Compact world time & weather readout */}
          {hud.clock && hud.weather && (
            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-300/85 whitespace-nowrap">
              <span className="font-mono-num text-amber-200/95">
                Day {hud.clock.dayCount} · {hud.clock.formattedTime}
              </span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="text-sky-200/90 truncate">{weatherLabel}</span>
            </div>
          )}

          {/* Quiet Oakridge Village economy & tech readout */}
          {hud.regionId === 'village' && hud.villageEconomy && (
            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-300/90 whitespace-nowrap font-mono-num">
              <span className="text-amber-300">Vault {hud.villageEconomy.treasuryGold}g</span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="text-emerald-300">Food {hud.villageEconomy.totalFoodUnits}</span>
              {hud.techSpace?.scienceCentreBuilt && (
                <>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="text-cyan-300">
                    RP {Math.floor(hud.techSpace.researchPoints)}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Orbital Space Flight Quick Readout */}
          {hud.regionId === 'space' && (
            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-cyan-200 whitespace-nowrap font-mono-num">
              <Rocket className="w-3 h-3 text-cyan-300 shrink-0" />
              <span>Oakridge Explorer · Orbit Active</span>
            </div>
          )}

          {/* Optional live performance metrics when enabled in Settings */}
          {settings.showPerformanceStats && metrics && (
            <div className="mt-1 pt-1 border-t border-white/10 flex items-center gap-2 text-[10px] font-mono-num text-slate-300 whitespace-nowrap">
              <span className={metrics.fps >= 28 ? 'text-emerald-300' : 'text-amber-300'}>
                {metrics.fps} FPS
              </span>
              <span aria-hidden="true">·</span>
              <span>{metrics.drawCalls} DC</span>
              {metrics.memoryMB !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{metrics.memoryMB}MB</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Actions & Minimap */}
        <div className="pointer-events-auto flex items-start gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallButton variant="compact" />

            {hud.regionId === 'space' && onReturnFromSpace && (
              <button
                type="button"
                onClick={onReturnFromSpace}
                aria-label="Return to Oakridge Village"
                className="h-11 px-3 rounded-lg bg-cyan-500/25 border border-cyan-300/65 text-cyan-100 hover:bg-cyan-500/35 flex items-center gap-1.5 text-xs font-semibold active:scale-95 transition-transform"
              >
                <RotateCcw className="w-4 h-4 text-cyan-200 shrink-0" />
                <span>Return to Village</span>
              </button>
            )}

            {(hud.regionId === 'village' || hud.villageCivilization) && hud.regionId !== 'space' && (
              <button
                type="button"
                onClick={onToggleVillagePanel}
                aria-label={villagePanelOpen ? 'Close Oakridge Village activity' : 'Open Oakridge Village activity'}
                title="Oakridge Village Activity, Research & Spaceport"
                className={`relative h-11 px-2.5 sm:px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium active:scale-95 transition-transform ${
                  villagePanelOpen
                    ? 'bg-amber-500/25 border-amber-300/65 text-amber-100'
                    : 'bg-[#0b0d17]/82 border-amber-200/25 text-amber-100 hover:border-amber-300/55'
                }`}
              >
                <Users className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="hidden sm:inline font-display tracking-wide">Village</span>
                {hud.villageCivilization &&
                  (hud.villageCivilization.pendingProposals.length > 0 ||
                    hud.villageCivilization.activeTasks.length > 0) && (
                    <span className="font-mono-num text-[10px] px-1 rounded bg-amber-400 text-[#0b0d17] font-bold leading-tight">
                      {hud.villageCivilization.pendingProposals.length > 0
                        ? hud.villageCivilization.pendingProposals.length
                        : hud.villageCivilization.activeTasks.length}
                    </span>
                  )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleChat}
              aria-label={chatOpen ? `Close ${companionName} chat` : `Open ${companionName} AI Companion`}
              title={companionName}
              className={`h-11 px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium active:scale-95 transition-transform ${
                chatOpen
                  ? 'bg-cyan-500/25 border-cyan-300/60 text-cyan-100'
                  : aiReady
                    ? 'bg-[#0b0d17]/82 border-cyan-300/40 text-cyan-100 hover:border-cyan-300/70'
                    : 'bg-[#0b0d17]/82 border-amber-200/20 text-amber-100 hover:border-amber-300/50'
              }`}
            >
              <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
              <span className="hidden sm:inline font-display tracking-wide">{companionName}</span>
            </button>

            {typeof document !== 'undefined' && document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                className="h-11 w-11 rounded-lg bg-[#0b0d17]/82 border border-amber-200/20 flex items-center justify-center text-amber-100 hover:border-amber-300/50 active:scale-95 transition-transform"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open dungeon settings"
              title="Settings (Esc)"
              className="h-11 w-11 rounded-lg bg-[#0b0d17]/82 border border-amber-200/20 flex items-center justify-center text-amber-100 hover:border-amber-300/50 active:scale-95 transition-transform"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>

          <Minimap
            regionId={hud.regionId}
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            builtHouses={hud.villageState?.builtHouses ?? 0}
            scienceCentreBuilt={Boolean(hud.techSpace?.scienceCentreBuilt)}
            spaceFacilityBuilt={Boolean(hud.techSpace?.spaceFacilityBuilt)}
            spaceshipStage={hud.techSpace?.spaceshipStage ?? 0}
            compact={compactLandscape}
          />
        </div>
      </div>

      {/* LIVE SPACE LAUNCH COUNTDOWN / IGNITION / LIFTOFF BANNER */}
      {hud.regionId === 'village' &&
        hud.techSpace &&
        (hud.techSpace.launchPhase === 'countdown' ||
          hud.techSpace.launchPhase === 'ignition' ||
          hud.techSpace.launchPhase === 'liftoff') && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-[#071124]/92 border border-cyan-300/65 px-4 py-2 text-center shadow-2xl">
            <div className="font-mono-num text-sm sm:text-base font-bold tracking-wider text-cyan-200">
              {hud.techSpace.launchPhase === 'countdown'
                ? `LAUNCH COUNTDOWN · T-${hud.techSpace.launchCountdownSec.toFixed(1)}s`
                : hud.techSpace.launchPhase === 'ignition'
                  ? 'MAIN ENGINES IGNITING — FULL THRUST'
                  : 'LIFTOFF! ASCENDING TO LOW ORBIT'}
            </div>
            <div className="text-[10.5px] text-slate-300 mt-0.5">
              Oakridge Explorer · Northern Launch Plateau
            </div>
          </div>
        )}

      {/* TOP-CENTER DISCOVERY / ROOM NOTIFICATION (unobtrusive, auto-dismisses) */}
      {notification && (
        <div
          key={notification.id}
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 max-w-[54vw] sm:max-w-md rounded-lg bg-[#0b0d17]/90 border border-amber-300/35 px-3.5 py-2 text-center shadow-xl ${
            compactLandscape ? 'bottom-3' : 'bottom-5'
          }`}
        >
          <div className="font-display text-xs sm:text-sm font-semibold text-amber-200">
            {notification.title}
          </div>
          <p className="mt-0.5 text-xs text-slate-200/90 leading-snug">
            {notification.body}
          </p>
        </div>
      )}

      {/* FLOATING LEFT-SIDE VIRTUAL JOYSTICK TOUCH ZONE (sits behind top HUD cards) */}
      <VirtualJoystick
        size={settings.joystickSize}
        compactLandscape={compactLandscape}
        disabled={controlsDisabled}
        onChange={onJoystickChange}
      />

      {/* RIGHT-SIDE MULTI-TOUCH SWIPE CAMERA LOOK PAD (simultaneous with joystick & action buttons) */}
      <CameraLookPad
        compactLandscape={compactLandscape}
        disabled={controlsDisabled}
        onLookDelta={onLookDelta}
        onZoomDelta={onZoomDelta}
      />

      {/* BOTTOM CONTROLS: Keyboard Legend (Desktop) | Action & Interact (Right) */}
      <div className="relative z-20 flex items-end justify-end gap-4">
        {/* Quiet desktop keyboard legend (hidden on compact mobile screens) */}
        {!compactLandscape && (
          <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-300/75 bg-[#0b0d17]/75 border border-white/10 rounded-lg px-3 py-1.5 mb-2 mr-auto ml-[180px] whitespace-nowrap">
            <span>WASD Move</span>
            <span aria-hidden="true">·</span>
            <span>Drag Look</span>
            <span aria-hidden="true">·</span>
            <span>Space Slash</span>
            <span aria-hidden="true">·</span>
            <span>E Use</span>
            <span aria-hidden="true">·</span>
            <span>C Top/TPS</span>
          </div>
        )}

        <div className="pointer-events-auto">
          <ActionControls
            actionCooldownNorm={hud.actionCooldownNorm}
            activePrompt={hud.activePrompt}
            cameraMode={hud.cameraMode}
            cameraPresetLabel={hud.cameraPresetLabel}
            compactLandscape={compactLandscape}
            disabled={controlsDisabled}
            onAction={onAction}
            onInteract={onInteract}
            onCycleCamera={onCycleCamera}
          />
        </div>
      </div>
    </div>
  );
};
