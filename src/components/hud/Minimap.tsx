import React from 'react';
import { WorldRegionId } from '../../game/core/GameStateTypes';
import {
  DUNGEON_EXIT_PORTAL,
  DUNGEON_INTERACTABLES,
  DUNGEON_ROOMS,
} from '../../game/world/DungeonMapData';
import {
  FOREST_DUNGEON_RETURN,
  FOREST_INTERACTABLES,
  FOREST_LANDMARKS,
  FOREST_VILLAGE_GATE,
  getStreamCenterZ,
} from '../../game/world/environment/TerrainManager';
import {
  COMMANDER_HOME_POS,
  MAYOR_HOME_POS,
  VILLAGE_BUILDINGS,
  VILLAGE_EXPANSION_PLOTS,
  VILLAGE_SOUTH_GATE,
} from '../../game/world/regions/VillageMapData';

interface MinimapProps {
  regionId: WorldRegionId;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  builtHouses?: number;
  compact?: boolean;
}

/**
 * Compact radar minimap adapting automatically to Ancient Dungeon,
 * Whispering Forest (with northern Village Road Gate), and Oakridge Village
 * (buildings, cobblestone crossroads, Mayor Aldric, Commander Lyra, South Gate).
 */
export const Minimap: React.FC<MinimapProps> = ({
  regionId,
  playerX,
  playerZ,
  playerYaw,
  builtHouses = 0,
  compact = false,
}) => {
  const isForest = regionId === 'forest';
  const isVillage = regionId === 'village';

  const mapX = isForest
    ? (wx: number) => ((wx + 58) / 116) * 100
    : isVillage
      ? (wx: number) => ((wx + 46) / 92) * 100
      : (wx: number) => ((wx + 18) / 36) * 100;
  const mapY = isForest
    ? (wz: number) => ((wz + 62) / 96) * 100
    : isVillage
      ? (wz: number) => ((wz + 42) / 88) * 100
      : (wz: number) => ((wz + 23) / 44) * 100;

  const px = mapX(playerX);
  const py = mapY(playerZ);
  const headingDeg = (Math.atan2(Math.sin(playerYaw), Math.cos(playerYaw)) * 180) / Math.PI;

  const streamPoints = isForest
    ? Array.from({ length: 15 }, (_, i) => {
        const wx = -54 + (i / 14) * 108;
        const wz = getStreamCenterZ(wx);
        return `${mapX(wx).toFixed(1)},${mapY(wz).toFixed(1)}`;
      }).join(' ')
    : '';

  const borderClass = isForest
    ? 'bg-[#0c1a14]/88 border border-emerald-300/45'
    : isVillage
      ? 'bg-[#121622]/88 border border-amber-300/45'
      : 'bg-[#0b0d17]/85 border border-amber-300/35';

  return (
    <div
      className={`relative ${
        compact ? 'h-[72px] w-[72px]' : 'h-[86px] w-[86px] sm:h-[100px] sm:w-[100px]'
      } rounded-full overflow-hidden shadow-lg shrink-0 ${borderClass}`}
      aria-label={
        isVillage ? 'Oakridge Village minimap' : isForest ? 'Forest minimap' : 'Dungeon minimap'
      }
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(148,163,184,0.12)" strokeWidth="0.6" />
        <line x1="6" y1="50" x2="94" y2="50" stroke="rgba(148,163,184,0.12)" strokeWidth="0.6" />

        {regionId === 'dungeon' && (
          <>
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

            <rect
              x={mapX(DUNGEON_EXIT_PORTAL.x) - 4.2}
              y={mapY(DUNGEON_EXIT_PORTAL.z) - 1.6}
              width="8.4"
              height="3.2"
              rx="1"
              fill="#34d399"
              stroke="#ecfdf5"
              strokeWidth="0.6"
            />

            {DUNGEON_INTERACTABLES.filter((i) => i.isRelic).map((item) => (
              <circle
                key={item.id}
                cx={mapX(item.x)}
                cy={mapY(item.z)}
                r="2.1"
                fill={item.type === 'beacon' ? '#818cf8' : '#fbbf24'}
              />
            ))}
          </>
        )}

        {isForest && (
          <>
            <rect
              x={mapX(-54)}
              y={mapY(-58)}
              width={mapX(54) - mapX(-54)}
              height={mapY(29) - mapY(-58)}
              rx="6"
              fill="rgba(34, 84, 52, 0.35)"
              stroke="rgba(110, 231, 183, 0.3)"
              strokeWidth="0.9"
            />

            <polyline
              points={streamPoints}
              fill="none"
              stroke="rgba(56, 189, 248, 0.65)"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <g stroke="rgba(214, 181, 128, 0.72)" strokeWidth="1.7" strokeLinecap="round" fill="none">
              <polyline
                points={`${mapX(0)},${mapY(27.5)} ${mapX(0)},${mapY(6)} ${mapX(0)},${mapY(-16)} ${mapX(4)},${mapY(-40)} ${mapX(4)},${mapY(-56)}`}
              />
              <polyline points={`${mapX(0)},${mapY(6)} ${mapX(-15)},${mapY(5)} ${mapX(-28)},${mapY(2)}`} />
              <polyline points={`${mapX(0)},${mapY(6)} ${mapX(15)},${mapY(6)} ${mapX(28)},${mapY(4)}`} />
            </g>

            {FOREST_LANDMARKS.filter((l) => l.kind !== 'entrance' && l.kind !== 'crossroads').map(
              (lm) => (
                <circle
                  key={lm.id}
                  cx={mapX(lm.x)}
                  cy={mapY(lm.z)}
                  r={lm.kind === 'bridge' ? 2.0 : 2.5}
                  fill={lm.kind === 'bridge' ? '#d97706' : '#86efac'}
                  opacity="0.8"
                />
              )
            )}

            {FOREST_INTERACTABLES.filter((i) => i.isRelic).map((item) => (
              <circle
                key={item.id}
                cx={mapX(item.x)}
                cy={mapY(item.z)}
                r="2.1"
                fill={item.type === 'beacon' ? '#818cf8' : '#fbbf24'}
              />
            ))}

            {/* Northern Road Gate to Oakridge Village */}
            <rect
              x={mapX(FOREST_VILLAGE_GATE.x) - 4.4}
              y={mapY(FOREST_VILLAGE_GATE.z) - 1.6}
              width="8.8"
              height="3.4"
              rx="1"
              fill="#f59e0b"
              stroke="#fef3c7"
              strokeWidth="0.6"
            />

            {/* Dungeon Entrance marker (south) */}
            <rect
              x={mapX(FOREST_DUNGEON_RETURN.x) - 4.2}
              y={mapY(FOREST_DUNGEON_RETURN.z) - 2.0}
              width="8.4"
              height="3.6"
              rx="1"
              fill="#a78bfa"
              stroke="#fef3c7"
              strokeWidth="0.6"
            />
          </>
        )}

        {isVillage && (
          <>
            {/* Settlement perimeter */}
            <rect
              x={mapX(-42)}
              y={mapY(-36)}
              width={mapX(42) - mapX(-42)}
              height={mapY(42) - mapY(-36)}
              rx="5"
              fill="rgba(54, 83, 56, 0.38)"
              stroke="rgba(245, 198, 102, 0.35)"
              strokeWidth="0.9"
            />

            {/* Main cobblestone roads & central town square */}
            <line
              x1={mapX(0)}
              y1={mapY(-35)}
              x2={mapX(0)}
              y2={mapY(42)}
              stroke="rgba(203, 213, 225, 0.48)"
              strokeWidth="4.2"
            />
            <line
              x1={mapX(-30)}
              y1={mapY(3)}
              x2={mapX(30)}
              y2={mapY(3)}
              stroke="rgba(203, 213, 225, 0.42)"
              strokeWidth="3.6"
            />
            <circle
              cx={mapX(0)}
              cy={mapY(4)}
              r="8.2"
              fill="rgba(203, 213, 225, 0.35)"
              stroke="rgba(251, 191, 36, 0.45)"
              strokeWidth="0.8"
            />

            {/* Village buildings */}
            {VILLAGE_BUILDINGS.map((b) => {
              const bw = (b.width / 92) * 100;
              const bh = (b.depth / 88) * 100;
              const fill =
                b.style === 'town_hall'
                  ? 'rgba(59, 130, 246, 0.65)'
                  : b.style === 'commander_hq'
                    ? 'rgba(220, 38, 38, 0.6)'
                    : 'rgba(180, 145, 110, 0.55)';
              return (
                <rect
                  key={b.id}
                  x={mapX(b.x) - bw / 2}
                  y={mapY(b.z) - bh / 2}
                  width={bw}
                  height={bh}
                  rx="1"
                  fill={fill}
                  stroke="rgba(254, 243, 199, 0.45)"
                  strokeWidth="0.6"
                />
              );
            })}

            {/* Built World Owner expansion cottages */}
            {VILLAGE_EXPANSION_PLOTS.slice(0, builtHouses).map((b) => {
              const bw = (b.width / 92) * 100;
              const bh = (b.depth / 88) * 100;
              return (
                <rect
                  key={b.id}
                  x={mapX(b.x) - bw / 2}
                  y={mapY(b.z) - bh / 2}
                  width={bw}
                  height={bh}
                  rx="1"
                  fill="rgba(251, 191, 36, 0.7)"
                  stroke="rgba(255, 251, 235, 0.75)"
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Mayor Aldric (gold M) & Commander Lyra (crimson C) markers */}
            <g>
              <circle
                cx={mapX(MAYOR_HOME_POS.x)}
                cy={mapY(MAYOR_HOME_POS.z)}
                r="4.2"
                fill="#f59e0b"
                stroke="#fffbeb"
                strokeWidth="0.8"
              />
              <text
                x={mapX(MAYOR_HOME_POS.x)}
                y={mapY(MAYOR_HOME_POS.z) + 1.6}
                textAnchor="middle"
                fontSize="4.8"
                fontWeight="700"
                fill="#0b0d17"
              >
                M
              </text>
            </g>
            <g>
              <circle
                cx={mapX(COMMANDER_HOME_POS.x)}
                cy={mapY(COMMANDER_HOME_POS.z)}
                r="4.2"
                fill="#ef4444"
                stroke="#fef2f2"
                strokeWidth="0.8"
              />
              <text
                x={mapX(COMMANDER_HOME_POS.x)}
                y={mapY(COMMANDER_HOME_POS.z) + 1.6}
                textAnchor="middle"
                fontSize="4.8"
                fontWeight="700"
                fill="#ffffff"
              >
                C
              </text>
            </g>

            {/* South Forest Gate */}
            <rect
              x={mapX(VILLAGE_SOUTH_GATE.x) - 4.4}
              y={mapY(VILLAGE_SOUTH_GATE.z) - 2.0}
              width="8.8"
              height="3.4"
              rx="1"
              fill="#34d399"
              stroke="#ecfdf5"
              strokeWidth="0.6"
            />
          </>
        )}

        {/* Player directional chevron */}
        <g transform={`translate(${px}, ${py}) rotate(${-headingDeg + 180})`}>
          <polygon
            points="0,-5.2 3.6,3.8 0,1.6 -3.6,3.8"
            fill="#fef3c7"
            stroke={isForest ? '#059669' : isVillage ? '#eab308' : '#d97706'}
            strokeWidth="0.9"
          />
        </g>
      </svg>

      <span
        className={`pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-semibold leading-none ${
          isForest ? 'text-emerald-200/90' : 'text-amber-300/80'
        }`}
      >
        N
      </span>
    </div>
  );
};
