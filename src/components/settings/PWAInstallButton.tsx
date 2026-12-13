import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'full' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="flex items-center gap-2 text-xs text-emerald-300/90">
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>Installed as standalone app</span>
      </div>
    );
  }

  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          aria-label="Install AI Living World app"
          title="Install App"
          className="h-11 px-3 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-[#0b0d17] text-xs font-semibold flex items-center gap-1.5 shadow-md active:scale-95 transition-transform whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Install</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0b0d17] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install AI Living World</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'compact'
              ? 'h-11 px-3 rounded-lg bg-[#0b0d17]/85 border border-amber-200/30 text-amber-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0'
              : 'w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#191f38] border border-amber-200/25 text-amber-100 text-sm font-medium flex items-center justify-center gap-2'
          }
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-xl bg-[#101322] border border-amber-200/25 p-5 shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-semibold text-amber-100">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Tap the Share button in the Safari toolbar.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Launch AI Living World from your home screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-lg bg-amber-500 text-[#0b0d17] text-sm font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (variant === 'compact') return null;

  return (
    <p className="text-xs text-slate-400 leading-relaxed">
      To install on Android Chrome, tap the browser menu (three dots) and choose Install App or Add to Home Screen.
    </p>
  );
};
