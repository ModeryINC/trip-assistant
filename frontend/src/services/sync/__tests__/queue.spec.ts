// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/api/client';
import { openTripDb } from '@/services/db';
import { backoff, createSyncEngine, enqueue, pendingCount, type SyncApi } from '../queue';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const tripOp = (client_id: string, title: string, updated_at = '2026-07-01T08:00:00Z') => ({
  op: 'upsert_trip' as const,
  client_id,
  updated_at,
  data: {
    title,
    description: null,
    start_date: null,
    end_date: null,
    status: 'active' as const,
    visibility: 'private' as const,
  },
});
const entryOp = (client_id: string, trip_client_id: string) => ({
  op: 'upsert_entry' as const,
  client_id,
  trip_client_id,
  updated_at: '2026-07-01T09:00:00Z',
  data: {
    title: 'Tarnica',
    body: null,
    lat: null,
    lng: null,
    accuracy: null,
    altitude: null,
    tags: [],
    taken_at: '2026-07-01T09:00:00Z',
  },
});

type Body = { operations: { client_id: string; op: string }[] };

function fakeApi(respond?: (body: Body) => unknown) {
  return {
    post: vi.fn<SyncApi['post']>(async (path, body) => {
      if (path.endsWith('/photos')) return { id: `srv-photo-${path.split('/')[2]}` };
      const ops = (body as Body).operations;
      return (respond?.(body as Body) ?? {
        results: ops.map((o) => ({
          client_id: o.client_id,
          status: 'applied',
          id: `srv-${o.client_id}`,
        })),
      }) as never;
    }),
    delete: vi.fn<SyncApi['delete']>(async () => undefined),
  };
}

