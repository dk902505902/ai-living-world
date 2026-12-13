import React from 'react';

interface LoadingScreenProps {
  progress: number;
  stage: string;
  visible: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  progress,
  stage,
  visible,
}) => {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0b0d17] px-6 text-center transition-opacity duration-500"
      role="status"
      aria-live="polite"
    >
      {/* Medieval Torch Archway Crest */}
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[#13172b] border border-amber-300/30 shadow-xl">
        <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
          <path
            d="M16 52 V28 C16 18 23 12 32 12 C41 12 48 18 48 28 V52 H42 V29 C42 22 37.5 18 32 18 C26.5 18 22 22 22 29 V52 Z"
            fill="#8b93b8"
          />
          <polygon points="29,11 35,11 34,18 30,18" fill="#d99b43" />
          <path
            d="M32 23 C36 28 38 32 36.5 36.5 C35.5 39 28.5 39 27.5 36.5 C26 32 28 28 32 23 Z"
            fill="#f59e0b"
          />
          <rect x="30" y="38" width="4" height="12" rx="1.5" fill="#d99b43" />
        </svg>
      </div>

      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wider text-amber-100">
        AI Living World
      </h1>
      <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
        Phase 1 · The Torchlit Dungeon
      </p>

      {/* Progress bar */}
      <div className="mt-8 w-full max-w-xs">
        <div className="h-2 w-full rounded-full bg-[#171c31] border border-amber-200/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-orange-300 transition-[width] duration-200"
            style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
          <span className="truncate pr-2">{stage}</span>
          <span className="font-mono-num text-amber-300 shrink-0">
            {Math.round(progress)}%
          </span>
        </div>
      </div>
    </div>
  );
};
