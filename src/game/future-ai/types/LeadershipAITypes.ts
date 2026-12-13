import { AIConversationMessage } from './AIConversationTypes';
import { AIProviderConfig, ProviderConnectionStatus, ProviderExecutionNotice } from './AIProviderTypes';

export type LeadershipCharacterId = 'mayor' | 'commander';

export interface LeadershipProfileMeta {
  id: LeadershipCharacterId;
  name: string;
  roleTitle: string;
  gender: 'male' | 'female';
  station: string;
  authorityRank: number;
  summary: string;
  accentHex: string;
}

export const LEADERSHIP_PROFILES: Record<LeadershipCharacterId, LeadershipProfileMeta> = {
  mayor: {
    id: 'mayor',
    name: 'Mayor Aldric',
    roleTitle: 'Mayor of Oakridge Village',
    gender: 'male',
    station: "Mayor's Town Hall",
    authorityRank: 2, // World Owner = 1, Mayor = 2, Commander = 3
    summary:
      'Governs Oakridge civic affairs, village growth, villagers, food/trade planning, and delegates defense coordination to Commander Lyra under the World Owner.',
    accentHex: '#f59e0b',
  },
  commander: {
    id: 'commander',
    name: 'Commander Lyra',
    roleTitle: 'Garrison Commander of Oakridge',
    gender: 'female',
    station: 'Commander Headquarters',
    authorityRank: 3,
    summary:
      'Commands Oakridge defense, watchtower security, guard patrols, and perimeter readiness. Answers to the World Owner first and coordinates with Mayor Aldric.',
    accentHex: '#ef4444',
  },
};

export interface CharacterAIConfig {
  characterId: LeadershipCharacterId;
  enabled: boolean;
  /** Provider ID from local AI Providers store; null means follow active global provider if set */
  providerId: string | null;
  /** Optional specific key ID for this character; null uses provider primary/fallback rotation */
  preferredKeyId: string | null;
  /** Optional character-specific primary Model ID; empty string inherits provider's Model ID */
  modelId: string;
  /** Optional character-specific fallback Model IDs */
  fallbackModels: string[];
  fallbackEnabled: boolean;
  maxTokens: number;
  temperature: number;
  connectionStatus: ProviderConnectionStatus;
  lastError: string | null;
  /** Automatic Mayor<->Commander AI exchange toggle (strictly OFF by default) */
  autoTalkEnabled: boolean;
  dailyAutoTalkLimit: number;
  autoTalkUsedToday: number;
  autoTalkDayKey: number;
  updatedAt: number;
}

export type CharacterMemoryCategory =
  | 'owner_order'
  | 'village_plan'
  | 'defense_report'
  | 'leadership_briefing'
  | 'event';

export interface CharacterMemoryEntry {
  id: string;
  category: CharacterMemoryCategory;
  summary: string;
  day: number;
  time: string;
  timestamp: number;
}

export interface CharacterMemoryRecord {
  characterId: LeadershipCharacterId;
  entries: CharacterMemoryEntry[];
  updatedAt: number;
}

export interface CharacterReadiness {
  ready: boolean;
  reason?: string;
  provider?: AIProviderConfig;
  effectiveModelId?: string;
}

export interface LeadershipReplyResult {
  assistantMessage: AIConversationMessage;
  notices: ProviderExecutionNotice[];
  modelUsed: string;
  switchedFromModel?: string;
}
