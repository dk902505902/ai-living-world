import { useCallback, useEffect, useState } from 'react';

export interface ViewportOrientationState {
  width: number;
  height: number;
  visualHeight: number;
  visualOffsetTop: number;
  isPortrait: boolean;
  isCompactLandscape: boolean;
  isInputFocused: boolean;
  isKeyboardOpen: boolean;
  shouldShowRotatePrompt: boolean;
  canLockOrientation: boolean;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * Tracks viewport dimensions, visualViewport keyboard resizing, and device orientation.
 * Ensures opening an Android soft keyboard in landscape NEVER triggers the rotate-device overlay.
 */
export function useViewportOrientation(): ViewportOrientationState & {
  requestLandscapeLock: () => Promise<boolean>;
} {
  const readMetrics = useCallback(() => {
    if (typeof window === 'undefined') {
      return {
        width: 1280,
        height: 720,
        visualHeight: 720,
        visualOffsetTop: 0,
        isPortrait: false,
        isCompactLandscape: false,
        isInputFocused: false,
        isKeyboardOpen: false,
        shouldShowRotatePrompt: false,
        canLockOrientation: false,
      };
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const vv = window.visualViewport;
    const visualHeight = vv ? Math.round(vv.height) : height;
    const visualOffsetTop = vv ? Math.round(vv.offsetTop) : 0;

    const focused = isEditableElement(document.activeElement);

    // Detect virtual keyboard: either an editable input is focused on a touch/narrow screen
    // or visualViewport shrunk significantly below layout/screen height
    const heightDrop = height - visualHeight;
    const isKeyboardOpen = focused || heightDrop > 110;

    // Prefer ScreenOrientation API when available, falling back to layout dimensions
    const screenOrientType = window.screen?.orientation?.type ?? '';
    let isPortrait = height > width;
    if (screenOrientType.startsWith('landscape')) {
      isPortrait = false;
    } else if (screenOrientType.startsWith('portrait')) {
      isPortrait = true;
    }

    // Only prompt rotation on mobile-sized portrait viewports (never when keyboard is open or desktop wide)
    const isCoarsePointer =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    const isNarrowMobile = Math.min(width, height) <= 640 || (isCoarsePointer && width < 900);

    // Crucial: Never trigger rotate-device overlay when keyboard is open or typing in an input
    const shouldShowRotatePrompt =
      isPortrait && isNarrowMobile && !isKeyboardOpen && !focused;

    const isCompactLandscape = !isPortrait && visualHeight <= 520;
    const canLockOrientation =
      typeof window.screen?.orientation?.lock === 'function';

    return {
      width,
      height,
      visualHeight,
      visualOffsetTop,
      isPortrait,
      isCompactLandscape,
      isInputFocused: focused,
      isKeyboardOpen,
      shouldShowRotatePrompt,
      canLockOrientation,
    };
  }, []);

  const [state, setState] = useState<ViewportOrientationState>(readMetrics);

  useEffect(() => {
    const update = () => setState(readMetrics());

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }

    const orient = window.screen?.orientation;
    if (orient && typeof orient.addEventListener === 'function') {
      orient.addEventListener('change', update);
    }

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      if (vv) {
        vv.removeEventListener('resize', update);
        vv.removeEventListener('scroll', update);
      }
      if (orient && typeof orient.removeEventListener === 'function') {
        orient.removeEventListener('change', update);
      }
    };
  }, [readMetrics]);

  const requestLandscapeLock = useCallback(async (): Promise<boolean> => {
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen may be unavailable or rejected; still attempt orientation lock
    }
    try {
      const orient = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      if (orient && typeof orient.lock === 'function') {
        await orient.lock('landscape');
        return true;
      }
    } catch {
      // Orientation lock not supported or requires installed PWA / fullscreen
    }
    return false;
  }, []);

  return {
    ...state,
    requestLandscapeLock,
  };
}
