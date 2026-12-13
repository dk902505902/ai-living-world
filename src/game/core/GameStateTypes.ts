import { ActiveInteractablePrompt } from '../interaction/InteractionSystem';
import { PlayerAnimState } from '../player/PlayerModel';
import { GraphicsQuality } from '../rendering/GraphicsConfig';
import { PerformanceMetrics } from './PerformanceMonitor';

export type JoystickSize = 'compact' | 'standard' | 'large';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  autoQualityFallback: boolean;
  cameraDistance: number;
  cameraAngleDeg: number;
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

export interface EngineHudSnapshot {
  playerX: number;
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
  relicsFound: number;
  totalRelics: number;
  discoveredRelics: string[];
  activePrompt: ActiveInteractablePrompt | null;
  cameraPresetLabel: string;
  activeQuality: GraphicsQuality;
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
}
