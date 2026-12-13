import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Crown,
  Send,
  Settings,
  Shield,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { EngineHudSnapshot } from '../../core/GameStateTypes';
import { AIConversationMessage } from '../types/AIConversationTypes';
import {
  CharacterMemoryEntry,
  CharacterReadiness,
  LEADERSHIP_PROFILES,
  LeadershipCharacterId,
} from '../types/LeadershipAITypes';

interface CharacterChatPanelProps {
  characterId: LeadershipCharacterId | null;
  messages: AIConversationMessage[];
  memories: CharacterMemoryEntry[];
  isGenerating: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  readiness: CharacterReadiness;
  hud: EngineHudSnapshot;
  visualHeight: number;
  visualOffsetTop: number;
  isKeyboardOpen: boolean;
  compactLandscape: boolean;
  onSendMessage: (text: string, hud: EngineHudSnapshot) => Promise<void>;
  onStopGeneration: () => void;
  onResetChat: () => Promise<void>;
  onClearMemory: () => Promise<void>;
  onClearError: () => void;
  onOpenCitizenSettings: () => void;
  onClose: () => void;
  onInputFocusChange: (focused: boolean) => void;
}

/**
 * Dedicated Android-landscape-safe chat drawer for Mayor Aldric or Commander Lyra.
 * Isolated from AETHER's conversation UI while reusing exact visualViewport keyboard handling.
 */
