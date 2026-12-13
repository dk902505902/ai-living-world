import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

interface ErrorFallbackProps {
  message: string;
  onRetry: () => void;
}

export const ErrorFallback: React.FC<ErrorFallbackProps> = ({ message, onRetry }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d17] p-6">
      <div className="w-full max-w-md rounded-xl bg-[#121629] border border-amber-400/30 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h2 className="font-display text-lg font-semibold text-amber-100">
          Unable to Start 3D Dungeon
        </h2>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          {message}
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Ensure WebGL is enabled in Chrome settings or close other heavy tabs to free memory.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <RotateCw className="w-4 h-4" />
          <span>Retry Loading</span>
        </button>
      </div>
    </div>
  );
};
