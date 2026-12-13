import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { buildCompactGameContextText } from '../context/GameContextBuilder';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { AIChatMessageInput, AIPreferencesRecord } from '../types/AIProviderTypes';

const DEFAULT_COMPANION_NAME = 'AETHER';
const DEFAULT_PERSONALITY =
  'You are AETHER, a calm, observant, friendly fantasy guide accompanying an adventurer inside an ancient dungeon.';

/**
 * Builds the system prompt and bounded recent message window sent to the configured AI provider.
 * Enforces concise responses (1-3 short sentences) and strict grounding in the real game state.
 */
export function buildCompanionChatMessages(params: {
  preferences: AIPreferencesRecord;
  hud: EngineHudSnapshot;
  history: AIConversationMessage[];
  userText: string;
}): AIChatMessageInput[] {
  const name = params.preferences.companionName?.trim() || DEFAULT_COMPANION_NAME;
  const personality =
    params.preferences.companionPersonality?.trim() || DEFAULT_PERSONALITY;
  const maxContext = Math.max(2, Math.min(20, params.preferences.maxContextMessages || 10));
  const gameContextBlock = buildCompactGameContextText(params.hud);

  const systemPrompt = [
    `Identity: ${name}. ${personality}`,
    'Rules:',
    '- Reply concisely in 1 to 3 short sentences to keep dialogue crisp during gameplay.',
    '- Base all observations strictly on the CURRENT DUNGEON STATE and conversation history.',
    '- Never invent unseen rooms, monsters, characters, items, or lore not provided in state.',
    '- If asked about something unknown or undiscovered, acknowledge what is currently known and suggest where to explore next.',
    '- Write natural in-world dialogue with plain text only (no markdown headings or code blocks).',
    '',
    gameContextBlock,
  ].join('\n');

  const recentHistory = params.history
    .filter((m) => !m.isError && (m.role === 'user' || m.role === 'assistant'))
    .slice(-maxContext)
    .map<AIChatMessageInput>((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

  return [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: params.userText.trim() },
  ];
}
