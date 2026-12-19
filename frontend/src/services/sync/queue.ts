import type { IDBPDatabase } from 'idb';

import { ApiError } from '@/api/client';
import {
  imageBlob,
  type LocalPhoto,
  type QueueItem,
  type SyncOperation,
  type TripDb,
} from '@/services/db';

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
  delete: (path: string) => Promise<unknown>;
}

interface SyncResult {
  client_id: string;
  status: 'applied' | 'skipped' | 'not_found';
  id?: string | null;
}

type Db = IDBPDatabase<TripDb>;

/**
 * retryAt: when the earliest waiting change may be tried again (null: nothing waits).
 * photoFailed: a photo did not reach the server (it will be tried again, or it was refused).
 * refused: the server refused a change as invalid; it was set aside (stays on this device).
 */
interface FlushOutcome {
  sent: number;
  pending: number;
  retryAt: number | null;
  photoFailed: boolean;
  refused: boolean;
}

const BATCH = 200; // backend: SyncRequest.operations max_length
const BATCH_BYTES = 1_000_000; // a track is up to ~100 kB: a few per request on a slow link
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

/** A photo still has to reach the server (or leave it). */
const photoWaits = (photo: LocalPhoto) => photo.deleted || (!photo.uploaded && !photo.rejected);

/** Changes and photos not on the server yet. */
export async function pendingCount(db: Db) {
  const photos = (await db.getAll('photos')).filter(photoWaits).length;
  return (await db.count('queue')) + photos;
}

const PHOTO_RETRY_MS = 30_000;
const EXTENSION: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };

const same = (a: SyncOperation, b: SyncOperation) => JSON.stringify(a) === JSON.stringify(b);

/** Where a record's server id goes once its upsert is applied. */
const STORES: Partial<Record<SyncOperation['op'], 'trips' | 'entries' | 'tracks'>> = {
  upsert_trip: 'trips',
  upsert_entry: 'entries',
  upsert_track: 'tracks',
};

/** The next request: up to BATCH changes and about BATCH_BYTES, at least one change. */
function take(due: QueueItem[]) {
  let bytes = 0;
  let count = 0;
  for (const item of due.slice(0, BATCH)) {
    bytes += JSON.stringify(item.operation).length;
    if (count > 0 && bytes > BATCH_BYTES) break;
    count++;
  }
  return due.slice(0, count);
}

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
  let next: Promise<FlushOutcome> | null = null; // asked for while one ran
  let nextForce = false;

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
    const tx = db.transaction(['queue', 'trips', 'entries', 'tracks'], 'readwrite');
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
      const store = STORES[operation.op];
      if (!store) continue;
      const record = await tx.objectStore(store).get(operation.client_id);
      if (record && record.id !== result.id)
        await tx.objectStore(store).put({ ...record, id: result.id });
    }
    await tx.done;
    return { done, again };
  }

  /**
   * Photos go one by one after the queue (an entry needs its server id first): uploads,
   * then removals. Returns how many went and whether something failed and should be retried.
   */
  async function sendPhotos() {
    let sent = 0;
    let refused = false;
    for (const photo of await db.getAll('photos')) {
      if (!photoWaits(photo)) continue;
      try {
        if (photo.deleted) {
          if (photo.server_id) await api.delete(`/photos/${photo.server_id}`).catch(gone);
          await db.delete('photos', photo.id);
          sent++;
          continue;
        }
        const entry = await db.get('entries', photo.entry_client_id);
        if (!entry?.id) continue; // the entry has not reached the server yet
        const form = new FormData();
        const blob = imageBlob(photo.image);
        form.append('file', blob, `${photo.id}.${EXTENSION[blob.type] ?? 'webp'}`);
        form.append('width', String(photo.width));
        form.append('height', String(photo.height));
        const out = (await api.post(`/entries/${entry.id}/photos`, form)) as { id: string };
        await settlePhoto(photo.id, { uploaded: true, server_id: out.id });
        sent++;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 404) {
          await db.delete('photos', photo.id); // its entry was deleted on the server
        } else if (status === 413 || status === 415 || status === 422) {
          await settlePhoto(photo.id, { rejected: true });
          refused = true;
        } else {
          return { sent, failed: true, refused }; // offline, asleep, storage down: later
        }
      }
    }
    return { sent, failed: false, refused };
  }

  /** Records an upload unless the photo was removed meanwhile (then the removal goes next). */
  async function settlePhoto(id: string, changes: Partial<LocalPhoto>) {
    const tx = db.transaction('photos', 'readwrite');
    const current = await tx.store.get(id);
    if (current) await tx.store.put({ ...current, ...changes });
    await tx.done;
  }

  /** Takes a change the server will never accept out of the queue (it stays on the device). */
  async function setAside(item: QueueItem) {
    const tx = db.transaction('queue', 'readwrite');
    const stored = await tx.store.get(item.seq!);
    if (stored && same(stored.operation, item.operation)) await tx.store.delete(item.seq!);
    await tx.done;
    console.warn('sync: the server refused a change', item.operation.op, item.operation.client_id);
  }

  async function run(force: boolean) {
    let sent = 0;
    let refused = false;
    // each change goes at most once a flush; a newer one for the same record still goes
    const tried = new Map<number, SyncOperation>();
    const fresh = (item: QueueItem) => {
      const sent = tried.get(item.seq!);
      return !sent || !same(sent, item.operation);
    };
    let alone: QueueItem[] = []; // a refused request, sent again one change at a time
    for (;;) {
      let batch: QueueItem[];
      if (alone.length) batch = [alone.shift()!];
      else {
        const due = (await db.getAll('queue')).filter(
          (item) => fresh(item) && (force || item.next_at <= now()),
        );
        if (due.length === 0) break;
        batch = take(due);
        for (const item of batch) tried.set(item.seq!, item.operation);
      }
      let results: SyncResult[];
      try {
        ({ results } = (await api.post('/sync', {
          operations: batch.map((item) => item.operation),
        })) as { results: SyncResult[] });
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          // one bad change fails the whole request: find it, and let the others through
          if (batch.length > 1) alone = batch;
          else await setAside(batch[0]!);
          refused ||= batch.length === 1;
          continue;
        }
        await retryLater([...batch, ...alone]); // offline, server down, session over: all wait
        break;
      }
      const { done, again } = await settle(batch, results);
      sent += done;
      await retryLater(again);
    }
    const photos = await sendPhotos();
    sent += photos.sent;
    const waiting = await db.getAll('queue');
    const times = waiting.map((item) => item.next_at);
    if (photos.failed) times.push(now() + PHOTO_RETRY_MS);
    const retryAt = times.length ? Math.min(...times) : null;
    return {
      sent,
      pending: await pendingCount(db),
      retryAt,
      photoFailed: photos.failed || photos.refused,
      refused,
    };
  }

  /**
   * Sends what is due (force: everything, e.g. the user pressed the button); one flush at
   * a time. A call while one runs gets one more run after it: a change made during the
   * running one may have missed its last look at the queue.
   */
  function flush({ force = false } = {}): Promise<FlushOutcome> {
    if (!flushing) {
      flushing = run(force).finally(() => (flushing = null));
      return flushing;
    }
    nextForce ||= force;
    next ??= flushing.then(() => {
      const forced = nextForce;
      next = null;
      nextForce = false;
      return flush({ force: forced });
    });
    return next;
  }

  return { flush };
}

/** A photo already gone from the server is deleted as far as we care. */
function gone(error: unknown) {
  if (!(error instanceof ApiError && error.status === 404)) throw error;
}
