import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed top-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-md bg-[#1f1610]/92 border border-amber-500/45 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode · Cached dungeon assets active</span>
    </div>
  );
};
