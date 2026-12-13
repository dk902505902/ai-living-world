import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { aiCompanionService } from '../companion/AICompanionService';
import { aiProviderManager, AIProviderSnapshot } from '../manager/AIProviderManager';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { ProviderConnectionStatus } from '../types/AIProviderTypes';

export interface CompanionReadinessView {
  ready: boolean;
  reason: string | null;
  aiEnabled: boolean;
  isOnline: boolean;
  providerName: string | null;
  modelId: string | null;
  connectionStatus: ProviderConnectionStatus | 'unconfigured';
}

export function useAICompanion() {
  const isOnline = useOnlineStatus();
  const [providerSnapshot, setProviderSnapshot] = useState<AIProviderSnapshot>(() =>
    aiProviderManager.getSnapshot()
  );
  const [messages, setMessages] = useState<AIConversationMessage[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const reloadHistory = useCallback(async () => {
    const history = await aiCompanionService.loadHistory();
    setMessages(history);
  }, []);

  useEffect(() => {
    const unsub = aiProviderManager.subscribe((next) => {
      setProviderSnapshot(next);
    });
    void aiProviderManager.initialize().then(() => reloadHistory());

    return () => {
      unsub();
      abortControllerRef.current?.abort();
    };
  }, [reloadHistory]);

  const readiness = useMemo<CompanionReadinessView>(() => {
    const prefs = providerSnapshot.preferences;
    const activeProvider =
      providerSnapshot.providers.find((p) => p.id === prefs.activeProviderId) ?? null;

    if (!prefs.aiEnabled) {
      return {
        ready: false,
        reason: 'AI Companion is disabled in AI Settings.',
        aiEnabled: false,
        isOnline,
        providerName: activeProvider?.displayName ?? null,
        modelId: activeProvider?.modelId.trim() || null,
        connectionStatus: 'unconfigured',
      };
    }

    if (!isOnline) {
      return {
        ready: false,
        reason: 'You are offline. Reconnect to chat with AETHER.',
        aiEnabled: true,
        isOnline: false,
        providerName: activeProvider?.displayName ?? null,
        modelId: activeProvider?.modelId.trim() || null,
        connectionStatus: activeProvider?.connectionStatus ?? 'unconfigured',
      };
    }

    const check = aiProviderManager.isReadyForChat();
    return {
      ready: check.ready,
      reason: check.reason ?? null,
      aiEnabled: true,
      isOnline: true,
      providerName: activeProvider?.displayName ?? null,
      modelId: activeProvider?.modelId.trim() || null,
      connectionStatus: activeProvider ? activeProvider.connectionStatus : 'unconfigured',
    };
  }, [providerSnapshot, isOnline]);

  const sendMessage = useCallback(
    async (userText: string, hud: EngineHudSnapshot): Promise<boolean> => {
      const trimmed = userText.trim();
      if (!trimmed || isGenerating) return false;

      setErrorMessage(null);
      setIsGenerating(true);
      setStatusMessage('AETHER is thinking...');

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await aiCompanionService.sendMessage({
          userText: trimmed,
          hud,
          signal: controller.signal,
          onUserMessageSaved: (updated) => setMessages(updated),
          onStatusUpdate: (status) => setStatusMessage(status),
        });

        setMessages(result.messages);
        if (result.error) {
          setErrorMessage(result.error);
          return false;
        }
        return !result.aborted;
      } finally {
        abortControllerRef.current = null;
        setIsGenerating(false);
        setStatusMessage(null);
      }
    },
    [isGenerating]
  );

  const stopGeneration = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  const resetConversation = useCallback(async () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setErrorMessage(null);
    setStatusMessage(null);
    const cleared = await aiCompanionService.resetConversation();
    setMessages(cleared);
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const companionName = providerSnapshot.preferences.companionName?.trim() || 'AETHER';

  return {
    companionName,
    messages,
    isGenerating,
    statusMessage,
    errorMessage,
    readiness,
    sendMessage,
    stopGeneration,
    resetConversation,
    reloadHistory,
    clearError,
  };
}
