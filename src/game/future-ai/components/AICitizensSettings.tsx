import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, RefreshCw, Save, Shield, Trash2, Wifi } from 'lucide-react';
import { leadershipAIService } from '../leadership/LeadershipAIService';
import { aiProviderManager, AIProviderSnapshot } from '../manager/AIProviderManager';
import {
  CharacterAIConfig,
  LEADERSHIP_PROFILES,
  LeadershipCharacterId,
} from '../types/LeadershipAITypes';

const CHARACTER_ORDER: LeadershipCharacterId[] = ['mayor', 'commander'];

interface CharacterCardState {
  draft: CharacterAIConfig;
  fallbackText: string;
  memoryCount: number;
  chatCount: number;
  testing: boolean;
  saving: boolean;
  feedback: { ok: boolean; text: string } | null;
}

/**
 * Independent AI configuration panel for Mayor Aldric and Commander Lyra.
 * Each leader can bind to their own Provider, API Key (or Primary/Fallback auto),
 * Model ID, Fallback Models, Max Tokens, and Temperature without modifying AETHER.
 */
export const AICitizensSettings: React.FC<{ onOpenProvidersTab?: () => void }> = ({
  onOpenProvidersTab,
}) => {
  const [providerSnap, setProviderSnap] = useState<AIProviderSnapshot>(() =>
    aiProviderManager.getSnapshot()
  );
  const [cards, setCards] = useState<Record<LeadershipCharacterId, CharacterCardState> | null>(
    null
  );

  const loadAll = async () => {
    await aiProviderManager.initialize();
    const [configs, mayorMems, cmdMems, mayorChat, cmdChat] = await Promise.all([
      leadershipAIService.getAllConfigs(),
      leadershipAIService.getMemories('mayor'),
      leadershipAIService.getMemories('commander'),
      leadershipAIService.getHistory('mayor'),
      leadershipAIService.getHistory('commander'),
    ]);

    setCards({
      mayor: {
        draft: configs.mayor,
        fallbackText: configs.mayor.fallbackModels.join(', '),
        memoryCount: mayorMems.length,
        chatCount: mayorChat.length,
        testing: false,
        saving: false,
        feedback: null,
      },
      commander: {
        draft: configs.commander,
        fallbackText: configs.commander.fallbackModels.join(', '),
        memoryCount: cmdMems.length,
        chatCount: cmdChat.length,
        testing: false,
        saving: false,
        feedback: null,
      },
    });
  };

  useEffect(() => {
    void loadAll();
    const unsub = aiProviderManager.subscribe(setProviderSnap);
    return () => unsub();
  }, []);

  if (!cards) {
    return <p className="text-xs text-slate-400">Loading AI Citizens settings...</p>;
  }

  const updateDraft = (
    charId: LeadershipCharacterId,
    patch: Partial<CharacterAIConfig>
  ) => {
    setCards((prev) =>
      prev
        ? {
            ...prev,
            [charId]: {
              ...prev[charId],
              draft: { ...prev[charId].draft, ...patch },
              feedback: null,
            },
          }
        : prev
    );
  };

  const handleSave = async (charId: LeadershipCharacterId) => {
    const card = cards[charId];
    const parsedFallbacks = card.fallbackText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    setCards((prev) =>
      prev ? { ...prev, [charId]: { ...prev[charId], saving: true, feedback: null } } : prev
    );
    try {
      const saved = await leadershipAIService.saveConfig({
        ...card.draft,
        fallbackModels: parsedFallbacks,
      });
      setCards((prev) =>
        prev
          ? {
              ...prev,
              [charId]: {
                ...prev[charId],
                draft: saved,
                fallbackText: saved.fallbackModels.join(', '),
                saving: false,
                feedback: { ok: true, text: 'Saved locally in IndexedDB.' },
              },
            }
          : prev
      );
    } catch (err) {
      setCards((prev) =>
        prev
          ? {
              ...prev,
              [charId]: {
                ...prev[charId],
                saving: false,
                feedback: {
                  ok: false,
                  text: err instanceof Error ? err.message : 'Failed to save settings.',
                },
              },
            }
          : prev
      );
    }
  };

  const handleTest = async (charId: LeadershipCharacterId) => {
    const card = cards[charId];
    const parsedFallbacks = card.fallbackText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const candidate: CharacterAIConfig = {
      ...card.draft,
      fallbackModels: parsedFallbacks,
    };

    setCards((prev) =>
      prev ? { ...prev, [charId]: { ...prev[charId], testing: true, feedback: null } } : prev
    );
    try {
      const res = await leadershipAIService.testConnection(charId, candidate);
      setCards((prev) =>
        prev
          ? {
              ...prev,
              [charId]: {
                ...prev[charId],
                draft: res.updatedConfig,
                testing: false,
                feedback: { ok: res.ok, text: res.message },
              },
            }
          : prev
      );
    } catch (err) {
      setCards((prev) =>
        prev
          ? {
              ...prev,
              [charId]: {
                ...prev[charId],
                testing: false,
                feedback: {
                  ok: false,
                  text: err instanceof Error ? err.message : 'Connection test failed.',
                },
              },
            }
          : prev
      );
    }
  };

  const handleClearMemory = async (charId: LeadershipCharacterId) => {
    await leadershipAIService.clearMemories(charId);
    setCards((prev) =>
      prev
        ? {
            ...prev,
            [charId]: {
              ...prev[charId],
              memoryCount: 0,
              feedback: { ok: true, text: 'Private memory cleared (AETHER & API keys untouched).' },
            },
          }
        : prev
    );
  };

  const handleClearChat = async (charId: LeadershipCharacterId) => {
    await leadershipAIService.clearHistory(charId);
    setCards((prev) =>
      prev
        ? {
            ...prev,
            [charId]: {
              ...prev[charId],
              chatCount: 0,
              feedback: { ok: true, text: 'Conversation cleared (AETHER & API keys untouched).' },
            },
          }
        : prev
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg bg-[#14192d] border border-amber-200/20 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-amber-100">
            Independent Village Leadership AI
          </h3>
          {onOpenProvidersTab && (
            <button
              type="button"
              onClick={onOpenProvidersTab}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
            >
              Manage Providers &amp; Keys
            </button>
          )}
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Configure Mayor Aldric and Commander Lyra independently. Each leader keeps separate private
          memory and chat history in local browser IndexedDB. API keys are never sent to Render.
        </p>
      </div>

      {CHARACTER_ORDER.map((charId) => {
        const meta = LEADERSHIP_PROFILES[charId];
        const card = cards[charId];
        const draft = card.draft;
        const resolvedProviderId =
          draft.providerId ?? providerSnap.preferences.activeProviderId ?? '';
        const providerKeys = providerSnap.safeKeys.filter(
          (k) => k.providerId === resolvedProviderId
        );
        const isMayor = charId === 'mayor';

        return (
          <section
            key={charId}
            className={`rounded-xl bg-[#121629] border p-3.5 sm:p-4 space-y-3.5 ${
              isMayor ? 'border-amber-400/30' : 'border-rose-400/30'
            }`}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isMayor ? (
                  <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Shield className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <div>
                  <h4 className="font-display text-sm font-semibold text-amber-50">
                    {meta.name}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {meta.roleTitle} · {meta.station}
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer min-h-[36px]">
                <span>AI Enabled</span>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => updateDraft(charId, { enabled: e.target.checked })}
                  className="h-4 w-4 accent-amber-500 cursor-pointer"
                />
              </label>
            </div>

            {/* Provider & Key selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs text-slate-300">Provider</span>
                <select
                  value={draft.providerId ?? ''}
                  onChange={(e) =>
                    updateDraft(charId, {
                      providerId: e.target.value || null,
                      preferredKeyId: null,
                    })
                  }
                  className="w-full min-h-[42px] rounded-lg bg-[#0b0e1c] border border-white/15 px-3 text-xs text-slate-100 focus:border-amber-400 outline-none"
                >
                  <option value="">Follow Active Global Provider</option>
                  {providerSnap.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName} ({p.adapterType})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="text-xs text-slate-300">API Key Selection</span>
                <select
                  value={draft.preferredKeyId ?? ''}
                  onChange={(e) =>
                    updateDraft(charId, { preferredKeyId: e.target.value || null })
                  }
                  className="w-full min-h-[42px] rounded-lg bg-[#0b0e1c] border border-white/15 px-3 text-xs text-slate-100 focus:border-amber-400 outline-none"
                >
                  <option value="">Auto (Primary + Fallback Keys)</option>
                  {providerKeys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label} ({k.maskedKey})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Primary & Fallback Model IDs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-xs text-slate-300">
                  Primary Model ID (blank = inherit provider)
                </span>
                <input
                  type="text"
                  value={draft.modelId}
                  onChange={(e) => updateDraft(charId, { modelId: e.target.value })}
                  placeholder="e.g. openai/gpt-4o-mini or blank"
                  className="w-full min-h-[42px] rounded-lg bg-[#0b0e1c] border border-white/15 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 outline-none"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-xs text-slate-300">Fallback Model IDs (comma-separated)</span>
                <input
                  type="text"
                  value={card.fallbackText}
                  onChange={(e) =>
                    setCards((prev) =>
                      prev
                        ? {
                            ...prev,
                            [charId]: { ...prev[charId], fallbackText: e.target.value },
                          }
                        : prev
                    )
                  }
                  placeholder="optional fallback models"
                  className="w-full min-h-[42px] rounded-lg bg-[#0b0e1c] border border-white/15 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 outline-none"
                />
              </label>
            </div>

            {/* Sliders & Fallback Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Max Reply Tokens</span>
                  <span className="font-mono-num text-amber-300">{draft.maxTokens}</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={400}
                  step={20}
                  value={draft.maxTokens}
                  onChange={(e) => updateDraft(charId, { maxTokens: Number(e.target.value) })}
                  className="fantasy-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Temperature</span>
                  <span className="font-mono-num text-amber-300">
                    {draft.temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.2}
                  step={0.05}
                  value={draft.temperature}
                  onChange={(e) => updateDraft(charId, { temperature: Number(e.target.value) })}
                  className="fantasy-slider w-full"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={draft.fallbackEnabled}
                  onChange={(e) => updateDraft(charId, { fallbackEnabled: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
                <span>Allow fallback keys &amp; fallback models on error/429</span>
              </label>

              <span className="text-[11px] text-slate-400">
                Memory: <strong className="text-slate-200">{card.memoryCount}</strong> · Chat:{' '}
                <strong className="text-slate-200">{card.chatCount}</strong>
              </span>
            </div>

            {/* Mayor-only bounded autonomous Mayor-Commander talk toggle (OFF by default) */}
            {isMayor && (
              <div className="rounded-lg bg-[#0c1020] border border-white/10 p-2.5 space-y-2">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      Bounded Mayor–Commander Briefings (OFF by default)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Allows a single bounded 2-message coordination exchange per trigger with strict
                      daily cap to protect API token budget.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.autoTalkEnabled}
                    onChange={(e) => updateDraft('mayor', { autoTalkEnabled: e.target.checked })}
                    className="h-4 w-4 accent-amber-500 shrink-0"
                  />
                </label>
                {draft.autoTalkEnabled && (
                  <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-white/10">
                    <span className="text-slate-300">Daily Briefing Limit</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={draft.dailyAutoTalkLimit}
                      onChange={(e) =>
                        updateDraft('mayor', {
                          dailyAutoTalkLimit: Math.max(1, Math.min(6, Number(e.target.value) || 2)),
                        })
                      }
                      className="w-16 rounded bg-[#141a30] border border-white/15 px-2 py-1 text-center font-mono-num text-amber-200"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={card.saving}
                onClick={() => void handleSave(charId)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{card.saving ? 'Saving...' : 'Save'}</span>
              </button>

              <button
                type="button"
                disabled={card.testing}
                onClick={() => void handleTest(charId)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1b2240] hover:bg-[#242d52] border border-cyan-300/30 text-cyan-100 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                {card.testing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                <span>{card.testing ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleClearChat(charId)}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#161a2c] border border-white/10 text-slate-300 hover:text-white text-xs flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Chat</span>
              </button>

              <button
                type="button"
                onClick={() => void handleClearMemory(charId)}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#161a2c] border border-white/10 text-slate-300 hover:text-white text-xs flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Memory</span>
              </button>
            </div>

            {card.feedback && (
              <div
                className={`rounded-lg px-3 py-2 text-xs flex items-center gap-2 ${
                  card.feedback.ok
                    ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200'
                    : 'bg-rose-500/15 border border-rose-400/30 text-rose-200'
                }`}
              >
                {card.feedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{card.feedback.text}</span>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
