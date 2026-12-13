import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from '../components/hud/GameHUD';
import { ErrorFallback } from '../components/menus/ErrorFallback';
import { LoadingScreen } from '../components/menus/LoadingScreen';
import { RotateDeviceOverlay } from '../components/menus/RotateDeviceOverlay';
import { SettingsModal, SettingsTab } from '../components/settings/SettingsModal';
import { DungeonGameEngine } from '../game/core/DungeonGameEngine';
import {
  EngineHudSnapshot,
  HudNotification,
} from '../game/core/GameStateTypes';
import { PerformanceMetrics } from '../game/core/PerformanceMonitor';
import { AICompanionPanel } from '../game/future-ai/components/AICompanionPanel';
import { useAICompanion } from '../game/future-ai/hooks/useAICompanion';
import { GraphicsQuality } from '../game/rendering/GraphicsConfig';
import { PLAYER_SPAWN } from '../game/world/DungeonMapData';
import { useGameSettings } from '../hooks/useGameSettings';
import { useViewportOrientation } from '../hooks/useViewportOrientation';

const INITIAL_HUD: EngineHudSnapshot = {
  playerX: PLAYER_SPAWN.x,
  playerZ: PLAYER_SPAWN.z,
  playerYaw: Math.PI,
  playerState: 'idle',
  health: 100,
  maxHealth: 100,
  stamina: 100,
  maxStamina: 100,
  actionCooldownNorm: 0,
  roomId: 'vestibule',
  roomName: 'Entrance Vestibule',
  roomSubtitle: 'Threshold of the Ancient Vault',
  relicsFound: 0,
  totalRelics: 5,
  discoveredRelics: [],
  activePrompt: null,
  cameraPresetLabel: 'Standard',
  activeQuality: 'high',
};

/**
 * Top-level application shell bridging the isolated Three.js WebGL canvas container
 * with the minimal fantasy HUD, AETHER AI companion, settings modal, landscape guard,
 * and loading/error screens.
 */
