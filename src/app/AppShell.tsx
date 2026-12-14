import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from '../components/hud/GameHUD';
import { VillageActivityPanel } from '../components/hud/VillageActivityPanel';
import { ErrorFallback } from '../components/menus/ErrorFallback';
import { LoadingScreen } from '../components/menus/LoadingScreen';
import { RotateDeviceOverlay } from '../components/menus/RotateDeviceOverlay';
import { SettingsModal, SettingsTab } from '../components/settings/SettingsModal';
import { DungeonGameEngine } from '../game/core/DungeonGameEngine';
import {
  EngineHudSnapshot,
  HudNotification,
  VillagePanelTab,
} from '../game/core/GameStateTypes';
import { PerformanceMetrics } from '../game/core/PerformanceMonitor';
import { MerchantId, ResourceId } from '../game/economy/EconomyTypes';
import {
  VillageOrderActionId,
  VillageOrderParams,
} from '../game/future-ai/actions/VillageActionTypes';
import { AetherChatFolder } from '../game/future-ai/components/AetherSubfolderBar';
import { AICompanionPanel } from '../game/future-ai/components/AICompanionPanel';
import { CharacterChatPanel } from '../game/future-ai/components/CharacterChatPanel';
import { useAICompanion } from '../game/future-ai/hooks/useAICompanion';
import { useLeadershipChat } from '../game/future-ai/hooks/useLeadershipChat';
import { leadershipAIService } from '../game/future-ai/leadership/LeadershipAIService';
import { LeadershipCharacterId } from '../game/future-ai/types/LeadershipAITypes';
import { GraphicsQuality } from '../game/rendering/GraphicsConfig';
import { TechId } from '../game/technology/TechnologyTypes';
import { PLAYER_SPAWN } from '../game/world/DungeonMapData';
import { WeatherType } from '../game/world/weather/WeatherTypes';
import { useGameSettings } from '../hooks/useGameSettings';
import { useViewportOrientation } from '../hooks/useViewportOrientation';

const INITIAL_HUD: EngineHudSnapshot = {
  regionId: 'dungeon',
  regionName: 'Ancient Dungeon',
  isOutdoor: false,
  playerX: PLAYER_SPAWN.x,
  playerY: 0,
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
  nearbyLandmarks: ['Expedition Ledger', 'Grand Torch Corridor'],
  dungeonExitOpen: false,
  relicsFound: 0,
  totalRelics: 8,
  discoveredRelics: [],
  activePrompt: null,
  cameraMode: 'shoulder',
  cameraPresetLabel: 'Free Fire',
  activeQuality: 'high',
  clock: {
    dayCount: 1,
    timeMinutes: 9.5 * 60,
    hours: 9,
    minutes: 30,
    formattedTime: '09:30',
    phase: 'morning',
    phaseLabel: 'Morning',
    isNight: false,
    timeScale: 1,
  },
  weather: {
    current: 'sunny',
    target: 'sunny',
    transitionProgress: 1,
    label: 'Sunny',
    description: 'Clear sky with warm light',
    intensity: 0.05,
    windStrength: 0.18,
    wetness: 0,
    snowCoverage: 0,
    frozenFactor: 0,
    cloudCover: 0.08,
    lightningFlash: 0,
    autoCycleEnabled: true,
  },
};

