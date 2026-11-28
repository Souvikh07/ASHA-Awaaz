import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { useAuth } from '../store/AuthContext';

export function OfflineBanner({ isOnline, pendingCount, isSyncing, onSyncNow }) {
  const { t } = useAuth();

  if (isOnline && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className={`px-4 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
        !isOnline ? 'bg-amber-100 text-amber-950 border-b border-amber-200' : 'bg-brand-50 text-brand-900 border-b border-brand-200'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span className="truncate">
          {!isOnline
            ? t.offlineBanner
            : t.pendingSyncBanner.replace('{count}', String(pendingCount))}
        </span>
      </div>
      {isOnline && pendingCount > 0 && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          className="px-3 py-1 rounded-xl bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? t.syncing : t.syncNow}
        </button>
      )}
    </div>
  );
}
