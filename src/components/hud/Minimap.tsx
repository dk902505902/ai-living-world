import React from 'react';
import {
  DUNGEON_INTERACTABLES,
  DUNGEON_ROOMS,
} from '../../game/world/DungeonMapData';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  compact?: boolean;
}

/**
 * Compact medieval radar minimap showing dungeon rooms, relics,
 * and live player position & facing direction arrow.
 */
export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  compact = false,
}) => {
  // World bounds: X [-17..17] (34m), Z [-22..20] (42m)
  const mapX = (wx: number) => ((wx + 18) / 36) * 100;
  const mapY = (wz: number) => ((wz + 23) / 44) * 100;

  const px = mapX(playerX);
  const py = mapY(playerZ);
  // Three.js yaw: 0 faces +Z (down on map), PI faces -Z (up on map), +PI/2 faces +X (right)
  const headingDeg = (Math.atan2(Math.sin(playerYaw), Math.cos(playerYaw)) * 180) / Math.PI;

  return (
    <div
      className={`relative ${
        compact ? 'h-[72px] w-[72px]' : 'h-[86px] w-[86px] sm:h-[100px] sm:w-[100px]'
      } rounded-full bg-[#0b0d17]/85 border border-amber-300/35 overflow-hidden shadow-lg shrink-0`}
      aria-label="Dungeon minimap"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {/* Subtle compass crosshairs */}
        <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(148,163,184,0.12)" strokeWidth="0.6" />
        <line x1="6" y1="50" x2="94" y2="50" stroke="rgba(148,163,184,0.12)" strokeWidth="0.6" />

        {/* Dungeon rooms */}
        {DUNGEON_ROOMS.map((room) => {
          const x = mapX(room.minX);
          const y = mapY(room.minZ);
          const w = mapX(room.maxX) - x;
          const h = mapY(room.maxZ) - y;
          return (
            <rect
              key={room.id}
              x={x}
              y={y}
              width={w}
              height={h}
              fill="rgba(79, 92, 148, 0.42)"
              stroke="rgba(217, 155, 67, 0.55)"
              strokeWidth="1.1"
              rx="1.2"
            />
          );
        })}

        {/* Relic & beacon markers */}
        {DUNGEON_INTERACTABLES.filter((i) => i.isRelic).map((item) => (
          <circle
            key={item.id}
            cx={mapX(item.x)}
            cy={mapY(item.z)}
            r="2.1"
            fill={item.type === 'beacon' ? '#818cf8' : '#fbbf24'}
          />
        ))}

        {/* Player directional chevron */}
        <g transform={`translate(${px}, ${py}) rotate(${-headingDeg + 180})`}>
          <polygon
            points="0,-5.2 3.6,3.8 0,1.6 -3.6,3.8"
            fill="#fef3c7"
            stroke="#d97706"
            strokeWidth="0.9"
          />
        </g>
      </svg>

      {/* North compass indicator */}
      <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-semibold text-amber-300/80 leading-none">
        N
      </span>
    </div>
  );
};
