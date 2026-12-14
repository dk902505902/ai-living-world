import React from 'react';
import { Crown, FolderOpen, Shield, Sparkles } from 'lucide-react';
import { LeadershipCharacterId } from '../types/LeadershipAITypes';

export type AetherChatFolder = 'aether' | LeadershipCharacterId;

interface AetherSubfolderBarProps {
  activeFolder: AetherChatFolder;
  companionName: string;
  compact?: boolean;
  onSelectFolder: (folder: AetherChatFolder) => void;
}

const FOLDERS: Array<{
  id: AetherChatFolder;
  label: string;
  subtitle: string;
  activeClass: string;
  idleClass: string;
}> = [
  {
    id: 'aether',
    label: 'AETHER',
    subtitle: 'Guide',
    activeClass: 'bg-cyan-500/20 border-cyan-300/60 text-cyan-100',
    idleClass: 'bg-[#11162a] border-white/10 text-slate-300 hover:text-cyan-100 hover:border-cyan-400/35',
  },
  {
    id: 'mayor',
    label: 'Mayor',
    subtitle: '1-to-1',
    activeClass: 'bg-amber-500/20 border-amber-300/60 text-amber-100',
    idleClass: 'bg-[#11162a] border-white/10 text-slate-300 hover:text-amber-100 hover:border-amber-300/35',
  },
  {
    id: 'commander',
    label: 'Commander',
    subtitle: '1-to-1',
    activeClass: 'bg-rose-500/20 border-rose-400/60 text-rose-100',
    idleClass: 'bg-[#11162a] border-white/10 text-slate-300 hover:text-rose-100 hover:border-rose-400/35',
  },
];

/**
 * Compact touch-friendly subfolder switcher inside the AETHER panel.
 * Lets the player switch seamlessly between private 1-to-1 channels:
 * AETHER, Mayor Aldric, and Commander Lyra while keeping each chat isolated.
 */
export const AetherSubfolderBar: React.FC<AetherSubfolderBarProps> = ({
  activeFolder,
  companionName,
  compact = false,
  onSelectFolder,
}) => {
  return (
    <nav
      aria-label="AETHER private chat folders"
      className={`shrink-0 border-b border-white/10 bg-[#0d1224] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      {!compact && (
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400">
          <FolderOpen className="w-3 h-3 text-amber-300/80 shrink-0" />
          <span>AETHER Channels · Private 1-to-1</span>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {FOLDERS.map((folder) => {
          const isActive = activeFolder === folder.id;
          const displayLabel = folder.id === 'aether' ? companionName : folder.label;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[36px] rounded-lg border px-2 py-1 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                isActive ? folder.activeClass : folder.idleClass
              }`}
            >
              {folder.id === 'aether' && <Sparkles className="w-3.5 h-3.5 shrink-0" />}
              {folder.id === 'mayor' && <Crown className="w-3.5 h-3.5 shrink-0" />}
              {folder.id === 'commander' && <Shield className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{displayLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