/**
 * Top-level application shell bridging the isolated Three.js WebGL canvas container
 * with the minimal fantasy HUD, AETHER companion, Mayor Aldric & Commander Lyra AI chats,
 * settings modal (Game / AI Providers / AI Citizens), landscape guard, and region fades.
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
  const [transitionState, setTransitionState] = useState<{ active: boolean; label: string }>({
    active: false,
    label: '',
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('game');
  const [activeChatFolder, setActiveChatFolder] = useState<AetherChatFolder | null>(null);
  const [villagePanelOpen, setVillagePanelOpen] = useState(false);
  const [villagePanelTab, setVillagePanelTab] = useState<VillagePanelTab>('tasks');
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  const aetherFolderOpen = activeChatFolder === 'aether';
  const activeCharacterChat: LeadershipCharacterId | null =
    activeChatFolder === 'mayor' || activeChatFolder === 'commander' ? activeChatFolder : null;
  const anyChatDrawerOpen = activeChatFolder !== null;

  const leadershipChat = useLeadershipChat(activeCharacterChat);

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

  // Mount Three.js engine once per bootKey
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
      onTransitionState: (active, label) => {
        setTransitionState({ active, label: label ?? '' });
        if (active) {
          setActiveChatFolder((prev) => (prev === 'aether' ? prev : null));
        }
      },
      onOpenCharacterChat: (charId) => {
        setVillagePanelOpen(false);
        setActiveChatFolder(charId);
      },
      onOpenVillagePanel: (tab) => {
        setActiveChatFolder(null);
        setChatInputFocused(false);
        setVillagePanelTab(tab);
        setVillagePanelOpen(true);
      },
      onCameraSettingsChange: (patch) => {
        updateSettings(patch);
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

  // Keep NPC talking animation synced with open leadership chat drawer
  useEffect(() => {
    engineRef.current?.setNpcTalking(activeCharacterChat);
  }, [activeCharacterChat]);

  useEffect(() => {
    initialSettingsRef.current = settings;
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  const controlsDisabled = settingsOpen || chatInputFocused || viewport.isInputFocused;
  useEffect(() => {
    engineRef.current?.setInputBlocked(controlsDisabled);
  }, [controlsDisabled]);

  const handleJoystickChange = useCallback((x: number, y: number, mag: number) => {
    engineRef.current?.setJoystickVector(x, y, mag);
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.addCameraLookDelta(dx, dy);
  }, []);

  const handleZoomDelta = useCallback((deltaMeters: number) => {
    engineRef.current?.adjustCameraDistance(deltaMeters);
  }, []);

  const handleAction = useCallback(() => {
    engineRef.current?.triggerAction();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.toggleCameraViewMode();
  }, []);

  const handleRetry = useCallback(() => {
    setBootKey((k) => k + 1);
  }, []);

  const handleOpenSettings = useCallback((tab: SettingsTab = 'game') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const handleOpenAISettingsFromChat = useCallback(() => {
    setActiveChatFolder(null);
    setSettingsTab('ai');
    setSettingsOpen(true);
  }, []);

  const handleOpenCitizenSettingsFromChat = useCallback(() => {
    setActiveChatFolder(null);
    setSettingsTab('citizens');
    setSettingsOpen(true);
  }, []);

  const handleToggleCompanionChat = useCallback(() => {
    setVillagePanelOpen(false);
    setActiveChatFolder((prev) => (prev !== null ? null : 'aether'));
  }, []);

  const handleToggleVillagePanel = useCallback(() => {
    setActiveChatFolder(null);
    setChatInputFocused(false);
    setVillagePanelOpen((prev) => !prev);
  }, []);

  const handleSelectChatFolder = useCallback((folder: AetherChatFolder) => {
    setVillagePanelOpen(false);
    setChatInputFocused(false);
    setActiveChatFolder(folder);
  }, []);

  const handleApproveVillageTask = useCallback(async (taskId: string) => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.approveVillageTask(taskId);
  }, []);

  const handleRejectVillageTask = useCallback(async (taskId: string) => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.rejectVillageTask(taskId);
  }, []);

  const handleDispatchVillageQuickTask = useCallback(
    async (options: {
      leader: LeadershipCharacterId;
      actionId: VillageOrderActionId;
      title: string;
      description: string;
      params?: VillageOrderParams;
    }) => {
      if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
      return engineRef.current.dispatchVillageQuickTask(options);
    },
    []
  );

  const handleBuyFromMerchant = useCallback(
    async (
      merchantId: MerchantId,
      resourceId: ResourceId,
      quantity: number,
      clientTxId: string
    ) => {
      if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
      return engineRef.current.buyFromVillageMerchant(merchantId, resourceId, quantity, clientTxId);
    },
    []
  );

  const handleSellToMerchant = useCallback(
    async (
      merchantId: MerchantId,
      resourceId: ResourceId,
      quantity: number,
      clientTxId: string
    ) => {
      if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
      return engineRef.current.sellToVillageMerchant(merchantId, resourceId, quantity, clientTxId);
    },
    []
  );

  const handleStartTechResearch = useCallback(async (techId: TechId) => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.startTechResearch(techId);
  }, []);

  const handleStartManufacturing = useCallback(async (recipeId: string) => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.startManufacturingJob(recipeId);
  }, []);

  const handleRecruitTechStaff = useCallback(async () => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.recruitTechSpecialist();
  }, []);

  const handleApproveSpaceProgramme = useCallback(async () => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.approveSpaceProgramme();
  }, []);

  const handleApproveNextSpaceshipStage = useCallback(async () => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    return engineRef.current.approveNextSpaceshipStage();
  }, []);

  const handleAuthorizeLaunch = useCallback(async () => {
    if (!engineRef.current) return { ok: false, summary: 'World engine is not initialized.' };
    const res = await engineRef.current.authorizeSpaceLaunch();
    if (res.ok) {
      setVillagePanelOpen(false);
    }
    return res;
  }, []);

  const handleReturnFromSpace = useCallback(() => {
    void engineRef.current?.returnFromSpaceToVillage();
  }, []);

  const handleRunLeadershipCouncil = useCallback(
    async (topic: string) => {
      const liveHud = engineRef.current?.getLiveHudSnapshot() ?? hud;
      return leadershipAIService.runJointLeadershipCouncil({ topic, hud: liveHud });
    },
    [hud]
  );

  const handleSendCompanionMessage = useCallback(
    async (text: string, fallbackHud: EngineHudSnapshot) => {
      const liveHud = engineRef.current?.getLiveHudSnapshot() ?? fallbackHud;
      return companion.sendMessage(text, liveHud);
    },
    [companion]
  );

  const handleSendLeadershipMessage = useCallback(
    async (text: string, fallbackHud: EngineHudSnapshot) => {
      const liveHud = engineRef.current?.getLiveHudSnapshot() ?? fallbackHud;
      return leadershipChat.sendMessage(text, liveHud);
    },
    [leadershipChat]
  );

  const handleConfirmLeadershipOrder = useCallback(
    async (fallbackHud: EngineHudSnapshot) => {
      const liveHud = engineRef.current?.getLiveHudSnapshot() ?? fallbackHud;
      await leadershipChat.confirmPendingOrder(liveHud, async (order) => {
        if (!engineRef.current) {
          return { ok: false, summary: 'World engine is not initialized.' };
        }
        return engineRef.current.executeConfirmedVillageOrder(order);
      });
    },
    [leadershipChat]
  );

  const handleSetWorldTimeHours = useCallback((hours: number) => {
    engineRef.current?.setWorldTimeHours(hours);
  }, []);

  const handleSetWorldTimeScale = useCallback((scale: number) => {
    engineRef.current?.setWorldTimeScale(scale);
  }, []);

  const handleSetWeather = useCallback((weather: WeatherType, instant?: boolean) => {
    engineRef.current?.setWeather(weather, instant);
  }, []);

  const handleSetWeatherAutoCycle = useCallback((enabled: boolean) => {
    engineRef.current?.setWeatherAutoCycle(enabled);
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
          chatOpen={anyChatDrawerOpen}
          villagePanelOpen={villagePanelOpen}
          onJoystickChange={handleJoystickChange}
          onLookDelta={handleLookDelta}
          onZoomDelta={handleZoomDelta}
          onAction={handleAction}
          onInteract={handleInteract}
          onCycleCamera={handleCycleCamera}
          onOpenSettings={() => handleOpenSettings('game')}
          onToggleChat={handleToggleCompanionChat}
          onToggleVillagePanel={handleToggleVillagePanel}
          onReturnFromSpace={handleReturnFromSpace}
          onRequestLandscapeLock={viewport.requestLandscapeLock}
        />
      )}

      {/* Phase 6–9 Oakridge Living Village Governance, Economy, Research & Spaceport Drawer */}
      {isReady && !errorMessage && (
        <VillageActivityPanel
          open={villagePanelOpen}
          initialTab={villagePanelTab}
          civilization={hud.villageCivilization}
          villageState={hud.villageState}
          economy={hud.villageEconomy}
          techSpace={hud.techSpace}
          visualHeight={viewport.visualHeight}
          visualOffsetTop={viewport.visualOffsetTop}
          compactLandscape={viewport.isCompactLandscape}
          onApproveTask={handleApproveVillageTask}
          onRejectTask={handleRejectVillageTask}
          onDispatchQuickTask={handleDispatchVillageQuickTask}
          onBuyItem={handleBuyFromMerchant}
          onSellItem={handleSellToMerchant}
          onStartResearch={handleStartTechResearch}
          onStartManufacturing={handleStartManufacturing}
          onRecruitTechStaff={handleRecruitTechStaff}
          onApproveSpaceProgramme={handleApproveSpaceProgramme}
          onApproveNextSpaceshipStage={handleApproveNextSpaceshipStage}
          onAuthorizeLaunch={handleAuthorizeLaunch}
          onRunLeadershipCouncil={handleRunLeadershipCouncil}
          onOpenLeaderChat={(leader) => {
            setVillagePanelOpen(false);
            setActiveChatFolder(leader);
          }}
          onClose={() => setVillagePanelOpen(false)}
        />
      )}

      {/* AETHER AI Companion Slide-in Panel (Main Folder) */}
      {isReady && !errorMessage && (
        <AICompanionPanel
          open={aetherFolderOpen}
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
          onSendMessage={handleSendCompanionMessage}
          onStopGeneration={companion.stopGeneration}
          onResetConversation={companion.resetConversation}
          onClearError={companion.clearError}
          onOpenAISettings={handleOpenAISettingsFromChat}
          onSelectFolder={handleSelectChatFolder}
          onClose={() => setActiveChatFolder(null)}
          onInputFocusChange={setChatInputFocused}
        />
      )}

      {/* Mayor Aldric & Commander Lyra Private 1-to-1 Subfolders inside AETHER */}
      {isReady && !errorMessage && (
        <CharacterChatPanel
          characterId={activeCharacterChat}
          companionName={companion.companionName}
          messages={leadershipChat.messages}
          memories={leadershipChat.memories}
          isGenerating={leadershipChat.isGenerating}
          isExecutingOrder={leadershipChat.isExecutingOrder}
          pendingOrder={leadershipChat.pendingOrder}
          unsupportedOrderNotice={leadershipChat.unsupportedOrderNotice}
          statusMessage={leadershipChat.statusMessage}
          errorMessage={leadershipChat.errorMessage}
          readiness={leadershipChat.readiness}
          hud={hud}
          visualHeight={viewport.visualHeight}
          visualOffsetTop={viewport.visualOffsetTop}
          isKeyboardOpen={viewport.isKeyboardOpen}
          compactLandscape={viewport.isCompactLandscape}
          onSendMessage={handleSendLeadershipMessage}
          onConfirmOrder={handleConfirmLeadershipOrder}
          onCancelOrder={leadershipChat.cancelPendingOrder}
          onDismissUnsupportedNotice={leadershipChat.dismissUnsupportedNotice}
          onStopGeneration={leadershipChat.stopGeneration}
          onResetChat={leadershipChat.resetChat}
          onClearMemory={leadershipChat.clearMemory}
          onClearError={leadershipChat.clearError}
          onOpenCitizenSettings={handleOpenCitizenSettingsFromChat}
          onSelectFolder={handleSelectChatFolder}
          onClose={() => setActiveChatFolder(null)}
          onInputFocusChange={setChatInputFocused}
        />
      )}

      {/* Smooth Region Transition Crossfade (Dungeon <-> Forest <-> Oakridge Village) */}
      <div
        aria-hidden={!transitionState.active}
        className={`pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#090c14] transition-opacity duration-200 ${
          transitionState.active ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {transitionState.label && (
          <p className="font-display text-sm sm:text-base tracking-wide text-amber-100/95">
            {transitionState.label}
          </p>
        )}
      </div>

      {/* Settings Drawer / Modal (Game + AI Providers + AI Citizens) */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        metrics={metrics}
        worldClock={hud.clock}
        worldWeather={hud.weather}
        onUpdate={updateSettings}
        onReset={resetSettings}
        onSetWorldTimeHours={handleSetWorldTimeHours}
        onSetWorldTimeScale={handleSetWorldTimeScale}
        onSetWeather={handleSetWeather}
        onSetWeatherAutoCycle={handleSetWeatherAutoCycle}
        onAllAIDataCleared={() => {
          void companion.reloadHistory();
          leadershipChat.reload();
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Rotate-to-landscape prompt on portrait mobile screens */}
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