describe('sync queue', () => {
  it('keeps one pending change per record, in its first place', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'Pierwsza'));
    await enqueue(db, entryOp('e1', 't1'));
    await enqueue(db, tripOp('t1', 'Poprawiona', '2026-07-01T10:00:00Z'));
    expect(await pendingCount(db)).toBe(2);

    const api = fakeApi();
    await createSyncEngine({ db, api }).flush();
    const sent = (api.post.mock.calls[0]![1] as Body).operations;
    // the trip still goes before its entry, with the newest title
    expect(sent.map((o) => o.client_id)).toEqual(['t1', 'e1']);
    expect(sent[0]).toMatchObject({ data: { title: 'Poprawiona' } });
  });

  it('sends pending changes and clears them, keeping the server ids locally', async () => {
    const db = await openTripDb('u');
    await db.put('trips', {
      client_id: 't1',
      title: 'Bieszczady',
      description: null,
      start_date: null,
      end_date: null,
      status: 'active',
      visibility: 'private',
      updated_at: '2026-07-01T08:00:00Z',
    });
    await enqueue(db, tripOp('t1', 'Bieszczady'));
    const api = fakeApi();
    const outcome = await createSyncEngine({ db, api }).flush();
    expect(api.post).toHaveBeenCalledWith('/sync', expect.anything());
    expect(outcome).toMatchObject({ sent: 1, pending: 0 });
    expect(await pendingCount(db)).toBe(0);
    expect((await db.get('trips', 't1'))?.id).toBe('srv-t1');
  });

  it('a change the server already has newer is done too (last write wins)', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'Stara'));
    const api = fakeApi(() => ({ results: [{ client_id: 't1', status: 'skipped', id: 'srv' }] }));
    await createSyncEngine({ db, api }).flush();
    expect(await pendingCount(db)).toBe(0);
  });

  it('backs off after a failure and does not retry before its time', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'X'));
    let now = 1_000_000;
    const api = fakeApi();
    api.post.mockRejectedValueOnce(new ApiError(0, 'network'));
    const engine = createSyncEngine({ db, api, now: () => now });

    const failed = await engine.flush();
    expect(failed).toMatchObject({ sent: 0, pending: 1 });
    const [item] = await db.getAll('queue');
    expect(item).toMatchObject({ attempts: 1 });
    expect(item!.next_at).toBeGreaterThan(now);
    expect(failed.retryAt).toBe(item!.next_at); // the caller knows when to try again

    await engine.flush(); // too early: nothing is sent
    expect(api.post).toHaveBeenCalledTimes(1);

    now = item!.next_at;
    expect(await engine.flush()).toMatchObject({ sent: 1, pending: 0 });
  });

  it('waits longer after each failure, up to five minutes', () => {
    const delays = [1, 2, 3, 4, 10, 20].map((n) => backoff(n, () => 0.5));
    expect(delays.slice(0, 4)).toEqual([2_000, 4_000, 8_000, 16_000]);
    expect(Math.max(...delays)).toBe(300_000);
  });

  it('keeps an entry whose trip the server does not know yet, for a later try', async () => {
    const db = await openTripDb('u');
    await enqueue(db, entryOp('e1', 't-unknown'));
    const api = fakeApi(() => ({ results: [{ client_id: 'e1', status: 'not_found' }] }));
    expect(await createSyncEngine({ db, api }).flush()).toMatchObject({ sent: 0, pending: 1 });
  });

  it('keeps a newer change made while the older one was being sent, and sends it', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'Stara'));
    const api = fakeApi();
    api.post.mockImplementationOnce(async () => {
      await enqueue(db, tripOp('t1', 'Nowa', '2026-07-01T11:00:00Z'));
      return { results: [{ client_id: 't1', status: 'applied', id: 'srv' }] } as never;
    });
    await createSyncEngine({ db, api }).flush();
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post.mock.calls[1]![1]).toMatchObject({ operations: [{ data: { title: 'Nowa' } }] });
    expect(await db.count('queue')).toBe(0);
  });

  it('runs one flush at a time', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'X'));
    const api = fakeApi();
    const engine = createSyncEngine({ db, api });
    await Promise.all([engine.flush(), engine.flush(), engine.flush()]);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it('a change made while a flush ends still goes, in one more run', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'X'));
    const api = fakeApi();
    const engine = createSyncEngine({ db, api });
    const first = engine.flush();
    await enqueue(db, tripOp('t2', 'Y')); // as the running flush may have looked already
    await Promise.all([first, engine.flush()]);
    expect(await db.count('queue')).toBe(0);
  });

  it('sends in batches the backend accepts (200)', async () => {
    const db = await openTripDb('u');
    for (let i = 0; i < 450; i++) await enqueue(db, tripOp(`t${i}`, 'X'));
    const api = fakeApi();
    expect(await createSyncEngine({ db, api }).flush()).toMatchObject({ sent: 450, pending: 0 });
    expect(api.post.mock.calls.map(([, b]) => (b as Body).operations.length)).toEqual([
      200, 200, 50,
    ]);
  });

  it('keeps a request to about a megabyte: big GPX tracks go a few at a time', async () => {
    const db = await openTripDb('u');
    const points = Array.from(
      { length: 2000 },
      (_, i) =>
        [49 + i / 1e5, 22.123456, 1234.5, 1751360400 + i] as [number, number, number, number],
    );
    for (let i = 0; i < 20; i++) {
      await enqueue(db, {
        op: 'upsert_track',
        client_id: `k${i}`,
        trip_client_id: 't1',
        updated_at: '2026-07-01T09:00:00Z',
        data: { name: 'D', points, distance_m: 1, elevation_gain_m: 0, elevation_loss_m: 0 },
      });
    }
    const api = fakeApi();
    expect(await createSyncEngine({ db, api }).flush()).toMatchObject({ sent: 20, pending: 0 });
    const sizes = api.post.mock.calls.map(([, b]) => JSON.stringify(b).length);
    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.max(...sizes)).toBeLessThan(1_100_000);
  });
});

