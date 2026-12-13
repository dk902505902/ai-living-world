import { useCallback, useEffect, useRef, useState } from 'react';
import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { leadershipAIService } from '../leadership/LeadershipAIService';
import { aiProviderManager } from '../manager/AIProviderManager';
import { ProviderRequestError } from '../providers/AIProviderAdapter';
import { AIConversationMessage } from '../types/AIConversationTypes';
import {
  CharacterAIConfig,
  CharacterMemoryEntry,
  CharacterReadiness,
  LeadershipCharacterId,
} from '../types/LeadershipAITypes';

export function useLeadershipChat(activeCharacter: LeadershipCharacterId | null) {
  const [messages, setMessages] = useState<AIConversationMessage[]>([]);
  const [memories, setMemories] = useState<CharacterMemoryEntry[]>([]);
  const [config, setConfig] = useState<CharacterAIConfig | null>(null);
  const [readiness, setReadiness] = useState<CharacterReadiness>({ ready: false });
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const reloadCharacterState = useCallback(async (charId: LeadershipCharacterId | null) => {
    if (!charId) return;
    try {
      const [hist, mems, cfg, ready] = await Promise.all([
        leadershipAIService.getHistory(charId),
        leadershipAIService.getMemories(charId),
        leadershipAIService.getConfig(charId),
        leadershipAIService.getReadiness(charId),
      ]);
      setMessages(hist);
      setMemories(mems);
      setConfig(cfg);
      setReadiness(ready);
    } catch {
      setReadiness({ ready: false, reason: 'Unable to load local character AI data.' });
    }
  }, []);

  useEffect(() => {
    if (!activeCharacter) return;
    setErrorMessage(null);
    setStatusMessage(null);
    void reloadCharacterState(activeCharacter);

    const unsubscribe = aiProviderManager.subscribe(() => {
      void reloadCharacterState(activeCharacter);
    });
    return () => {
      unsubscribe();
    };
  }, [activeCharacter, reloadCharacterState]);

  const sendMessage = useCallback(
    async (text: string, hud: EngineHudSnapshot) => {
      if (!activeCharacter || isGenerating) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      const optimisticUser: AIConversationMessage = {
        id: `temp-usr-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
      setIsGenerating(true);
      setErrorMessage(null);
      setStatusMessage('Consulting live village records...');

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await leadershipAIService.sendMessage({
          characterId: activeCharacter,
          userText: trimmed,
          hud,
          signal: controller.signal,
          onStatusUpdate: (s) => setStatusMessage(s),
        });

        await reloadCharacterState(activeCharacter);
        if (res.switchedFromModel) {
          setStatusMessage(`Switched from ${res.switchedFromModel} to ${res.modelUsed}.`);
        } else {
          setStatusMessage(null);
        }
      } catch (err) {
        await reloadCharacterState(activeCharacter);
        if (err instanceof ProviderRequestError && err.category === 'aborted') {
          setStatusMessage('Response cancelled.');
        } else {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to reach AI provider.');
          setStatusMessage(null);
        }
      } finally {
        abortRef.current = null;
        setIsGenerating(false);
      }
    },
    [activeCharacter, isGenerating, reloadCharacterState]
  );

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const resetChat = useCallback(async () => {
    if (!activeCharacter) return;
    abortRef.current?.abort();
    await leadershipAIService.clearHistory(activeCharacter);
    setMessages([]);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [activeCharacter]);

  const clearMemory = useCallback(async () => {
    if (!activeCharacter) return;
    await leadershipAIService.clearMemories(activeCharacter);
    setMemories([]);
    setStatusMessage('Private memory cleared.');
  }, [activeCharacter]);

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    messages,
    memories,
    config,
    readiness,
    isGenerating,
    statusMessage,
    errorMessage,
    sendMessage,
    stopGeneration,
    resetChat,
    clearMemory,
    clearError,
    reload: () => void reloadCharacterState(activeCharacter),
  };
}
