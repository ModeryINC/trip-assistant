// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SyncOperation } from '@/services/db';
import { useSync } from '../sync';

const op = (client_id: string): SyncOperation => ({
  op: 'upsert_trip',
  client_id,
  updated_at: '2026-07-01T08:00:00Z',
  data: {
    title: 'Bieszczady',
    description: null,
    start_date: null,
    end_date: null,
    status: 'active',
    visibility: 'private',
  },
});

type Body = { operations: { client_id: string }[] };
const applied = async (_path: string, body: unknown) => ({
  results: (body as Body).operations.map((o) => ({ client_id: o.client_id, status: 'applied' })),
});

const healthy = async (_path: string): Promise<unknown> => ({ status: 'ok' });

function setup({ online = true } = {}) {
  const events = new EventTarget();
  const api = {
    post: vi.fn<typeof applied>(applied),
    get: vi.fn<typeof healthy>(healthy),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  const sync = useSync();
  sync.use({ api, events, isOnline: () => online });
  return { sync, api, events };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => {
  useSync().stop();
  vi.useRealTimers();
});

describe('sync store', () => {
  it('sends what was waiting from an earlier visit as soon as it starts', async () => {
    const first = setup({ online: false });
    await first.sync.start('u1');
    await first.sync.record(op('t1'));
    await first.sync.settled();
    expect(first.sync.pending).toBe(1);
    expect(first.sync.status).toBe('offline');
    first.sync.stop();

    setActivePinia(createPinia());
    const { sync, api } = setup();
    await sync.start('u1');
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(sync.pending).toBe(0);
    expect(sync.status).toBe('synced');
  });

  it('a change made online goes out at once', async () => {
    const { sync, api } = setup();
    await sync.start('u1');
    await sync.record(op('t1'));
    await sync.settled();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(sync.pending).toBe(0);
  });

  it('offline it waits and counts; back online it goes', async () => {
    const { sync, api, events } = setup({ online: false });
    await sync.start('u1');
    await sync.record(op('t1'));
    await sync.settled();
    await sync.record(op('t2'));
    await sync.settled();
    expect(api.post).not.toHaveBeenCalled();
    expect(sync.pending).toBe(2);

    events.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(sync.pending).toBe(0));
    expect(sync.online).toBe(true);
    expect(sync.status).toBe('synced');

    events.dispatchEvent(new Event('offline'));
    expect(sync.status).toBe('offline');
  });

  it('shows the waiting state while the server cannot be reached, and retries on its own', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { sync, api } = setup();
    api.post.mockRejectedValueOnce(new Error('down'));
    await sync.start('u1');
    await sync.record(op('t1'));
    await sync.settled();
    expect(sync.status).toBe('pending');
    expect(sync.pending).toBe(1);

    await vi.advanceTimersByTimeAsync(5 * 60_000); // past the longest backoff
    await vi.waitFor(() => expect(sync.pending).toBe(0));
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('the button sends now and says how it went', async () => {
    const { sync, api } = setup();
    api.post.mockRejectedValueOnce(new Error('down'));
    await sync.start('u1');
    await sync.record(op('t1'));
    await sync.settled();
    expect(await sync.syncNow()).toBe(true);
    expect(sync.pending).toBe(0);
    api.post.mockRejectedValueOnce(new Error('down'));
    await sync.record(op('t2'));
    await sync.settled();
    // a manual try ignores the backoff wait, and reports the failure
    api.post.mockRejectedValueOnce(new Error('down'));
    expect(await sync.syncNow()).toBe(false);
  });

  it('switching accounts switches databases and drops the other one’s count', async () => {
    const { sync } = setup({ online: false });
    await sync.start('ala');
    await sync.record(op('t1'));
    await sync.settled();
    sync.stop();
    expect(sync.pending).toBe(0);
    await sync.start('olek');
    expect(sync.pending).toBe(0);
  });

  it('after stop it no longer listens', async () => {
    const { sync, api, events } = setup({ online: false });
    await sync.start('u1');
    await sync.record(op('t1'));
    await sync.settled();
    sync.stop();
    events.dispatchEvent(new Event('online'));
    await new Promise((r) => setTimeout(r, 10));
    expect(api.post).not.toHaveBeenCalled();
  });
});

/** Moves fake time on in steps until the promise settles (IndexedDB and timers interleave). */
async function runUntil(promise: Promise<unknown>, stepMs: number, maxMs: number) {
  let settled = false;
  void promise.finally(() => (settled = true));
  for (let t = 0; !settled && t < maxMs; t += stepMs) await vi.advanceTimersByTimeAsync(stepMs);
  await promise;
}

describe('sync store – waking the server', () => {
  it('shows it is connecting until the server answers, and sends only then', async () => {
    const { sync, api } = setup();
    let wake!: () => void;
    api.get.mockReturnValueOnce(new Promise((resolve) => (wake = () => resolve({}))));
    const first = await import('@/services/db').then((db) => db.openTripDb('u1'));
    await import('@/services/sync/queue').then((q) => q.enqueue(first, op('t1')));
    first.close();

    const starting = sync.start('u1');
    await vi.waitFor(() => expect(sync.server).toBe('connecting'));
    expect(api.post).not.toHaveBeenCalled();
    wake();
    await starting;
    expect(sync.server).toBe('up');
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('keeps knocking while the server boots', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { sync, api } = setup();
    api.get.mockRejectedValueOnce(new Error('timeout')).mockRejectedValueOnce(new Error('502'));
    await runUntil(sync.start('u1'), 1_000, 20_000);
    expect(api.get).toHaveBeenCalledTimes(3);
    expect(sync.server).toBe('up');
  });

  it('gives up after a while and says the server is unreachable', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { sync, api } = setup();
    api.get.mockRejectedValue(new Error('down'));
    await runUntil(sync.start('u1'), 1_000, 5 * 60_000);
    expect(sync.server).toBe('down');
    expect(api.get.mock.calls.length).toBeGreaterThan(10); // kept knocking for two minutes
  });

  it('tries again on its own after giving up, while changes wait', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { sync, api } = setup();
    api.get.mockRejectedValue(new Error('down'));
    const first = await import('@/services/db').then((db) => db.openTripDb('u1'));
    await import('@/services/sync/queue').then((q) => q.enqueue(first, op('t1')));
    first.close();
    await runUntil(sync.start('u1'), 1_000, 5 * 60_000);
    expect(sync.server).toBe('down');

    api.get.mockResolvedValue({}); // the server is back; nobody touches the app
    await runUntil(
      vi.waitFor(() => expect(sync.pending).toBe(0), { timeout: 10 * 60_000, interval: 1_000 }),
      1_000,
      10 * 60_000,
    );
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('does not knock while offline, and does when the network comes back', async () => {
    const { sync, api, events } = setup({ online: false });
    await sync.start('u1');
    expect(api.get).not.toHaveBeenCalled();
    events.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(sync.server).toBe('up'));
  });

  it('clears the local data and starts again empty', async () => {
    const { sync, api } = setup();
    api.post.mockRejectedValue(new Error('server down')); // the change stays waiting
    await sync.start('u1');
    await sync.record(op('a'));
    await sync.db!.put('drafts', { key: 'k', data: 1, updated_at: '' });
    expect(sync.pending).toBe(1);

    await sync.clearLocal('u1');
    expect(sync.pending).toBe(0);
    expect(await sync.db!.count('drafts')).toBe(0);
  });

  it('lets go of its database when another tab deletes it', async () => {
    const onReplaced = vi.fn<() => void>();
    const sync = useSync();
    sync.use({ api: setup().api, events: new EventTarget(), isOnline: () => true, onReplaced });
    await sync.start('u1');

    setActivePinia(createPinia()); // the other tab
    const other = useSync();
    other.use({ api: setup().api, events: new EventTarget(), isOnline: () => true });
    await other.clearLocal('u1'); // would wait forever if the first tab held on
    expect(onReplaced).toHaveBeenCalledOnce();
    other.stop();
  });
});
