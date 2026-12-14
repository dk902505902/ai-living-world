import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Square,
  WifiOff,
  X,
} from 'lucide-react';
import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { CompanionReadinessView } from '../hooks/useAICompanion';
import { AIConversationMessage } from '../types/AIConversationTypes';
import { AetherChatFolder, AetherSubfolderBar } from './AetherSubfolderBar';

interface AICompanionPanelProps {
  open: boolean;
  companionName: string;
  messages: AIConversationMessage[];
  isGenerating: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  readiness: CompanionReadinessView;
  hud: EngineHudSnapshot;
  visualHeight: number;
  visualOffsetTop: number;
  isKeyboardOpen: boolean;
  compactLandscape: boolean;
  onSendMessage: (text: string, hud: EngineHudSnapshot) => Promise<boolean>;
  onStopGeneration: () => void;
  onResetConversation: () => Promise<void>;
  onClearError: () => void;
  onOpenAISettings: () => void;
  onSelectFolder: (folder: AetherChatFolder) => void;
  onClose: () => void;
  onInputFocusChange: (focused: boolean) => void;
}

function getConnectionStatusText(readiness: CompanionReadinessView): {
  label: string;
  colorClass: string;
} {
  if (!readiness.aiEnabled) {
    return { label: 'Disabled', colorClass: 'text-slate-400' };
  }
  if (!readiness.isOnline) {
    return { label: 'Offline', colorClass: 'text-amber-300' };
  }
  if (!readiness.ready) {
    return { label: 'Not configured', colorClass: 'text-amber-300' };
  }
  switch (readiness.connectionStatus) {
    case 'connected':
      return { label: 'Connected', colorClass: 'text-emerald-300' };
    case 'testing':
      return { label: 'Testing', colorClass: 'text-amber-200' };
    case 'error':
      return { label: 'Last request failed', colorClass: 'text-red-300' };
    default:
      return { label: 'Ready', colorClass: 'text-cyan-300' };
  }
}

