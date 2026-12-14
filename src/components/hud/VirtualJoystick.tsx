import React, { useCallback, useEffect, useRef, useState } from 'react';
import { JoystickSize } from '../../game/core/GameStateTypes';

interface VirtualJoystickProps {
  size: JoystickSize;
  compactLandscape?: boolean;
  disabled?: boolean;
  onChange: (x: number, y: number, magnitude: number) => void;
}

const SIZE_MAP: Record<JoystickSize, { outer: number; knob: number; maxDist: number }> = {
  compact: { outer: 112, knob: 48, maxDist: 44 },
  standard: { outer: 132, knob: 56, maxDist: 52 },
  large: { outer: 152, knob: 64, maxDist: 60 },
};

/**
 * Floating + Dynamic-Follow 360-degree virtual joystick (Brawl Stars / Wild Rift style):
 * - Generous left-side touch zone so your thumb never misses a tiny fixed circle
 * - Anchors neutral center directly under wherever your thumb touches down (zero sudden jerks)
 * - Smoothly drags the base along if you slide past the rim so reversing direction is always instant
 * - Uses direct DOM transforms on pointermove (zero React re-renders per frame) for ultra-low latency
 * - Captures pointerId & clears safely on cancel, lost capture, blur, or disabled states
 */
export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  size,
  compactLandscape = false,
  disabled = false,
  onChange,
}) => {
  const baseDims = SIZE_MAP[size];
  const scale = compactLandscape ? 0.88 : 1;
  const dims = {
    outer: Math.round(baseDims.outer * scale),
    knob: Math.round(baseDims.knob * scale),
    maxDist: Math.round(baseDims.maxDist * scale),
  };

  const zoneRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);

  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoneRectRef = useRef<DOMRect | null>(null);

  const [active, setActive] = useState(false);

  const applyVisuals = useCallback(
    (
      isActive: boolean,
      baseLeft: number | null,
      baseTop: number | null,
      knobX: number,
      knobY: number,
      angleRad: number,
      normMag: number
    ) => {
      const ringEl = ringRef.current;
      const knobEl = knobRef.current;
      const arrowEl = arrowRef.current;

      if (ringEl) {
        if (isActive && baseLeft !== null && baseTop !== null) {
          ringEl.style.left = `${baseLeft}px`;
          ringEl.style.top = `${baseTop}px`;
          ringEl.style.bottom = 'auto';
          ringEl.style.transition = 'none';
        } else {
          ringEl.style.left = compactLandscape ? '14px' : '18px';
          ringEl.style.top = 'auto';
          ringEl.style.bottom = compactLandscape ? '12px' : '18px';
          ringEl.style.transition = 'opacity 150ms ease';
        }
      }

      if (knobEl) {
        knobEl.style.transition = isActive
          ? 'none'
          : 'transform 130ms cubic-bezier(0.16, 1, 0.3, 1)';
        knobEl.style.transform = `translate3d(${knobX}px, ${knobY}px, 0)`;
      }

      if (arrowEl) {
        if (isActive && normMag > 0.08) {
          arrowEl.style.opacity = String(Math.min(1, 0.35 + normMag * 0.65));
          arrowEl.style.transform = `rotate(${angleRad}rad)`;
        } else {
          arrowEl.style.opacity = '0';
        }
      }
    },
    [compactLandscape]
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    zoneRectRef.current = null;
    setActive(false);
    applyVisuals(false, null, null, 0, 0, 0, 0);
    onChange(0, 0, 0);
  }, [applyVisuals, onChange]);

  // Immediately reset if controls become disabled (chat open, settings open, etc.) or window loses focus
  useEffect(() => {
    if (disabled && pointerIdRef.current !== null) {
      resetStick();
    }
  }, [disabled, resetStick]);

  useEffect(() => {
    const onWindowBlur = () => {
      if (pointerIdRef.current !== null) {
        resetStick();
      }
    };
    window.addEventListener('blur', onWindowBlur);
    return () => window.removeEventListener('blur', onWindowBlur);
  }, [resetStick]);

  const updateFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled) {
        resetStick();
        return;
      }

      const rect = zoneRectRef.current ?? zoneRef.current?.getBoundingClientRect();
      if (!rect) return;
      zoneRectRef.current = rect;

      let dx = clientX - centerRef.current.x;
      let dy = clientY - centerRef.current.y;
      let dist = Math.hypot(dx, dy);

      // Dynamic Anti-Drift Follow: if thumb slides past rim + 14px, smoothly pull center along
      // so reversing direction is always instant without dragging back across the screen!
      const followThreshold = dims.maxDist + 14;
      if (dist > followThreshold && dist > 0.001) {
        const pull = dist - followThreshold;
        const ux = dx / dist;
        const uy = dy / dist;
        const halfOuter = dims.outer * 0.5;
        const nextCx = Math.max(
          rect.left + halfOuter * 0.7,
          Math.min(rect.right - halfOuter * 0.7, centerRef.current.x + ux * pull)
        );
        const nextCy = Math.max(
          rect.top + halfOuter * 0.7,
          Math.min(rect.bottom - halfOuter * 0.7, centerRef.current.y + uy * pull)
        );
        centerRef.current = { x: nextCx, y: nextCy };
        dx = clientX - nextCx;
        dy = clientY - nextCy;
        dist = Math.hypot(dx, dy);
      }

      const clampedDist = Math.min(dist, dims.maxDist);
      const angle = Math.atan2(dy, dx);

      const ox = Math.cos(angle) * clampedDist;
      const oy = Math.sin(angle) * clampedDist;

      const baseLeft = centerRef.current.x - rect.left - dims.outer * 0.5;
      const baseTop = centerRef.current.y - rect.top - dims.outer * 0.5;

      const rawMag = clampedDist / dims.maxDist;
      const deadzone = 0.06; // Crisp tiny deadzone (~3px) for immediate response

      if (rawMag < deadzone) {
        applyVisuals(true, baseLeft, baseTop, ox, oy, angle, 0);
        onChange(0, 0, 0);
        return;
      }

      // Gentle ease-out sensitivity curve: fine precision near center, quick ramp to full run
      const linearMag = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
      const smoothMag = Math.pow(linearMag, 0.85);
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);

      applyVisuals(true, baseLeft, baseTop, ox, oy, angle, smoothMag);
      onChange(nx, ny, smoothMag);
    },
    [applyVisuals, dims.maxDist, dims.outer, disabled, onChange, resetStick]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;
    zoneRectRef.current = rect;

    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some mobile WebViews throw if pointer capture is unavailable; pointer events still flow
    }

    // Clamp floating joystick origin neatly inside the touch pad and snap neutral center directly under thumb!
    const margin = dims.outer * 0.42;
    const cx = Math.max(rect.left + margin, Math.min(rect.right - margin, e.clientX));
    const cy = Math.max(rect.top + margin, Math.min(rect.bottom - margin, e.clientY));
    centerRef.current = { x: cx, y: cy };

    setActive(true);
    const baseLeft = cx - rect.left - dims.outer * 0.5;
    const baseTop = cy - rect.top - dims.outer * 0.5;
    applyVisuals(true, baseLeft, baseTop, 0, 0, 0, 0);
    onChange(0, 0, 0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe fallback
    }
    resetStick();
  };

  return (
    <div
      ref={zoneRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onLostPointerCapture={releasePointer}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Movement joystick area"
      role="application"
      className={`game-touch-surface fixed left-0 bottom-0 z-10 ${
        disabled ? 'pointer-events-none opacity-40' : 'pointer-events-auto cursor-pointer'
      }`}
      style={{
        width: compactLandscape ? '44vw' : '46vw',
        maxWidth: compactLandscape ? 320 : 380,
        minWidth: dims.outer + 48,
        height: compactLandscape ? '68vh' : '58vh',
        maxHeight: 360,
        minHeight: dims.outer + 48,
      }}
    >
      {/* Floating outer joystick ring (rests gently in bottom-left when idle, snaps under thumb on touch) */}
      <div
        ref={ringRef}
        className="pointer-events-none absolute flex items-center justify-center rounded-full"
        style={{
          width: dims.outer,
          height: dims.outer,
          left: compactLandscape ? 14 : 18,
          bottom: compactLandscape ? 12 : 18,
        }}
      >
        {/* Outer translucent ring */}
        <div
          className={`absolute inset-0 rounded-full border-2 transition-colors duration-150 ${
            active
              ? 'bg-[#121629]/72 border-amber-400/80 shadow-[0_0_26px_rgba(245,158,11,0.28)]'
              : 'bg-[#0b0d17]/48 border-amber-200/25'
          }`}
        />

        {/* Rotating directional aim chevron indicator when steering */}
        <div
          ref={arrowRef}
          className="pointer-events-none absolute inset-0 flex items-center justify-end pr-1.5 opacity-0"
        >
          <div className="h-2.5 w-2.5 rotate-45 border-t-2 border-r-2 border-amber-300/95" />
        </div>

        {/* Subtle cardinal direction dots */}
        <span className="pointer-events-none absolute top-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/30" />
        <span className="pointer-events-none absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/30" />
        <span className="pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/30" />
        <span className="pointer-events-none absolute right-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/30" />

        {/* Movable thumbstick medallion */}
        <div
          ref={knobRef}
          className={`pointer-events-none rounded-full border-2 flex items-center justify-center ${
            active
              ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-50 shadow-[0_4px_18px_rgba(245,158,11,0.5)]'
              : 'bg-gradient-to-b from-[#2c3352]/90 to-[#171b2e]/90 border-amber-200/40 shadow-md'
          }`}
          style={{
            width: dims.knob,
            height: dims.knob,
          }}
        >
          <div
            className={`h-3 w-3 rounded-full ${
              active ? 'bg-amber-50/95' : 'bg-amber-300/45'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
