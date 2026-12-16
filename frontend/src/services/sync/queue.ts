import type { IDBPDatabase } from 'idb';

import type { QueueItem, SyncOperation, TripDb } from '@/services/db';

/**
 * Offline changes waiting for POST /sync (DESIGN.md: offline-first, last write wins).
 * - One pending change per record: a newer one replaces it in place, so a trip still goes
 *   before the entries written after it.
 * - The server decides conflicts by `updated_at` (newer wins, `skipped` = it already has
 *   something newer); either way the change is done.
 * - A failed send waits longer each time (backoff with jitter, at most 5 min).
 * When to flush (start, online, retryAt, the button) is up to the caller: stores/sync.
 */
/** The part of ApiClient the queue needs (ApiClient fits; tests pass a fake). */
export interface SyncApi {
  post: (path: string, body?: unknown) => Promise<unknown>;
}

interface SyncResult {
  client_id: string;
  status: 'applied' | 'skipped' | 'not_found';
  id?: string | null;
}

type Db = IDBPDatabase<TripDb>;

/** retryAt: when the earliest waiting change may be tried again (null: nothing waits). */
interface FlushOutcome {
  sent: number;
  pending: number;
  retryAt: number | null;
}

const BATCH = 200; // backend: SyncRequest.operations max_length
const BASE_MS = 1_000;
const MAX_MS = 5 * 60_000;

/** Delay before retry n (1-based): 2 s, 4 s, 8 s … ±50 % jitter, capped at 5 minutes. */
export function backoff(attempts: number, random = Math.random): number {
  const delay = Math.min(MAX_MS, BASE_MS * 2 ** attempts);
  return Math.min(MAX_MS, Math.round(delay * (0.5 + random())));
}

export async function enqueue(db: Db, operation: SyncOperation): Promise<void> {
  const tx = db.transaction('queue', 'readwrite');
  const [existing] = await tx.store.index('by-record').getAll(operation.client_id);
  if (existing) await tx.store.put({ ...existing, operation, attempts: 0, next_at: 0 });
  else await tx.store.add({ operation, attempts: 0, next_at: 0 });
  await tx.done;
}

export const pendingCount = (db: Db) => db.count('queue');

const same = (a: SyncOperation, b: SyncOperation) => JSON.stringify(a) === JSON.stringify(b);

export function createSyncEngine({
  db,
  api,
  now = Date.now,
}: {
  db: Db;
  api: SyncApi;
  now?: () => number;
}) {
  let flushing: Promise<FlushOutcome> | null = null;

  async function retryLater(items: QueueItem[]) {
    const tx = db.transaction('queue', 'readwrite');
    for (const item of items) {
      const stored = await tx.store.get(item.seq!);
      if (!stored || !same(stored.operation, item.operation)) continue; // replaced meanwhile
      const attempts = stored.attempts + 1;
      await tx.store.put({ ...stored, attempts, next_at: now() + backoff(attempts) });
    }
    await tx.done;
  }

  /** Removes what the server took, remembers its ids; returns what must be tried again. */
  async function settle(items: QueueItem[], results: SyncResult[]) {
    const byId = new Map(results.map((r) => [r.client_id, r]));
    const again: QueueItem[] = [];
    let done = 0;
    const tx = db.transaction(['queue', 'trips', 'entries'], 'readwrite');
    for (const item of items) {
      const { operation } = item;
      const result = byId.get(operation.client_id);
      const finished =
        result && (result.status !== 'not_found' || operation.op.startsWith('delete')); // gone already
      if (!finished) {
        again.push(item);
        continue;
      }
      const stored = await tx.objectStore('queue').get(item.seq!);
      // A newer change for this record arrived while this one was on its way: keep it.
      if (stored && same(stored.operation, operation))
        await tx.objectStore('queue').delete(item.seq!);
      done++;
      if (!result.id) continue;
      const store =
        operation.op === 'upsert_trip'
          ? 'trips'
          : operation.op === 'upsert_entry'
            ? 'entries'
            : null;
      if (!store) continue;
      const record = await tx.objectStore(store).get(operation.client_id);
      if (record && record.id !== result.id)
        await tx.objectStore(store).put({ ...record, id: result.id });
    }
    await tx.done;
    return { done, again };
  }

  async function run(force: boolean) {
    let sent = 0;
    for (;;) {
      const due = (await db.getAll('queue')).filter((item) => force || item.next_at <= now());
      if (due.length === 0) break;
      const batch = due.slice(0, BATCH);
      let results: SyncResult[];
      try {
        ({ results } = (await api.post('/sync', {
          operations: batch.map((item) => item.operation),
        })) as { results: SyncResult[] });
      } catch {
        await retryLater(batch); // offline, server down, session over: all wait
        break;
      }
      const { done, again } = await settle(batch, results);
      sent += done;
      await retryLater(again);
      if (due.length <= BATCH) break;
    }
    const waiting = await db.getAll('queue');
    const retryAt = waiting.length ? Math.min(...waiting.map((item) => item.next_at)) : null;
    return { sent, pending: waiting.length, retryAt };
  }

  /**
   * Sends what is due (force: everything, e.g. the user pressed the button); one flush at
   * a time (callers share the running one).
   */
  function flush({ force = false } = {}) {
    flushing ??= run(force).finally(() => (flushing = null));
    return flushing;
  }

  return { flush };
}
