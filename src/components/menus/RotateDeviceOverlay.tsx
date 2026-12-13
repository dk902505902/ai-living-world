import React from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

interface RotateDeviceOverlayProps {
  visible: boolean;
  canLockOrientation: boolean;
  onRequestLandscape: () => Promise<boolean>;
  onDismissPortrait: () => void;
}

/**
 * Clean rotate-your-device prompt shown only on portrait mobile screens
 * (never shown while typing/keyboard is open or on desktop landscape viewports).
 */
export const RotateDeviceOverlay: React.FC<RotateDeviceOverlayProps> = ({
  visible,
  canLockOrientation,
  onRequestLandscape,
  onDismissPortrait,
}) => {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-device-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0d17]/95 px-6 text-center"
    >
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#13172b] border border-amber-300/35 text-amber-300 shadow-lg">
        <Smartphone className="w-8 h-8 -rotate-90" />
      </div>

      <h2
        id="rotate-device-title"
        className="font-display text-xl font-bold tracking-wide text-amber-100"
      >
        Rotate to Landscape
      </h2>
      <p className="mt-2 max-w-xs text-sm text-slate-300 leading-relaxed">
        AI Living World is crafted for horizontal widescreen play with dual-thumb controls.
      </p>

      <div className="mt-6 flex flex-col items-center gap-3 w-full max-w-xs">
        {canLockOrientation && (
          <button
            type="button"
            onClick={() => void onRequestLandscape()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCw className="w-4 h-4" />
            <span>Switch to Landscape</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDismissPortrait}
          className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-400 hover:text-amber-200 transition-colors"
        >
          Continue in Portrait
        </button>
      </div>
    </div>
  );
};