export const AppShell: React.FC = () => {
  const { settings, updateSettings, resetSettings } = useGameSettings();
  const viewport = useViewportOrientation();
  const companion = useAICompanion();

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DungeonGameEngine | null>(null);
  const initialSettingsRef = useRef(settings);
  const notifTimerRef = useRef<number | null>(null);

  const [bootKey, setBootKey] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(4);
  const [loadingStage, setLoadingStage] = useState('Preparing dungeon...');
  const [isReady, setIsReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hud, setHud] = useState<EngineHudSnapshot>(() => ({
    ...INITIAL_HUD,
    activeQuality: settings.graphicsQuality,
  }));
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [notification, setNotification] = useState<HudNotification | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('game');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  // Reset portrait dismissal if user rotates back to landscape
  useEffect(() => {
    if (!viewport.isPortrait) {
      setPortraitDismissed(false);
    }
  }, [viewport.isPortrait]);

  const showNotification = useCallback((next: HudNotification) => {
    setNotification(next);
    if (notifTimerRef.current !== null) {
      window.clearTimeout(notifTimerRef.current);
    }
    notifTimerRef.current = window.setTimeout(() => {
      setNotification(null);
      notifTimerRef.current = null;
    }, 4200);
  }, []);

  // Mount Three.js engine once per bootKey (never tears down on HUD/chat/settings/orientation updates)
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    setIsReady(false);
    setErrorMessage(null);
    setLoadingProgress(4);
    setLoadingStage('Preparing dungeon...');

    const engine = new DungeonGameEngine(mountEl, initialSettingsRef.current, {
      onLoadingProgress: (progress, stage) => {
        setLoadingProgress(progress);
        setLoadingStage(stage);
      },
      onReady: () => {
        setIsReady(true);
      },
      onError: (msg) => {
        setErrorMessage(msg);
      },
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onPerformanceUpdate: (perf) => {
        setMetrics(perf);
      },
      onNotification: (notif) => {
        showNotification(notif);
      },
      onAutoQualityChange: (newQuality: GraphicsQuality) => {
        updateSettings({ graphicsQuality: newQuality });
      },
      onToggleSettings: () => {
        setSettingsTab('game');
        setSettingsOpen((prev) => !prev);
      },
    });

    engineRef.current = engine;
    void engine.init();

    return () => {
      engine.dispose();
      engineRef.current = null;
      if (notifTimerRef.current !== null) {
        window.clearTimeout(notifTimerRef.current);
      }
    };
  }, [bootKey, showNotification, updateSettings]);

  // Push live settings changes into the running 3D engine without remounting WebGL
  useEffect(() => {
    initialSettingsRef.current = settings;
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Block game movement/attack inputs whenever Settings is open or typing in chat/inputs
  const controlsDisabled = settingsOpen || chatInputFocused || viewport.isInputFocused;
  useEffect(() => {
    engineRef.current?.setInputBlocked(controlsDisabled);
  }, [controlsDisabled]);

  const handleJoystickChange = useCallback((x: number, y: number, mag: number) => {
    engineRef.current?.setJoystickVector(x, y, mag);
  }, []);

  const handleAction = useCallback(() => {
    engineRef.current?.triggerAction();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraPreset();
  }, []);

  const handleRetry = useCallback(() => {
    setBootKey((k) => k + 1);
  }, []);

  const handleOpenSettings = useCallback((tab: SettingsTab = 'game') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const handleOpenAISettingsFromChat = useCallback(() => {
    setChatOpen(false);
    setSettingsTab('ai');
    setSettingsOpen(true);
  }, []);

  const showRotateOverlay =
    viewport.shouldShowRotatePrompt &&
    !portraitDismissed &&
    !settingsOpen &&
    !chatInputFocused;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#0b0d17] game-touch-surface">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full game-touch-surface"
      />

      {/* Playable Game HUD */}
      {isReady && !errorMessage && (
        <GameHUD
          hud={hud}
          settings={settings}
          metrics={metrics}
          notification={notification}
          compactLandscape={viewport.isCompactLandscape}
          controlsDisabled={controlsDisabled}
          companionName={companion.companionName}
          aiReady={companion.readiness.ready}
          chatOpen={chatOpen}
          onJoystickChange={handleJoystickChange}
          onAction={handleAction}
          onInteract={handleInteract}
          onCycleCamera={handleCycleCamera}
          onOpenSettings={() => handleOpenSettings('game')}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          onRequestLandscapeLock={viewport.requestLandscapeLock}
        />
      )}

      {/* AETHER AI Companion Slide-in Panel */}
      {isReady && !errorMessage && (
        <AICompanionPanel
          open={chatOpen}
          companionName={companion.companionName}
          messages={companion.messages}
          isGenerating={companion.isGenerating}
          statusMessage={companion.statusMessage}
          errorMessage={companion.errorMessage}
          readiness={companion.readiness}
          hud={hud}
          visualHeight={viewport.visualHeight}
          visualOffsetTop={viewport.visualOffsetTop}
          isKeyboardOpen={viewport.isKeyboardOpen}
          compactLandscape={viewport.isCompactLandscape}
          onSendMessage={companion.sendMessage}
          onStopGeneration={companion.stopGeneration}
          onResetConversation={companion.resetConversation}
          onClearError={companion.clearError}
          onOpenAISettings={handleOpenAISettingsFromChat}
          onClose={() => setChatOpen(false)}
          onInputFocusChange={setChatInputFocused}
        />
      )}

      {/* Settings Drawer / Modal (Game & Graphics + AI Settings) */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        metrics={metrics}
        onUpdate={updateSettings}
        onReset={resetSettings}
        onAllAIDataCleared={() => void companion.reloadHistory()}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Rotate-to-landscape prompt on portrait mobile screens (never during keyboard input) */}
      <RotateDeviceOverlay
        visible={showRotateOverlay}
        canLockOrientation={viewport.canLockOrientation}
        onRequestLandscape={viewport.requestLandscapeLock}
        onDismissPortrait={() => setPortraitDismissed(true)}
      />

      {/* Progressive Loading Screen */}
      <LoadingScreen
        progress={loadingProgress}
        stage={loadingStage}
        visible={!isReady && !errorMessage}
      />

      {/* Graceful WebGL Error Recovery */}
      {errorMessage && <ErrorFallback message={errorMessage} onRetry={handleRetry} />}
    </main>
  );
};

