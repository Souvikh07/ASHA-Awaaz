import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { enqueueOfflineItem, getOfflineQueue, removeOfflineItem } from '../services/offlineDb';

export function useOfflineQueue({ onSynced, onSyncError } = {}) {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queue, setQueue] = useState([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshQueue = useCallback(async () => {
    const items = await getOfflineQueue();
    setQueue(items);
    return items;
  }, []);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return { synced: 0, failed: 0 };
    const items = await getOfflineQueue();
    if (!items.length) return { synced: 0, failed: 0 };

    setIsSyncing(true);
    let synced = 0;
    let failed = 0;

    try {
      const readyVisits = items.filter((i) => i.kind === 'visit' && i.payload).map((i) => i.payload);
      if (readyVisits.length > 0) {
        const res = await api.bulkSyncVisits(readyVisits);
        for (const r of res.results || []) {
          if (r.success) {
            const matched = items.find((i) => i.payload?.clientId === r.clientId);
            if (matched) await removeOfflineItem(matched.localId);
            synced += 1;
          } else {
            failed += 1;
          }
        }
      }

      // Process any offline text/audio dictations
      const voiceItems = items.filter((i) => i.kind === 'voice_text' && i.text);
      for (const vi of voiceItems) {
        try {
          await api.parseText(vi.text);
          await removeOfflineItem(vi.localId);
          synced += 1;
        } catch {
          failed += 1;
        }
      }

      await refreshQueue();
      if (synced > 0 && onSynced) onSynced(synced, failed);
    } catch (err) {
      if (onSyncError) onSyncError(err.message || 'Offline sync failed');
    } finally {
      setIsSyncing(false);
    }
    return { synced, failed };
  }, [onSynced, onSyncError, refreshQueue]);

  useEffect(() => {
    refreshQueue();
    const goOnline = () => {
      setIsOnline(true);
      syncNow();
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [refreshQueue, syncNow]);

  const queueVisit = useCallback(
    async (visitPayload) => {
      const localId = visitPayload.clientId || `local-${Date.now()}`;
      await enqueueOfflineItem({
        localId,
        kind: 'visit',
        payload: visitPayload,
        createdAt: Date.now()
      });
      await refreshQueue();
      return localId;
    },
    [refreshQueue]
  );

  return {
    isOnline,
    queue,
    pendingCount: queue.length,
    isSyncing,
    queueVisit,
    syncNow,
    refreshQueue
  };
}
