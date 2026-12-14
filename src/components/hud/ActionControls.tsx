import React from 'react';
import { Camera, Hand, Sword } from 'lucide-react';
import { CameraViewMode } from '../../game/core/GameStateTypes';
import { ActiveInteractablePrompt } from '../../game/interaction/InteractionSystem';

interface ActionControlsProps {
  actionCooldownNorm: number;
  activePrompt: ActiveInteractablePrompt | null;
  cameraMode: CameraViewMode;
  cameraPresetLabel: string;
  compactLandscape?: boolean;
  disabled?: boolean;
  onAction: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
}

/**
 * Right-side multi-touch thumb controls:
 * - Primary Action button (Blade Dash / Slash with cooldown ring)
 * - Contextual Interact button (lights up when near chests, braziers, NPCs, gates)
 * - 1-tap Camera mode button to switch between Over-the-Shoulder and Classic Top View
 */
export const ActionControls: React.FC<ActionControlsProps> = ({
  actionCooldownNorm,
  activePrompt,
  cameraMode,
  cameraPresetLabel,
  compactLandscape = false,
  disabled = false,
  onAction,
  onInteract,
  onCycleCamera,
}) => {
  const onCooldown = actionCooldownNorm > 0.02;
  const canInteract = activePrompt !== null;
  const isTopView = cameraMode === 'top';

  const shortActionVerb = activePrompt
    ? activePrompt.actionLabel.split(' ')[0].slice(0, 6)
    : 'Use';

  return (
    <div
      className={`game-touch-surface flex flex-col items-end gap-2 ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Tappable contextual interaction pill above buttons when near an NPC or object */}
      {activePrompt && (
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            if (disabled) return;
            e.preventDefault();
            e.stopPropagation();
            onInteract();
          }}
          className="game-touch-surface px-3.5 py-1.5 rounded-lg bg-[#0b0d17]/92 border border-amber-400/65 text-xs font-semibold text-amber-100 whitespace-nowrap shadow-[0_0_16px_rgba(245,158,11,0.28)] active:scale-95 transition-transform"
        >
          {activePrompt.actionLabel}
        </button>
      )}

      <div className={`flex items-end ${compactLandscape ? 'gap-2.5' : 'gap-3.5'}`}>
        {/* 1-tap Camera view switch button: Over-the-Shoulder <-> Classic Top View */}
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            if (disabled) return;
            e.preventDefault();
            e.stopPropagation();
            onCycleCamera();
          }}
          aria-label={
            isTopView
              ? 'Switch to over-the-shoulder camera'
              : 'Switch back to classic top view'
          }
          title={`Camera: ${cameraPresetLabel} · Tap to switch to ${
            isTopView ? 'Over-the-Shoulder' : 'Classic Top View'
          } (C)`}
          className={`game-touch-surface h-12 w-12 rounded-full border flex flex-col items-center justify-center active:scale-95 transition-transform ${
            isTopView
              ? 'bg-amber-500/25 border-amber-300/70 text-amber-100'
              : 'bg-[#0b0d17]/82 border-amber-200/25 text-[#e2d9c8]'
          }`}
        >
          <Camera className="w-4 h-4 text-amber-300/90" />
          <span className="text-[9px] font-semibold leading-none mt-0.5 text-slate-200">
            {isTopView ? 'TPS' : 'Top'}
          </span>
        </button>

        {/* Secondary Interact button */}
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            if (disabled) return;
            e.preventDefault();
            e.stopPropagation();
            onInteract();
          }}
          aria-label={activePrompt ? activePrompt.actionLabel : 'Interact'}
          className={`game-touch-surface relative ${
            compactLandscape ? 'h-[58px] w-[58px]' : 'h-[66px] w-[66px]'
          } rounded-full border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
            canInteract
              ? 'bg-gradient-to-b from-indigo-500 to-indigo-800 border-amber-300 text-amber-50 shadow-[0_0_22px_rgba(99,102,241,0.6)]'
              : 'bg-[#121629]/80 border-slate-400/25 text-slate-400'
          }`}
        >
          <Hand className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">
            {shortActionVerb}
          </span>
        </button>

        {/* Primary Action button — Sword Slash / Dash */}
        <button
          type="button"
          disabled={disabled}
          onPointerDown={(e) => {
            if (disabled) return;
            e.preventDefault();
            e.stopPropagation();
            onAction();
          }}
          aria-label="Sword slash action"
          className={`game-touch-surface relative ${
            compactLandscape ? 'h-[66px] w-[66px]' : 'h-[76px] w-[76px]'
          } rounded-full border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
            onCooldown
              ? 'bg-[#251a14]/88 border-amber-700/50 text-amber-300/60'
              : 'bg-gradient-to-b from-amber-500 to-orange-700 border-amber-200 text-amber-50 shadow-[0_0_24px_rgba(234,88,12,0.45)]'
          }`}
        >
          {/* SVG cooldown arc overlay */}
          {onCooldown && (
            <svg
              className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
              viewBox="0 0 76 76"
            >
              <circle
                cx="38"
                cy="38"
                r="34"
                fill="none"
                stroke="rgba(251, 191, 36, 0.7)"
                strokeWidth="3.5"
                strokeDasharray={2 * Math.PI * 34}
                strokeDashoffset={2 * Math.PI * 34 * (1 - actionCooldownNorm)}
              />
            </svg>
          )}
          <Sword className={compactLandscape ? 'w-5 h-5' : 'w-6 h-6'} />
          <span className="text-[11px] font-semibold tracking-tight mt-0.5">
            Slash
          </span>
        </button>
      </div>
    </div>
  );
};
