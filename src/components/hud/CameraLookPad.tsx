import React, { useCallback, useEffect, useRef } from 'react';

interface CameraLookPadProps {
  compactLandscape?: boolean;
  disabled?: boolean;
  onLookDelta: (dx: number, dy: number) => void;
  onZoomDelta?: (deltaMeters: number) => void;
}

/**
 * Free Fire / GTA 6 style right-side touch-swipe & desktop mouse-drag look pad:
 * - Occupies the right half of the viewport behind HUD action buttons (z-10)
 * - Tracks its own independent pointerId via setPointerCapture so the player can
 *   simultaneously steer with the left joystick, swipe-look with the right thumb,
 *   and press Action / Interact / Camera buttons with zero pointer conflicts.
 */
export const CameraLookPad: React.FC<CameraLookPadProps> = ({
  compactLandscape = false,
  disabled = false,
  onLookDelta,
  onZoomDelta,
}) => {
  const pointerIdRef = useRef<number | null>(null);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const resetPointer = useCallback(() => {
    pointerIdRef.current = null;
  }, []);

  useEffect(() => {
    if (disabled && pointerIdRef.current !== null) {
      resetPointer();
    }
  }, [disabled, resetPointer]);

  useEffect(() => {
    const onBlur = () => resetPointer();
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, [resetPointer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    // Allow touch, pen, or left/right mouse drag
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;

    e.preventDefault();
    pointerIdRef.current = e.pointerId;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback on WebViews without pointer capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const rawDx = e.clientX - lastPosRef.current.x;
    const rawDy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    // Clamp single-frame touch spikes for silky camera motion
    const dx = Math.max(-85, Math.min(85, rawDx));
    const dy = Math.max(-85, Math.min(85, rawDy));
    if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
      onLookDelta(dx, dy);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    resetPointer();
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled || !onZoomDelta) return;
    onZoomDelta(e.deltaY * 0.004);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Swipe right side to rotate camera"
      className={`game-touch-surface fixed top-0 right-0 bottom-0 z-10 ${
        disabled ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      style={{
        left: compactLandscape ? 'min(44vw, 320px)' : 'min(46vw, 380px)',
      }}
    />
  );
};