describe('a change the server will not take', () => {
  it('pressing the button sends each change once, even past one batch', async () => {
    const db = await openTripDb('u');
    // entries of a trip deleted on another device: more than one request holds
    for (let i = 0; i < 201; i++) await enqueue(db, entryOp(`e${i}`, 't-gone'));
    const api = fakeApi((body) => ({
      results: body.operations.map((o) => ({ client_id: o.client_id, status: 'not_found' })),
    }));

    const outcome = await createSyncEngine({ db, api }).flush({ force: true });

    expect(outcome).toMatchObject({ sent: 0, pending: 201 });
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('a change refused as invalid is set aside; the rest still goes', async () => {
    const db = await openTripDb('u');
    await enqueue(db, tripOp('t1', 'Bieszczady'));
    await enqueue(db, tripOp('bad', 'Zły'));
    await enqueue(db, tripOp('t2', 'Mazury'));
    const api = fakeApi((body) => {
      if (body.operations.some((o) => o.client_id === 'bad')) {
        throw new ApiError(422, 'validation_error');
      }
      return undefined;
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const outcome = await createSyncEngine({ db, api }).flush();

    expect(outcome).toMatchObject({ sent: 2, pending: 0, refused: true });
    expect(warn).toHaveBeenCalledOnce();
    expect(await db.count('queue')).toBe(0);
    warn.mockRestore();
  });
});

const photo = (id: string, entry_client_id: string, extra: object = {}) => ({
  id,
  entry_client_id,
  image: { bytes: new TextEncoder().encode('webp').buffer as ArrayBuffer, type: 'image/webp' },
  width: 1600,
  height: 1200,
  created_at: '2026-07-01T09:00:00Z',
  uploaded: false,
  ...extra,
});

describe('photos', () => {
  it('go after their entry has a server id, as multipart with their size', async () => {
    const db = await openTripDb('u');
    await db.put('entries', {
      ...entryOp('e1', 't1').data,
      client_id: 'e1',
      trip_client_id: 't1',
      tags: [],
      updated_at: '',
    });
    await db.put('photos', photo('p1', 'e1'));
    await enqueue(db, tripOp('t1', 'Bieszczady'));
    await enqueue(db, entryOp('e1', 't1'));
    expect(await pendingCount(db)).toBe(3);

    const api = fakeApi();
    const outcome = await createSyncEngine({ db, api }).flush();
    const [path, form] = api.post.mock.calls[1]!;
    expect(path).toBe('/entries/srv-e1/photos');
    expect((form as FormData).get('width')).toBe('1600');
    expect(((form as FormData).get('file') as File).name).toBe('p1.webp');
    expect(await db.get('photos', 'p1')).toMatchObject({
      uploaded: true,
      server_id: 'srv-photo-srv-e1',
    });
    expect(outcome).toMatchObject({ sent: 3, pending: 0, photoFailed: false });
  });

  it('wait while their entry is not on the server', async () => {
    const db = await openTripDb('u');
    await db.put('photos', photo('p1', 'e1'));
    const api = fakeApi();
    const outcome = await createSyncEngine({ db, api }).flush();
    expect(api.post).not.toHaveBeenCalled();
    expect(outcome.pending).toBe(1);
  });

  it('retry later when the upload fails, and are never resent once refused', async () => {
    const db = await openTripDb('u');
    await db.put('entries', {
      ...entryOp('e1', 't1').data,
      client_id: 'e1',
      trip_client_id: 't1',
      id: 'srv-e1',
      tags: [],
      updated_at: '',
    });
    await db.put('photos', photo('p1', 'e1'));
    const api = fakeApi();
    api.post.mockRejectedValueOnce(new ApiError(0, 'network'));
    const failed = await createSyncEngine({ db, api, now: () => 0 }).flush();
    expect(failed).toMatchObject({ pending: 1, retryAt: 30_000, photoFailed: true });

    api.post.mockRejectedValueOnce(new ApiError(413, 'file_too_large'));
    const refused = await createSyncEngine({ db, api }).flush();
    expect(await db.get('photos', 'p1')).toMatchObject({ rejected: true, uploaded: false });
    expect(refused).toMatchObject({ pending: 0, photoFailed: true }); // the person is told
  });

  it('removed here are deleted on the server too', async () => {
    const db = await openTripDb('u');
    await db.put(
      'photos',
      photo('p1', 'e1', { uploaded: true, server_id: 'srv-p1', deleted: true }),
    );
    await db.put('photos', photo('p2', 'e1', { deleted: true })); // never uploaded
    const api = fakeApi();
    await createSyncEngine({ db, api }).flush();
    expect(api.delete).toHaveBeenCalledExactlyOnceWith('/photos/srv-p1');
    expect(await db.count('photos')).toBe(0);
  });
});
