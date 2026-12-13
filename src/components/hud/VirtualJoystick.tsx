import React, { useCallback, useRef, useState } from 'react';
import { JoystickSize } from '../../game/core/GameStateTypes';

interface VirtualJoystickProps {
  size: JoystickSize;
  compactLandscape?: boolean;
  disabled?: boolean;
  onChange: (x: number, y: number, magnitude: number) => void;
}

const SIZE_MAP: Record<JoystickSize, { outer: number; knob: number; maxDist: number }> = {
  compact: { outer: 112, knob: 44, maxDist: 42 },
  standard: { outer: 132, knob: 52, maxDist: 50 },
  large: { outer: 152, knob: 60, maxDist: 58 },
};

/**
 * Brawl Stars-inspired multi-touch 360-degree virtual joystick.
 * Captures its own pointerId so movement and right-side buttons work simultaneously.
 */
export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  size,
  compactLandscape = false,
  disabled = false,
  onChange,
}) => {
  const baseDims = SIZE_MAP[size];
  const scale = compactLandscape ? 0.86 : 1;
  const dims = {
    outer: Math.round(baseDims.outer * scale),
    knob: Math.round(baseDims.knob * scale),
    maxDist: Math.round(baseDims.maxDist * scale),
  };
  const zoneRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [active, setActive] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const updateFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled) {
        onChange(0, 0, 0);
        return;
      }
      const dx = clientX - centerRef.current.x;
      const dy = clientY - centerRef.current.y;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, dims.maxDist);
      const angle = Math.atan2(dy, dx);

      const ox = Math.cos(angle) * clampedDist;
      const oy = Math.sin(angle) * clampedDist;
      setOffset({ x: ox, y: oy });

      const rawMag = clampedDist / dims.maxDist;
      const deadzone = 0.12;
      if (rawMag < deadzone) {
        onChange(0, 0, 0);
        return;
      }

      const normMag = (rawMag - deadzone) / (1 - deadzone);
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      onChange(nx, ny, Math.min(1, normMag));
    },
    [dims.maxDist, disabled, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;

    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    // Anchor center to the joystick ring center for predictable thumb muscle memory
    centerRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };

    setActive(true);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    pointerIdRef.current = null;
    setActive(false);
    setOffset({ x: 0, y: 0 });
    onChange(0, 0, 0);
  };

  return (
    <div
      ref={zoneRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releasePointer}
      onPointerCancel={releasePointer}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Movement joystick"
      role="application"
      className="game-touch-surface relative flex items-center justify-center rounded-full cursor-pointer"
      style={{
        width: dims.outer,
        height: dims.outer,
      }}
    >
      {/* Outer etched medieval brass/slate ring */}
      <div
        className={`absolute inset-0 rounded-full border-2 transition-colors duration-150 ${
          active
            ? 'bg-[#121629]/75 border-amber-400/70 shadow-[0_0_24px_rgba(245,158,11,0.22)]'
            : 'bg-[#0b0d17]/65 border-amber-200/25'
        }`}
      />

      {/* Cardinal direction tick marks */}
      <span className="pointer-events-none absolute top-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/35" />
      <span className="pointer-events-none absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/35" />
      <span className="pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/35" />
      <span className="pointer-events-none absolute right-2.5 h-1.5 w-1.5 rounded-full bg-amber-200/35" />

      {/* Movable thumbstick medallion */}
      <div
        className={`pointer-events-none rounded-full border-2 flex items-center justify-center ${
          active
            ? 'bg-gradient-to-b from-amber-300 to-amber-600 border-amber-100 shadow-[0_4px_16px_rgba(245,158,11,0.45)]'
            : 'bg-gradient-to-b from-[#2c3352] to-[#171b2e] border-amber-200/45 shadow-md'
        }`}
        style={{
          width: dims.knob,
          height: dims.knob,
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          transition: active ? 'none' : 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className={`h-3 w-3 rounded-full ${
            active ? 'bg-amber-50/90' : 'bg-amber-300/45'
          }`}
        />
      </div>
    </div>
  );
};