export const CharacterChatPanel: React.FC<CharacterChatPanelProps> = ({
  characterId,
  messages,
  memories,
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
  onResetChat,
  onClearMemory,
  onClearError,
  onOpenCitizenSettings,
  onClose,
  onInputFocusChange,
}) => {
  const [draft, setDraft] = useState('');
  const [showMemories, setShowMemories] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!characterId) {
      onInputFocusChange(false);
      setShowMemories(false);
    }
  }, [characterId, onInputFocusChange]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, isGenerating, statusMessage, characterId]);

  if (!characterId) return null;

  const meta = LEADERSHIP_PROFILES[characterId];
  const isMayor = characterId === 'mayor';

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || isGenerating) return;
    setDraft('');
    await onSendMessage(text, hud);
  };

  const quickPrompts = isMayor
    ? [
        'Give me a status report on Oakridge Village.',
        'How are the villagers handling the current weather?',
        'What civic improvements should we prioritize next?',
      ]
    : [
        'Report on village defense and perimeter readiness.',
        'How are Guard Henrik and Guard Freya posted right now?',
        'Any concerns about the Whispering Forest road?',
      ];

  const panelHeight =
    isKeyboardOpen && visualHeight > 180
      ? `${Math.max(200, Math.floor(visualHeight - 8))}px`
      : compactLandscape
        ? 'calc(100dvh - 16px)'
        : 'min(82dvh, 560px)';

  return (
    <aside
      aria-label={`${meta.name} dialogue`}
      style={{
        height: panelHeight,
        top: isKeyboardOpen ? `${Math.max(4, Math.floor(visualOffsetTop + 4))}px` : undefined,
      }}
      className={`fixed right-2 sm:right-4 z-40 w-[min(94vw,390px)] flex flex-col rounded-xl bg-[#0d1120]/96 border shadow-2xl overflow-hidden ${
        isMayor ? 'border-amber-300/40' : 'border-rose-400/40'
      } ${isKeyboardOpen ? '' : compactLandscape ? 'top-2' : 'bottom-4'}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-[#12172c] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
              isMayor
                ? 'bg-amber-500/20 border border-amber-300/40 text-amber-300'
                : 'bg-rose-500/20 border border-rose-400/40 text-rose-300'
            }`}
          >
            {isMayor ? <Crown className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-amber-50 truncate">
              {meta.name}
            </h2>
            <p className="text-[10.5px] text-slate-300/85 truncate">
              {readiness.ready
                ? `${readiness.provider?.displayName} · ${readiness.effectiveModelId}`
                : meta.roleTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowMemories((prev) => !prev)}
            title="Inspect Private Memory"
            aria-label="Inspect Private Memory"
            className={`h-9 px-2 rounded-lg text-[11px] flex items-center gap-1 transition-colors ${
              showMemories
                ? 'bg-indigo-500/30 text-indigo-100 border border-indigo-300/40'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span className="font-mono-num">{memories.length}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCitizenSettings}
            title="Configure Citizen AI"
            aria-label="Configure Citizen AI"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void onResetChat()}
            title="Reset Chat"
            aria-label="Reset Chat"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${meta.name} chat`}
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Private Memory Drawer (toggleable) */}
      {showMemories && (
        <div className="px-3.5 py-2.5 bg-[#101528] border-b border-white/10 max-h-36 overflow-y-auto space-y-1.5 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-indigo-200">
              {meta.name} Private Memory ({memories.length})
            </span>
            {memories.length > 0 && (
              <button
                type="button"
                onClick={() => void onClearMemory()}
                className="text-[11px] text-rose-300 hover:text-rose-200"
              >
                Clear Memory
              </button>
            )}
          </div>
          {memories.length === 0 ? (
            <p className="text-[11px] text-slate-400">
              No private records saved yet. Orders and plans you discuss will be remembered here.
            </p>
          ) : (
            <ul className="space-y-1">
              {memories.slice(-6).map((m) => (
                <li key={m.id} className="text-[11px] text-slate-300 leading-snug">
                  <span className="font-mono-num text-amber-300/90">
                    Day {m.day} {m.time}:
                  </span>{' '}
                  {m.summary}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Messages area */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5"
      >
        {!readiness.ready && (
          <div className="rounded-lg bg-amber-500/12 border border-amber-300/35 p-3 space-y-2">
            <div className="flex items-start gap-2 text-xs text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{meta.name} AI Needs Configuration</p>
                <p className="text-slate-300 mt-0.5 leading-snug">
                  {readiness.reason || 'Configure an AI provider and key in Settings -> AI Citizens.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCitizenSettings}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-500 text-[#0b0d17] text-xs font-semibold"
            >
              Open AI Citizens Settings
            </button>
          </div>
        )}

        {messages.length === 0 && readiness.ready && (
          <div className="space-y-2.5 py-1">
            <p className="text-xs text-slate-300 leading-relaxed">
              {isMayor
                ? 'Welcome to Town Hall, World Owner. Ask Mayor Aldric about Oakridge Village, villagers, weather, or civic plans.'
                : 'Commander Lyra stands at attention at Headquarters. Ask for a garrison report, gate security status, or defense advice.'}
            </p>
            <div className="flex flex-col gap-1.5">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void onSendMessage(q, hud)}
                  className="text-left text-xs px-3 py-2 rounded-lg bg-[#161c33] hover:bg-[#1e2645] border border-white/10 text-slate-200 transition-colors"
                >
                  {q}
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
                className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                  isUser
                    ? 'bg-indigo-600/85 text-white'
                    : isMayor
                      ? 'bg-[#1a1f36] border border-amber-300/25 text-amber-50'
                      : 'bg-[#1f1826] border border-rose-400/25 text-rose-50'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                {!isUser && msg.notice && (
                  <p className="mt-1 pt-1 border-t border-white/10 text-[10px] text-amber-300/90">
                    {msg.notice}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {isGenerating && (
          <div className="text-[11px] text-amber-200/90 animate-pulse">
            {statusMessage || `${meta.name} is responding...`}
          </div>
        )}

        {!isGenerating && statusMessage && (
          <div className="text-[11px] text-cyan-200/90">{statusMessage}</div>
        )}

        {errorMessage && (
          <div className="rounded-lg bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-xs text-rose-100 flex items-start justify-between gap-2">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-rose-200 hover:text-white shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Input form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 px-3 py-2 border-t border-white/10 bg-[#0b0e1c] shrink-0"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={() => onInputFocusChange(true)}
          onBlur={() => onInputFocusChange(false)}
          disabled={!readiness.ready}
          placeholder={
            readiness.ready ? `Speak to ${meta.name}...` : 'Configure AI Citizens first...'
          }
          className="flex-1 min-h-[42px] rounded-lg bg-[#151a2f] border border-white/15 px-3 text-xs text-white placeholder:text-slate-400 focus:border-amber-400 outline-none disabled:opacity-50"
        />
        {isGenerating ? (
          <button
            type="button"
            onClick={onStopGeneration}
            aria-label="Stop response"
            className="h-[42px] w-[42px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shrink-0"
          >
            <Square className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!readiness.ready || !draft.trim()}
            aria-label="Send message"
            className={`h-[42px] w-[42px] rounded-lg flex items-center justify-center shrink-0 disabled:opacity-40 ${
              isMayor
                ? 'bg-amber-500 hover:bg-amber-400 text-[#0b0d17]'
                : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>
    </aside>
  );
};