export const AICompanionPanel: React.FC<AICompanionPanelProps> = ({
  open,
  companionName,
  messages,
  isGenerating,
  statusMessage,
  errorMessage,
  readiness,
  hud,
  visualHeight,
  visualOffsetTop,
  isKeyboardOpen,
  compactLandscape,
  onSendMessage,
  onStopGeneration,
  onResetConversation,
  onClearError,
  onOpenAISettings,
  onSelectFolder,
  onClose,
  onInputFocusChange,
}) => {
  const [draft, setDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Release input focus block whenever panel closes or unmounts
  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      onInputFocusChange(false);
    }
    return () => {
      onInputFocusChange(false);
    };
  }, [open, onInputFocusChange]);

  // Keep latest message visible when messages arrive or virtual keyboard resizes viewport
  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages.length, isGenerating, isKeyboardOpen, visualHeight]);

  if (!open) return null;

  const statusMeta = getConnectionStatusText(readiness);
  const compactHeader = isKeyboardOpen || compactLandscape;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isGenerating || !readiness.ready) return;
    setDraft('');
    const sent = await onSendMessage(text, hud);
    if (!sent && !draft) {
      // If submission failed before sending, let user inspect error cleanly
    }
  };

  const stopGameKeyPropagation = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      inputRef.current?.blur();
      onClose();
    }
  };

  return (
    <aside
      aria-label={`${companionName} AI Companion`}
      onKeyDown={stopGameKeyPropagation}
      onKeyUp={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed right-0 z-30 flex flex-col w-[min(410px,94vw)] sm:w-[400px] bg-[#0b0e1d]/96 border-l border-amber-200/20 shadow-2xl overflow-hidden"
      style={{
        top: `${Math.max(0, visualOffsetTop)}px`,
        height: `${Math.max(220, visualHeight)}px`,
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: isKeyboardOpen ? '0px' : 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* Header */}
      <div
        className={`shrink-0 flex items-center justify-between gap-2 border-b border-white/10 ${
          compactHeader ? 'px-3 py-2' : 'px-4 py-3'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-amber-100 truncate">
              {companionName}
            </h2>
            <span aria-hidden="true" className="text-slate-600 text-xs">
              ·
            </span>
            <span className={`text-[11px] font-medium truncate ${statusMeta.colorClass}`}>
              {statusMeta.label}
            </span>
          </div>
          {!isKeyboardOpen && (
            <div className="mt-0.5 text-[11px] text-slate-400 truncate">
              {readiness.providerName && readiness.modelId
                ? `${readiness.providerName} · ${readiness.modelId}`
                : 'No active model configured'}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onInputFocusChange(false);
              onOpenAISettings();
            }}
            aria-label="Open AI Settings"
            title="AI Settings"
            className="h-9 w-9 rounded-lg border border-white/10 bg-slate-900/80 flex items-center justify-center text-slate-300 hover:text-amber-100 hover:border-amber-300/40"
          >
            <Settings className="w-4 h-4" />
          </button>

          {messages.length > 0 && !confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              aria-label="Reset conversation"
              title="Reset Chat"
              className="h-9 w-9 rounded-lg border border-white/10 bg-slate-900/80 flex items-center justify-center text-slate-300 hover:text-amber-100 hover:border-amber-300/40"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onInputFocusChange(false);
              onClose();
            }}
            aria-label="Close companion chat"
            title="Close"
            className="h-9 w-9 rounded-lg border border-white/10 bg-slate-900/80 flex items-center justify-center text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subfolder switcher: AETHER / Mayor / Commander 1-to-1 private channels */}
      <AetherSubfolderBar
        activeFolder="aether"
        companionName={companionName}
        compact={compactHeader}
        onSelectFolder={onSelectFolder}
      />

      {/* Inline Reset Chat Confirmation */}
      {confirmReset && (
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 bg-amber-950/50 border-b border-amber-400/25 text-xs">
          <span className="text-amber-100">Clear {companionName} chat history?</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                void onResetConversation();
              }}
              className="rounded-md bg-amber-600/80 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-500"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Grounded location bar (compact, hidden while mobile keyboard eats vertical space) */}
      {!isKeyboardOpen && (
        <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[#0e1326] border-b border-white/5 text-[11px] text-slate-400">
          <span className="truncate">
            {hud.regionName}: <strong className="font-medium text-slate-200">{hud.roomName}</strong>
          </span>
          <span className="font-mono-num shrink-0 text-amber-200/90">
            Relics {hud.relicsFound}/{hud.totalRelics}
          </span>
        </div>
      )}

      {/* Scrollable Message History */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5 allow-text-select">
        {!readiness.ready && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-950/25 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs text-amber-100 leading-relaxed">
              {!readiness.isOnline ? (
                <WifiOff className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              )}
              <span>
                {readiness.reason || 'Configure your AI provider and API key to speak with AETHER.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onInputFocusChange(false);
                onOpenAISettings();
              }}
              className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Open AI Settings
            </button>
          </div>
        )}

        {messages.length === 0 && readiness.ready && (
          <div className="rounded-xl border border-white/10 bg-[#121629]/80 p-3 text-xs text-slate-300 leading-relaxed space-y-2">
            <p className="text-amber-100 font-medium">
              {companionName} is observing your expedition in {hud.roomName}.
            </p>
            <p className="text-slate-400">
              Ask where to go next, review your discovered relics, or inspect nearby dungeon
              landmarks. Responses come directly from your configured AI model.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {[
                'Where am I right now?',
                'What should I explore next?',
                'Summarize my relic progress.',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void onSendMessage(prompt, hud)}
                  className="rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-2.5 py-1 text-[11px] text-cyan-100 hover:border-cyan-300/60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                  isUser
                    ? 'bg-amber-600/25 border border-amber-400/35 text-amber-50'
                    : 'bg-[#141931] border border-cyan-400/25 text-slate-100'
                }`}
              >
                <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className={`font-semibold uppercase tracking-wide ${
                      isUser ? 'text-amber-300' : 'text-cyan-300'
                    }`}
                  >
                    {isUser ? 'Adventurer' : companionName}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
              </div>

              {!isUser && (msg.modelUsed || msg.notice) && (
                <div className="mt-1 max-w-[90%] space-y-0.5 px-1 text-[10px] text-slate-400">
                  {msg.modelUsed && (
                    <div className="truncate">
                      {msg.providerName ? `${msg.providerName} · ` : ''}
                      {msg.modelUsed}
                    </div>
                  )}
                  {msg.notice && (
                    <div className="text-amber-300/90 leading-snug">{msg.notice}</div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {isGenerating && (
          <div className="flex items-center gap-2 rounded-xl border border-cyan-400/25 bg-[#12172c] px-3 py-2 text-xs text-cyan-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">{statusMessage || `${companionName} is thinking...`}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start justify-between gap-2 rounded-xl border border-red-400/35 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            <span className="leading-snug">{errorMessage}</span>
            <button
              type="button"
              onClick={onClearError}
              aria-label="Dismiss error"
              className="text-red-300 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Sticky Composer — stays visible above Android virtual keyboard in landscape */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="shrink-0 flex items-center gap-2 border-t border-white/10 bg-[#0d1122] px-2.5 py-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => onInputFocusChange(true)}
          onBlur={() => onInputFocusChange(false)}
          disabled={!readiness.ready || isGenerating}
          placeholder={
            readiness.ready
              ? `Ask ${companionName}...`
              : 'Configure AI in Settings to chat'
          }
          maxLength={400}
          autoComplete="off"
          enterKeyHint="send"
          className="min-w-0 flex-1 h-11 rounded-lg bg-slate-950 border border-white/15 px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none disabled:opacity-50"
        />

        {isGenerating ? (
          <button
            type="button"
            onClick={onStopGeneration}
            aria-label="Stop response"
            title="Stop"
            className="h-11 px-3.5 rounded-lg border border-red-400/50 bg-red-900/50 text-xs font-semibold text-red-100 hover:bg-red-800/60 flex items-center gap-1.5 shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!readiness.ready || !draft.trim()}
            aria-label="Send message"
            className="h-11 px-3.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40 flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        )}
      </form>
    </aside>
  );
};
