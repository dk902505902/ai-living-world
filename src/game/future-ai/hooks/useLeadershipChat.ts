import { useCallback, useEffect, useRef, useState } from 'react';
import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { analyzeWorldOwnerOrder } from '../actions/VillageActionRegistry';
import {
  PendingVillageOrder,
  VillageActionExecutionResult,
} from '../actions/VillageActionTypes';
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
  const [isExecutingOrder, setIsExecutingOrder] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingVillageOrder | null>(null);
  const [unsupportedOrderNotice, setUnsupportedOrderNotice] = useState<string | null>(null);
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
    if (!activeCharacter) {
      setPendingOrder(null);
      setUnsupportedOrderNotice(null);
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setPendingOrder(null);
    setUnsupportedOrderNotice(null);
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

      // Evaluate allowlisted World Owner orders deterministically (never auto-executes)
      const orderAnalysis = analyzeWorldOwnerOrder(activeCharacter, trimmed, hud.villageState);
      setPendingOrder(null);
      setUnsupportedOrderNotice(null);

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
        if (orderAnalysis.proposal) {
          setPendingOrder(orderAnalysis.proposal);
        } else if (orderAnalysis.unsupportedNotice) {
          setUnsupportedOrderNotice(orderAnalysis.unsupportedNotice);
        }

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

  const confirmPendingOrder = useCallback(
    async (
      hud: EngineHudSnapshot,
      executor: (order: PendingVillageOrder) => Promise<VillageActionExecutionResult>
    ) => {
      if (!activeCharacter || !pendingOrder || isExecutingOrder) return;
      const order = pendingOrder;
      setIsExecutingOrder(true);
      setErrorMessage(null);
      try {
        const res = await executor(order);
        if (res.ok) {
          await leadershipAIService.recordConfirmedOrderExecution({
            characterId: activeCharacter,
            title: order.title,
            summary: res.summary,
            day: hud.clock?.dayCount ?? 1,
            time: hud.clock?.formattedTime ?? '09:30',
          });
          setPendingOrder(null);
          setStatusMessage(res.summary);
          await reloadCharacterState(activeCharacter);
        } else {
          setPendingOrder(null);
          setUnsupportedOrderNotice(res.summary);
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to execute village order.');
      } finally {
        setIsExecutingOrder(false);
      }
    },
    [activeCharacter, pendingOrder, isExecutingOrder, reloadCharacterState]
  );

  const cancelPendingOrder = useCallback(() => {
    setPendingOrder(null);
    setStatusMessage('Order cancelled — no changes were made to Oakridge Village.');
  }, []);

  const dismissUnsupportedNotice = useCallback(() => {
    setUnsupportedOrderNotice(null);
  }, []);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const resetChat = useCallback(async () => {
    if (!activeCharacter) return;
    abortRef.current?.abort();
    await leadershipAIService.clearHistory(activeCharacter);
    setMessages([]);
    setPendingOrder(null);
    setUnsupportedOrderNotice(null);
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
    isExecutingOrder,
    pendingOrder,
    unsupportedOrderNotice,
    statusMessage,
    errorMessage,
    sendMessage,
    confirmPendingOrder,
    cancelPendingOrder,
    dismissUnsupportedNotice,
    stopGeneration,
    resetChat,
    clearMemory,
    clearError,
    reload: () => void reloadCharacterState(activeCharacter),
  };
}
