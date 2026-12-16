import type { IDBPDatabase } from 'idb';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';

import { openTripDb, type SyncOperation, type TripDb } from '@/services/db';
import { createSyncEngine, enqueue, pendingCount, type SyncApi } from '@/services/sync/queue';

interface Deps {
  api: SyncApi;
  /** Where `online` / `offline` events come from (window in the app). */
  events?: EventTarget;
  isOnline?: () => boolean;
}

/**
 * Offline state of the signed-in account (DESIGN.md §5, sync rules): opens its database,
 * counts what waits, and sends it at start, when the device comes back online, when a
 * backoff runs out, and on the "Synchronizuj" button.
 */
export const useSync = defineStore('sync', () => {
  const online = ref(true);
  const pending = ref(0);
  const syncing = ref(false);
  const db = shallowRef<IDBPDatabase<TripDb> | null>(null);
  let deps: Required<Deps> | null = null;
  let engine: ReturnType<typeof createSyncEngine> | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let session = 0; // bumped by stop(): work from an earlier account is dropped

  const status = computed(() =>
    !online.value ? 'offline' : pending.value > 0 ? 'pending' : 'synced',
  );

  const onOnline = () => {
    online.value = true;
    void flush();
  };
  const onOffline = () => (online.value = false);

  /** Returns whether everything due went out. */
  async function flush({ force = false } = {}) {
    if (!engine || !online.value) return false;
    const mine = session;
    clearTimeout(retry);
    syncing.value = true;
    try {
      const outcome = await engine.flush({ force });
      if (mine !== session) return false;
      pending.value = outcome.pending;
      if (outcome.retryAt !== null) {
        retry = setTimeout(() => void flush(), Math.max(0, outcome.retryAt - Date.now()));
      }
      return outcome.pending === 0;
    } finally {
      if (mine === session) syncing.value = false;
    }
  }

  function stop() {
    session++;
    clearTimeout(retry);
    deps?.events.removeEventListener('online', onOnline);
    deps?.events.removeEventListener('offline', onOffline);
    db.value?.close();
    db.value = null;
    engine = null;
    pending.value = 0;
    syncing.value = false;
  }

  return {
    online,
    pending,
    syncing,
    status,
    /** The local database of the signed-in account (null when signed out). */
    db,
    use(given: Deps) {
      deps = {
        api: given.api,
        events: given.events ?? window,
        isOnline: given.isOnline ?? (() => navigator.onLine),
      };
    },
    async start(userId: string) {
      if (!deps) throw new Error('useSync: call use(deps) first');
      stop();
      const mine = session;
      const opened = await openTripDb(userId);
      if (mine !== session) return void opened.close(); // stopped while opening
      db.value = opened;
      engine = createSyncEngine({ db: opened, api: deps.api });
      online.value = deps.isOnline();
      deps.events.addEventListener('online', onOnline);
      deps.events.addEventListener('offline', onOffline);
      pending.value = await pendingCount(opened);
      await flush();
    },
    stop,
    /** Queues a local change and sends it right away when possible. */
    async record(operation: SyncOperation) {
      if (!db.value) throw new Error('useSync: not started');
      await enqueue(db.value, operation);
      pending.value = await pendingCount(db.value);
      await flush();
    },
    /** The button: try everything now, backoff or not. */
    syncNow: () => flush({ force: true }),
  };
});
