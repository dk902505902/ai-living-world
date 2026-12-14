import { EconomySnapshot } from '../economy/EconomyTypes';
import { ActiveInteractablePrompt } from '../interaction/InteractionSystem';
import { VillageCivilizationSnapshot } from '../future-civilization/VillageCivilizationTypes';
import { VillagePopulationSummary } from '../npc/DummyVillagerSystem';
import { PlayerAnimState } from '../player/PlayerModel';
import { GraphicsQuality } from '../rendering/GraphicsConfig';
import { TechSpaceSnapshot } from '../technology/TechnologyTypes';
import { VillageDynamicState } from '../world/regions/VillageMapData';
import { WorldClockSnapshot } from '../world/time/WorldClock';
import { WeatherSnapshot } from '../world/weather/WeatherTypes';
import { PerformanceMetrics } from './PerformanceMonitor';

export type VillagePanelTab =
  | 'tasks'
  | 'economy'
  | 'market'
  | 'research'
  | 'spaceport'
  | 'villagers'
  | 'chronicle';

export type JoystickSize = 'compact' | 'standard' | 'large';
export type CameraViewMode = 'shoulder' | 'top';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  autoQualityFallback: boolean;
  cameraMode: CameraViewMode;
  cameraDistance: number;
  cameraAngleDeg: number;
  cameraSensitivity: number;
  soundEnabled: boolean;
  soundVolume: number;
  joystickSize: JoystickSize;
  showPerformanceStats: boolean;
}

export interface HudNotification {
  id: number;
  title: string;
  body: string;
}

export type WorldRegionId = 'dungeon' | 'forest' | 'village' | 'space';

export interface EngineHudSnapshot {
  regionId: WorldRegionId;
  regionName: string;
  isOutdoor: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerState: PlayerAnimState;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  actionCooldownNorm: number;
  roomId: string;
  roomName: string;
  roomSubtitle: string;
  nearbyLandmarks: string[];
  dungeonExitOpen: boolean;
  relicsFound: number;
  totalRelics: number;
  discoveredRelics: string[];
  activePrompt: ActiveInteractablePrompt | null;
  cameraMode: CameraViewMode;
  cameraPresetLabel: string;
  activeQuality: GraphicsQuality;
  clock: WorldClockSnapshot;
  weather: WeatherSnapshot;
  villageSummary?: VillagePopulationSummary;
  villageState?: VillageDynamicState;
  villageCivilization?: VillageCivilizationSnapshot;
  villageEconomy?: EconomySnapshot;
  techSpace?: TechSpaceSnapshot;
}

export interface EngineCallbacks {
  onLoadingProgress: (progress: number, stage: string) => void;
  onReady: () => void;
  onError: (message: string) => void;
  onHudUpdate: (snapshot: EngineHudSnapshot) => void;
  onPerformanceUpdate: (metrics: PerformanceMetrics) => void;
  onNotification: (notification: HudNotification) => void;
  onAutoQualityChange: (newQuality: GraphicsQuality) => void;
  onToggleSettings: () => void;
  onTransitionState?: (active: boolean, label?: string) => void;
  onOpenCharacterChat?: (characterId: 'mayor' | 'commander') => void;
  onOpenVillagePanel?: (tab: VillagePanelTab) => void;
  onCameraSettingsChange?: (patch: Partial<GameSettings>) => void;
}
