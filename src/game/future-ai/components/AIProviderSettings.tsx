import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  aiProviderManager,
  AIProviderSnapshot,
} from '../manager/AIProviderManager';
import {
  AIProviderConfig,
  ProviderAdapterType,
  SafeAPIKeyView,
} from '../types/AIProviderTypes';

interface AIProviderSettingsProps {
  onAllAIDataCleared?: () => void;
}

const KEY_STATUS_LABELS: Record<SafeAPIKeyView['status'], { text: string; tone: string }> = {
  active: { text: 'Active', tone: 'text-emerald-300' },
  rate_limited: { text: 'Rate Limited', tone: 'text-amber-300' },
  invalid: { text: 'Invalid Key', tone: 'text-red-300' },
  insufficient_balance: { text: 'No Credits', tone: 'text-red-300' },
  temporary_error: { text: 'Temp Error', tone: 'text-amber-300' },
};

export const AIProviderSettings: React.FC<AIProviderSettingsProps> = ({
  onAllAIDataCleared,
}) => {
  const [snap, setSnap] = useState<AIProviderSnapshot>(() =>
    aiProviderManager.getSnapshot()
  );

  // Selected provider being edited
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [draft, setDraft] = useState<AIProviderConfig | null>(null);
  const [newFallbackModel, setNewFallbackModel] = useState('');

  // Add new provider form
  const [addingProvider, setAddingProvider] = useState(false);
  const [newProvName, setNewProvName] = useState('');
  const [newProvAdapter, setNewProvAdapter] =
    useState<ProviderAdapterType>('openrouter');
  const [newProvUrl, setNewProvUrl] = useState('');
  const [newProvModel, setNewProvModel] = useState('');

  // Add / Edit API key form
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [newKeyPrimary, setNewKeyPrimary] = useState(false);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [editKeyLabel, setEditKeyLabel] = useState('');
  const [editKeySecret, setEditKeySecret] = useState('');

  // Feedback & confirmation states
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteProvider, setConfirmDeleteProvider] = useState(false);

  useEffect(() => {
    void aiProviderManager.initialize();
    return aiProviderManager.subscribe((next) => setSnap(next));
  }, []);

  // Keep selectedProviderId synchronized with available providers
  useEffect(() => {
    if (!snap.initialized) return;
    if (
      selectedProviderId &&
      snap.providers.some((p) => p.id === selectedProviderId)
    ) {
      return;
    }
    const preferred =
      snap.preferences.activeProviderId || snap.providers[0]?.id || '';
    setSelectedProviderId(preferred);
  }, [snap.initialized, snap.providers, snap.preferences.activeProviderId, selectedProviderId]);

  const selectedProvider = useMemo(
    () => snap.providers.find((p) => p.id === selectedProviderId) ?? null,
    [snap.providers, selectedProviderId]
  );

  useEffect(() => {
    if (selectedProvider) {
      setDraft({ ...selectedProvider, fallbackModels: [...selectedProvider.fallbackModels] });
      setConfirmDeleteProvider(false);
      setEditingKeyId(null);
    } else {
      setDraft(null);
    }
  }, [selectedProvider]);

  const providerKeys = useMemo(
    () => snap.safeKeys.filter((k) => k.providerId === selectedProviderId),
    [snap.safeKeys, selectedProviderId]
  );

  const showFeedback = (tone: 'ok' | 'err', text: string) => {
    setFeedback({ tone, text });
  };

  const handleSaveProvider = async () => {
    if (!draft) return;
    try {
      await aiProviderManager.saveProvider(draft);
      showFeedback('ok', `Saved settings for ${draft.displayName}.`);
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Unable to save provider settings.'
      );
    }
  };

  const handleAddProvider = async () => {
    if (!newProvName.trim()) {
      showFeedback('err', 'Enter a provider display name.');
      return;
    }
    try {
      const created = await aiProviderManager.addProvider({
        displayName: newProvName.trim(),
        adapterType: newProvAdapter,
        baseUrl: newProvUrl.trim(),
        modelId: newProvModel.trim(),
      });
      setSelectedProviderId(created.id);
      setAddingProvider(false);
      setNewProvName('');
      setNewProvUrl('');
      setNewProvModel('');
      showFeedback('ok', `Added provider "${created.displayName}".`);
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Unable to add provider.'
      );
    }
  };

  const handleDeleteProvider = async () => {
    if (!selectedProvider) return;
    const name = selectedProvider.displayName;
    await aiProviderManager.deleteProvider(selectedProvider.id);
    setConfirmDeleteProvider(false);
    showFeedback('ok', `Deleted provider "${name}" and its keys.`);
  };

  const handleAddFallbackModel = () => {
    if (!draft) return;
    const trimmed = newFallbackModel.trim();
    if (!trimmed) return;
    if (trimmed === draft.modelId.trim() || draft.fallbackModels.includes(trimmed)) {
      setNewFallbackModel('');
      return;
    }
    setDraft({
      ...draft,
      fallbackModels: [...draft.fallbackModels, trimmed],
    });
    setNewFallbackModel('');
  };

  const handleRemoveFallbackModel = (modelToRemove: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      fallbackModels: draft.fallbackModels.filter((m) => m !== modelToRemove),
    });
  };

  const handleAddKey = async () => {
    if (!selectedProvider) return;
    if (!newKeyValue.trim()) {
      showFeedback('err', 'Paste an API key before adding.');
      return;
    }
    try {
      await aiProviderManager.addApiKey({
        providerId: selectedProvider.id,
        label: newKeyLabel.trim(),
        apiKey: newKeyValue.trim(),
        isPrimary: newKeyPrimary || providerKeys.length === 0,
      });
      setNewKeyLabel('');
      setNewKeyValue('');
      setNewKeyPrimary(false);
      showFeedback('ok', 'API key saved locally in IndexedDB and masked.');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Could not store API key.'
      );
    }
  };

  const handleSaveEditedKey = async () => {
    if (!editingKeyId) return;
    try {
      await aiProviderManager.updateApiKey(editingKeyId, {
        label: editKeyLabel,
        newApiKey: editKeySecret.trim() ? editKeySecret.trim() : undefined,
      });
      setEditingKeyId(null);
      setEditKeyLabel('');
      setEditKeySecret('');
      showFeedback('ok', 'Updated API key entry.');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Unable to update API key.'
      );
    }
  };

  const handleTestConnection = async () => {
    if (!draft) return;
    setTesting(true);
    setFeedback(null);
    try {
      // Persist latest draft fields before testing
      await aiProviderManager.saveProvider(draft);
      const res = await aiProviderManager.testProviderConnection(draft.id);
      showFeedback(res.ok ? 'ok' : 'err', res.message);
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Connection test failed.'
      );
    } finally {
      setTesting(false);
    }
  };

  const handleClearAllAIData = async () => {
    try {
      await aiProviderManager.deleteAllLocalAIData();
      setConfirmClearAll(false);
      onAllAIDataCleared?.();
      showFeedback('ok', 'All local AI providers, keys, and chat history were deleted.');
    } catch (err) {
      showFeedback(
        'err',
        err instanceof Error ? err.message : 'Failed to clear local AI data.'
      );
    }
  };

  return (
    <div className="space-y-5 allow-text-select">
      {/* Local IndexedDB Security Warning */}
      <div className="rounded-lg bg-[#1d1410] border border-amber-500/40 p-3.5 text-xs text-amber-100/90 leading-relaxed flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold text-amber-200">
            Local Browser Storage Notice (IndexedDB)
          </div>
          <p className="mt-1 text-amber-100/80">
            API keys stay exclusively in your browser&apos;s local IndexedDB and connect directly to your chosen HTTPS provider—never sent to Render or stored in source code. IndexedDB is not a hardware vault: malicious scripts on this origin or anyone with access to this browser profile could read stored keys.
          </p>
        </div>
      </div>

      {!snap.storageAvailable && (
        <div className="rounded-lg bg-red-950/60 border border-red-400/40 p-3 text-xs text-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{snap.storageError || 'IndexedDB is unavailable in this browser.'}</span>
        </div>
      )}

      {/* AI Enabled Master Toggle & Active Provider */}
      <div className="space-y-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
          <div>
            <div className="text-sm font-medium text-slate-100">
              Enable AI Companion (AETHER)
            </div>
            <div className="text-xs text-slate-400">
              Game remains fully playable offline when AI is disabled
            </div>
          </div>
          <input
            type="checkbox"
            checked={snap.preferences.aiEnabled}
            onChange={(e) =>
              void aiProviderManager.updatePreferences({
                aiEnabled: e.target.checked,
              })
            }
            className="h-5 w-5 accent-amber-500 cursor-pointer shrink-0"
          />
        </label>

        {/* Reply Token Limit */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Max Reply Length (tokens)</span>
            <span className="font-mono-num text-amber-300">
              {snap.preferences.maxReplyTokens} tokens
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={360}
            step={20}
            value={snap.preferences.maxReplyTokens}
            onChange={(e) =>
              void aiProviderManager.updatePreferences({
                maxReplyTokens: Number(e.target.value),
              })
            }
            className="fantasy-slider w-full"
          />
        </div>

        {/* Companion Personality / System Instructions */}
        <div className="space-y-1.5">
          <label className="block text-xs text-slate-300">
            Companion Instructions (AETHER)
          </label>
          <textarea
            rows={2}
            value={snap.preferences.companionPersonality}
            onChange={(e) =>
              void aiProviderManager.updatePreferences({
                companionPersonality: e.target.value,
              })
            }
            className="w-full rounded-lg bg-[#14192e] border border-white/15 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400/60"
          />
        </div>
      </div>

      <hr className="border-white/10" />

      {/* Provider Selector & Add Provider */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-amber-100">AI Providers</h3>
          <button
            type="button"
            onClick={() => setAddingProvider((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#171d36] border border-amber-300/30 text-xs font-medium text-amber-200 hover:bg-[#1e2646] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Provider</span>
          </button>
        </div>

        {addingProvider && (
          <div className="rounded-lg bg-[#13182c] border border-amber-300/25 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-200">New AI Provider</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Display Name (e.g. OpenRouter)"
                value={newProvName}
                onChange={(e) => setNewProvName(e.target.value)}
                className="min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <select
                value={newProvAdapter}
                onChange={(e) =>
                  setNewProvAdapter(e.target.value as ProviderAdapterType)
                }
                className="min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="openrouter">OpenRouter (OpenAI-Compatible)</option>
                <option value="openai-compatible">Custom OpenAI-Compatible</option>
              </select>
            </div>
            <input
              type="url"
              placeholder="HTTPS Base URL (e.g. https://openrouter.ai/api/v1)"
              value={newProvUrl}
              onChange={(e) => setNewProvUrl(e.target.value)}
              className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
            />
            <input
              type="text"
              placeholder="Primary Model ID (e.g. meta-llama/llama-3.1-8b-instruct:free)"
              value={newProvModel}
              onChange={(e) => setNewProvModel(e.target.value)}
              className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingProvider(false)}
                className="min-h-[38px] px-3 py-1.5 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleAddProvider()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-500 text-[#0b0d17] text-xs font-semibold"
              >
                Create Provider
              </button>
            </div>
          </div>
        )}

        {/* Provider Tabs */}
        {snap.providers.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {snap.providers.map((prov) => {
              const isSelected = prov.id === selectedProviderId;
              const isActive = snap.preferences.activeProviderId === prov.id;
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setSelectedProviderId(prov.id)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                      : 'bg-[#14192e] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <span>{prov.displayName}</span>
                  {isActive && (
                    <span className="text-[10px] text-cyan-300 font-semibold">
                      · Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Provider Configuration Editor */}
      {draft && selectedProvider && (
        <div className="space-y-4 rounded-xl bg-[#121629] border border-white/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              {selectedProvider.connectionStatus === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : selectedProvider.connectionStatus === 'error' ? (
                <XCircle className="w-4 h-4 text-red-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              )}
              <span className="font-medium text-slate-200">
                Status:{' '}
                {selectedProvider.connectionStatus === 'connected'
                  ? 'Connected'
                  : selectedProvider.connectionStatus === 'testing'
                  ? 'Testing...'
                  : selectedProvider.connectionStatus === 'error'
                  ? 'Connection Error'
                  : 'Untested'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {snap.preferences.activeProviderId !== draft.id ? (
                <button
                  type="button"
                  onClick={() =>
                    void aiProviderManager.updatePreferences({
                      activeProviderId: draft.id,
                    })
                  }
                  className="min-h-[36px] px-2.5 py-1 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 whitespace-nowrap"
                >
                  Set Active Provider
                </button>
              ) : (
                <span className="text-xs font-medium text-cyan-300">
                  Active Provider
                </span>
              )}

              <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) =>
                    setDraft({ ...draft, enabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-amber-500"
                />
                <span>Enabled</span>
              </label>
            </div>
          </div>

          {selectedProvider.lastError && (
            <div className="rounded-lg bg-red-950/50 border border-red-400/30 px-3 py-2 text-xs text-red-200 leading-relaxed">
              {selectedProvider.lastError}
            </div>
          )}

          {/* Core Provider Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs text-slate-300">Provider Name</label>
              <input
                type="text"
                value={draft.displayName}
                onChange={(e) =>
                  setDraft({ ...draft, displayName: e.target.value })
                }
                className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-slate-300">Adapter Type</label>
              <select
                value={draft.adapterType}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    adapterType: e.target.value as ProviderAdapterType,
                  })
                }
                className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="openai-compatible">OpenAI-Compatible</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-slate-300">
              HTTPS API Base URL
            </label>
            <input
              type="url"
              placeholder="e.g. https://openrouter.ai/api/v1"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-slate-300">
              Primary Model ID
            </label>
            <input
              type="text"
              placeholder="Enter any model ID supported by your provider"
              value={draft.modelId}
              onChange={(e) => setDraft({ ...draft, modelId: e.target.value })}
              className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Fallback Models List (Extra Rule #3) */}
          <div className="space-y-2">
            <div>
              <div className="text-xs font-medium text-slate-200">
                Fallback Models (used on 429 rate limit or model outage)
              </div>
              <div className="text-[11px] text-slate-400">
                On HTTP 429, AI waits for Retry-After first; if still limited, it switches to the next fallback model and notifies you.
              </div>
            </div>

            {draft.fallbackModels.length > 0 && (
              <div className="space-y-1.5">
                {draft.fallbackModels.map((model, idx) => (
                  <div
                    key={model}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#0b0e1a] border border-white/10 px-3 py-1.5 text-xs"
                  >
                    <span className="font-mono-num text-slate-200 truncate">
                      {idx + 1}. {model}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFallbackModel(model)}
                      aria-label={`Remove fallback model ${model}`}
                      className="h-8 w-8 rounded flex items-center justify-center text-slate-400 hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add fallback model ID..."
                value={newFallbackModel}
                onChange={(e) => setNewFallbackModel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddFallbackModel();
                  }
                }}
                className="flex-1 min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleAddFallbackModel}
                className="min-h-[40px] px-3 rounded-lg bg-[#1b223d] border border-white/15 text-xs font-medium text-amber-200 hover:bg-[#232c4f] whitespace-nowrap"
              >
                Add Model
              </button>
            </div>
          </div>

          {/* Timeout & Retry Limits */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs text-slate-300">
                Timeout (seconds)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                value={Math.round(draft.timeoutMs / 1000)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    timeoutMs: Math.max(5, Math.min(60, Number(e.target.value) || 25)) * 1000,
                  })
                }
                className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs font-mono-num text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs text-slate-300">
                Max Retries (0–3)
              </label>
              <input
                type="number"
                min={0}
                max={3}
                value={draft.maxRetries}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxRetries: Math.max(0, Math.min(3, Number(e.target.value) || 0)),
                  })
                }
                className="w-full min-h-[40px] rounded-lg bg-[#0b0e1a] border border-white/15 px-3 text-xs font-mono-num text-slate-100"
              />
            </div>
          </div>

          {/* Save & Test Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleSaveProvider()}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Provider</span>
            </button>

            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestConnection()}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              {testing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>

            {snap.providers.length > 1 && (
              <div className="ml-auto">
                {confirmDeleteProvider ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDeleteProvider()}
                      className="min-h-[38px] px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProvider(false)}
                      className="min-h-[38px] px-2 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteProvider(true)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-950/50 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <hr className="border-white/10" />

          {/* API Keys Collection (Masked) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-300" />
              <h4 className="text-xs font-semibold text-amber-100">
                API Keys ({providerKeys.length})
              </h4>
            </div>

            {providerKeys.length === 0 ? (
              <p className="text-xs text-slate-400">
                No API keys saved for this provider yet. Add a primary key below.
              </p>
            ) : (
              <div className="space-y-2">
                {providerKeys.map((k) => {
                  const statusMeta = KEY_STATUS_LABELS[k.status];
                  const isEditing = editingKeyId === k.id;
                  return (
                    <div
                      key={k.id}
                      className="rounded-lg bg-[#0b0e1a] border border-white/10 p-3 space-y-2"
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            placeholder="Key label"
                            value={editKeyLabel}
                            onChange={(e) => setEditKeyLabel(e.target.value)}
                            className="w-full min-h-[38px] rounded bg-[#14192e] border border-white/15 px-2.5 text-xs text-slate-100"
                          />
                          <input
                            type="password"
                            autoComplete="off"
                            placeholder="Leave blank to keep existing key, or paste replacement"
                            value={editKeySecret}
                            onChange={(e) => setEditKeySecret(e.target.value)}
                            className="w-full min-h-[38px] rounded bg-[#14192e] border border-white/15 px-2.5 text-xs text-slate-100"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingKeyId(null)}
                              className="min-h-[36px] px-2.5 text-xs text-slate-400"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveEditedKey()}
                              className="min-h-[36px] px-3 rounded bg-amber-500 text-[#0b0d17] text-xs font-semibold"
                            >
                              Update Key
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-slate-100">
                                  {k.label}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">
                                  ·
                                </span>
                                <span className="font-mono-num text-slate-400">
                                  {k.maskedKey}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className={k.isPrimary ? 'text-amber-300 font-medium' : 'text-slate-400'}>
                                  {k.isPrimary ? 'Primary' : 'Fallback'}
                                </span>
                                <span aria-hidden="true" className="text-slate-600">
                                  ·
                                </span>
                                <span className={statusMeta.tone}>{statusMeta.text}</span>
                                {!k.enabled && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-600">
                                      ·
                                    </span>
                                    <span className="text-slate-500">Disabled</span>
                                  </>
                                )}
                              </div>
                              {k.lastError && (
                                <p className="mt-1 text-[11px] text-red-300/90 leading-snug">
                                  {k.lastError}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {!k.isPrimary && (
                                <button
                                  type="button"
                                  title="Set as Primary Key"
                                  onClick={() =>
                                    void aiProviderManager.updateApiKey(k.id, {
                                      isPrimary: true,
                                    })
                                  }
                                  className="h-9 w-9 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-amber-300"
                                >
                                  <Star className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {k.status !== 'active' && (
                                <button
                                  type="button"
                                  title="Reset Key Status"
                                  onClick={() =>
                                    void aiProviderManager.resetApiKeyStatus(k.id)
                                  }
                                  className="h-9 w-9 rounded-md hover:bg-white/10 flex items-center justify-center text-amber-300"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Edit Key"
                                onClick={() => {
                                  setEditingKeyId(k.id);
                                  setEditKeyLabel(k.label);
                                  setEditKeySecret('');
                                }}
                                className="h-9 w-9 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete Key"
                                onClick={() =>
                                  void aiProviderManager.deleteApiKey(k.id)
                                }
                                className="h-9 w-9 rounded-md hover:bg-red-950/60 flex items-center justify-center text-slate-400 hover:text-red-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={k.enabled}
                              onChange={(e) =>
                                void aiProviderManager.updateApiKey(k.id, {
                                  enabled: e.target.checked,
                                })
                              }
                              className="h-3.5 w-3.5 accent-amber-500"
                            />
                            <span>Key Enabled</span>
                          </label>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add New Key Form */}
            <div className="rounded-lg bg-[#0b0e1a] border border-white/10 p-3 space-y-2.5">
              <div className="text-xs font-medium text-slate-200">
                Add API Key (Primary or Fallback)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Label (e.g. Primary Key, Backup Key)"
                  value={newKeyLabel}
                  onChange={(e) => setNewKeyLabel(e.target.value)}
                  className="min-h-[40px] rounded-lg bg-[#14192e] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Paste API Key (never displayed after save)"
                  value={newKeyValue}
                  onChange={(e) => setNewKeyValue(e.target.value)}
                  className="min-h-[40px] rounded-lg bg-[#14192e] border border-white/15 px-3 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newKeyPrimary || providerKeys.length === 0}
                    disabled={providerKeys.length === 0}
                    onChange={(e) => setNewKeyPrimary(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  <span>Set as Primary Key</span>
                </label>
                <button
                  type="button"
                  onClick={() => void handleAddKey()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#1d2542] border border-amber-300/35 text-xs font-semibold text-amber-200 hover:bg-[#253055] flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Key</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Status Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed border ${
            feedback.tone === 'ok'
              ? 'bg-emerald-950/50 border-emerald-400/35 text-emerald-200'
              : 'bg-red-950/50 border-red-400/35 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <hr className="border-white/10" />

      {/* Delete All AI Data */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-red-300">
            Delete All Local AI Data
          </div>
          <div className="text-[11px] text-slate-400">
            Removes all providers, API keys, and companion chat history from IndexedDB. Keeps game settings intact.
          </div>
        </div>

        {confirmClearAll ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleClearAllAIData()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap"
            >
              Confirm Wipe
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearAll(false)}
              className="min-h-[40px] px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-red-950/60 border border-red-400/35 text-xs font-medium text-red-200 hover:bg-red-900/60 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete All AI Data</span>
          </button>
        )}
      </div>
    </div>
  );
};
