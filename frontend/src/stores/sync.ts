import type { IDBPDatabase } from 'idb';
import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';

import { deleteTripDb, openTripDb, type SyncOperation, type TripDb } from '@/services/db';
import { createSyncEngine, enqueue, pendingCount, type SyncApi } from '@/services/sync/queue';

interface Deps {
  /** POST /sync, and GET /health to wake the server. */
  api: SyncApi & { get: (path: string) => Promise<unknown> };
  /** Where `online` / `offline` events come from (window in the app). */
  events?: EventTarget;
  isOnline?: () => boolean;
  /**
   * Another tab deletes or upgrades this account's database: this one has closed it and
   * starts again (the app reloads, picking up the new database or version).
   */
  onReplaced?: () => void;
}

/** unknown: not asked yet (or offline); connecting: the free server may take a minute. */
type ServerState = 'unknown' | 'connecting' | 'up' | 'down';

const WAKE_MS = 2 * 60_000; // a sleeping Render instance takes up to about a minute
const KNOCK_GAP_MS = 3_000;
const REWAKE_MS = 60_000; // after giving up: changes still waiting try again this much later
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Offline state of the signed-in account (DESIGN.md §5, sync rules): opens its database,
 * wakes the server, counts what waits, and sends it at start, when the device comes back online, when a
 * backoff runs out, and on the "Synchronizuj" button.
 */
export const useSync = defineStore('sync', () => {
  const online = ref(true);
  const pending = ref(0);
  /** The last send left a photo off the server: the app says so once (App.vue). */
  const photoFailed = ref(false);
  /** The server refused a change as invalid in the last send (it stays on this device). */
  const refused = ref(false);
  const syncing = ref(false);
  const server = ref<ServerState>('unknown');
  let waking: Promise<boolean> | null = null;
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

  /**
   * Knocks on GET /health until the server answers (it sleeps when idle on the free plan),
   * for at most WAKE_MS. Local work never waits for this; only sending does.
   */
  function wake(): Promise<boolean> {
    if (server.value === 'up') return Promise.resolve(true);
    const mine = session;
    waking ??= (async () => {
      server.value = 'connecting';
      const until = Date.now() + WAKE_MS;
      for (;;) {
        try {
          await deps!.api.get('/health');
          if (mine === session) server.value = 'up';
          return mine === session;
        } catch {
          if (mine !== session) return false;
          if (Date.now() >= until || !online.value) {
            server.value = 'down';
            return false;
          }
          await sleep(KNOCK_GAP_MS);
        }
      }
    })().finally(() => (waking = null));
    return waking;
  }

  let lastFlush: Promise<boolean> = Promise.resolve(true);

  /** Returns whether everything due went out. */
  function flush(options: { force?: boolean } = {}) {
    return (lastFlush = send(options));
  }

  async function send({ force = false } = {}) {
    if (!engine || !online.value) return false;
    const mine = session;
    const up = await wake();
    if (mine !== session) return false;
    if (!up) {
      // still down after the whole wake window: try again later on our own
      clearTimeout(retry);
      if (pending.value > 0) retry = setTimeout(() => void flush(), REWAKE_MS);
      return false;
    }
    clearTimeout(retry);
    syncing.value = true;
    const current = engine!; // stop() may clear it while we wait
    try {
      const outcome = await current.flush({ force });
      if (mine !== session) return false;
      pending.value = outcome.pending;
      photoFailed.value = outcome.photoFailed;
      refused.value = outcome.refused;
      if (outcome.retryAt !== null) {
        retry = setTimeout(() => void flush(), Math.max(0, outcome.retryAt - Date.now()));
      }
      return outcome.pending === 0;
    } catch (error) {
      if (mine !== session) return false; // signed out meanwhile: its database is closed
      throw error;
    } finally {
      if (mine === session) syncing.value = false;
    }
  }

  async function start(userId: string) {
    if (!deps) throw new Error('useSync: call use(deps) first');
    stop();
    const mine = session;
    const opened = await openTripDb(userId, {
      blocking: () => {
        opened.close();
        if (db.value === opened) deps?.onReplaced();
      },
    });
    if (mine !== session) return void opened.close(); // stopped while opening
    db.value = opened;
    engine = createSyncEngine({ db: opened, api: deps.api });
    online.value = deps.isOnline();
    deps.events.addEventListener('online', onOnline);
    deps.events.addEventListener('offline', onOffline);
    pending.value = await pendingCount(opened);
    await flush();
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
    photoFailed.value = false;
    refused.value = false;
    syncing.value = false;
    server.value = 'unknown';
    waking = null;
  }

  return {
    online,
    pending,
    photoFailed,
    refused,
    syncing,
    status,
    server,
    /** The local database of the signed-in account (null when signed out). */
    db,
    use(given: Deps) {
      deps = {
        api: given.api,
        events: given.events ?? window,
        isOnline: given.isOnline ?? (() => navigator.onLine),
        onReplaced: given.onReplaced ?? (() => window.location.reload()),
      };
    },
    start,
    stop,
    /**
     * Diagnostics' "clear local data": deletes this account's database on the device, then
     * opens it anew and fetches everything from the server. What was not sent is lost (the
     * view says how much first). Rejects with "blocked" while another tab holds it open.
     */
    async clearLocal(userId: string) {
      stop();
      try {
        await deleteTripDb(userId);
      } finally {
        await start(userId);
      }
    },
    /**
     * Queues a local change; resolves once it is safe on the device. Sending starts right
     * away in the background (it may wait a minute for a sleeping server; the UI must not).
     */
    async record(operation: SyncOperation) {
      if (!db.value) throw new Error('useSync: not started');
      await enqueue(db.value, operation);
      pending.value = await pendingCount(db.value);
      void flush();
    },
    /** The send in progress (or the last one) has finished: for tests and the button. */
    settled: () => lastFlush,
    /** The button: try everything now, backoff or not. */
    syncNow: () => flush({ force: true }),
  };
});
