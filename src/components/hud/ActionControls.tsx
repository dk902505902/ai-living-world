import React from 'react';
import { Camera, Hand, Sword } from 'lucide-react';
import { ActiveInteractablePrompt } from '../../game/interaction/InteractionSystem';

interface ActionControlsProps {
  actionCooldownNorm: number;
  activePrompt: ActiveInteractablePrompt | null;
  cameraPresetLabel: string;
  onAction: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
}

/**
 * Right-side Brawl Stars-inspired thumb controls:
 * - Primary Action button (Blade Dash / Slash with cooldown ring)
 * - Contextual Interact button (lights up when near chests, braziers, monoliths, beacon)
 * - Quick Camera angle/distance cycle button
 */
export const ActionControls: React.FC<ActionControlsProps> = ({
  actionCooldownNorm,
  activePrompt,
  cameraPresetLabel,
  onAction,
  onInteract,
  onCycleCamera,
}) => {
  const onCooldown = actionCooldownNorm > 0.02;
  const canInteract = activePrompt !== null;

  return (
    <div
      className="game-touch-surface flex flex-col items-end gap-3"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Contextual interaction label above buttons when near an object */}
      {activePrompt && (
        <div className="pointer-events-none px-3 py-1 rounded-md bg-[#0b0d17]/90 border border-amber-400/45 text-xs font-medium text-amber-200 whitespace-nowrap">
          {activePrompt.actionLabel}
        </div>
      )}

      <div className="flex items-end gap-3.5">
        {/* Camera preset button (48x48 touch target) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onCycleCamera();
          }}
          aria-label={`Camera view: ${cameraPresetLabel}`}
          title={`Camera: ${cameraPresetLabel} (C)`}
          className="game-touch-surface h-12 w-12 rounded-full bg-[#0b0d17]/82 border border-amber-200/25 flex flex-col items-center justify-center text-[#e2d9c8] active:scale-95 transition-transform"
        >
          <Camera className="w-4 h-4 text-amber-300/90" />
          <span className="text-[9px] font-medium leading-none mt-0.5 text-slate-300">
            {cameraPresetLabel.slice(0, 3)}
          </span>
        </button>

        {/* Secondary Interact button (60x60 touch target) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onInteract();
          }}
          aria-label={activePrompt ? activePrompt.actionLabel : 'Interact'}
          className={`game-touch-surface relative h-[62px] w-[62px] rounded-full border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
            canInteract
              ? 'bg-gradient-to-b from-indigo-500 to-indigo-800 border-amber-300 text-amber-50 shadow-[0_0_20px_rgba(99,102,241,0.55)]'
              : 'bg-[#121629]/80 border-slate-400/25 text-slate-400'
          }`}
        >
          <Hand className="w-5 h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-0.5">
            Use
          </span>
        </button>

        {/* Primary Action button — Sword Slash / Dash (76x76 touch target) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onAction();
          }}
          aria-label="Sword slash action"
          className={`game-touch-surface relative h-[76px] w-[76px] rounded-full border-2 flex flex-col items-center justify-center active:scale-95 transition-transform ${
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
          <Sword className="w-6 h-6" />
          <span className="text-[11px] font-semibold tracking-tight mt-0.5">
            Slash
          </span>
        </button>
      </div>
    </div>
  );
};
