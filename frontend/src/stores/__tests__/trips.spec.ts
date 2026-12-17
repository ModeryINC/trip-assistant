// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tripDays, useTrips } from '../trips';
import { useSync } from '../sync';

type Body = { operations: { client_id: string; op: string; data?: Record<string, unknown> }[] };

function backend(serverTrips: unknown[] = []) {
  const sent: Body['operations'] = [];
  const api = {
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => {
      const ops = (body as Body).operations;
      sent.push(...ops);
      return {
        results: ops.map((o) => ({
          client_id: o.client_id,
          status: 'applied',
          id: `srv-${o.client_id}`,
        })),
      };
    }),
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      if (path.startsWith('/trips')) return { items: serverTrips, total: serverTrips.length };
      return { status: 'ok' };
    }),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  return { api, sent };
}

async function setup({ online = true, serverTrips = [] as unknown[] } = {}) {
  const { api, sent } = backend(serverTrips);
  const events = new EventTarget();
  const sync = useSync();
  sync.use({ api, events, isOnline: () => online });
  const trips = useTrips();
  trips.use(api);
  await sync.start('u1');
  await vi.waitFor(() => expect(trips.loaded).toBe(true));
  return { sync, trips, api, sent, events };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

const bieszczady = {
  title: 'Bieszczady',
  description: null,
  start_date: '2026-07-01',
  end_date: null,
  visibility: 'private' as const,
};

describe('trips store', () => {
  it('a new trip shows at once, offline too, and waits to be sent', async () => {
    const { trips, sync, api } = await setup({ online: false });
    const trip = await trips.create(bieszczady);
    expect(trips.trips.map((t) => t.title)).toEqual(['Bieszczady']);
    expect(trip).toMatchObject({ status: 'active', client_id: expect.any(String) });
    expect(sync.pending).toBe(1);
    expect(api.post).not.toHaveBeenCalled();
    expect(trips.active?.client_id).toBe(trip.client_id);
  });

  it('online, the new trip goes to the server with its status and visibility', async () => {
    const { trips, sync, sent } = await setup();
    await trips.create({ ...bieszczady, visibility: 'link' });
    await sync.settled();
    expect(sent[0]).toMatchObject({
      op: 'upsert_trip',
      data: { title: 'Bieszczady', status: 'active', visibility: 'link' },
    });
    expect(sync.pending).toBe(0);
  });

  it('editing keeps the server id the queue wrote meanwhile', async () => {
    const { trips, sync } = await setup();
    const trip = await trips.create(bieszczady);
    await sync.settled(); // the server id is now stored with the trip
    await trips.update(trip.client_id, { title: 'Bieszczady 2026' });
    const stored = await sync.db!.get('trips', trip.client_id);
    expect(stored).toMatchObject({ title: 'Bieszczady 2026', id: `srv-${trip.client_id}` });
  });

  it('finishing a trip closes it today unless it has an end date', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-07-09T12:00:00') });
    try {
      const { trips } = await setup({ online: false });
      const trip = await trips.create(bieszczady);
      await trips.finish(trip.client_id);
      expect(trips.trips[0]).toMatchObject({ status: 'finished', end_date: '2026-07-09' });
      expect(trips.active).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('deleting removes the trip with its entries and sends a delete', async () => {
    const { trips, sync } = await setup({ online: false });
    const trip = await trips.create(bieszczady);
    await sync.record({
      op: 'upsert_entry',
      client_id: 'e1',
      trip_client_id: trip.client_id,
      updated_at: '2026-07-02T10:00:00Z',
      data: {
        title: 'Tarnica',
        body: null,
        lat: null,
        lng: null,
        accuracy: null,
        altitude: null,
        tags: [],
        taken_at: '2026-07-02T10:00:00Z',
      },
    });
    await trips.remove(trip.client_id);
    expect(trips.trips).toEqual([]);
    const queue = await sync.db!.getAll('queue');
    expect(queue.map((i) => i.operation.op)).toEqual(['delete_trip']); // the entry change is gone
  });

  it('brings the server’s trips once the server is up', async () => {
    const { trips } = await setup({
      serverTrips: [
        {
          id: 'srv-x',
          client_id: 'x',
          title: 'Tatry',
          description: null,
          start_date: '2025-08-01',
          end_date: '2025-08-03',
          status: 'finished',
          visibility: 'private',
          share_token: null,
          created_at: '2025-08-01T08:00:00Z',
          updated_at: '2025-08-03T20:00:00Z',
        },
      ],
    });
    await vi.waitFor(() => expect(trips.trips.map((t) => t.title)).toEqual(['Tatry']));
  });

  it('counts the quick stats', async () => {
    const { trips } = await setup({ online: false });
    await trips.create({ ...bieszczady, start_date: '2026-07-01', end_date: '2026-07-03' });
    await trips.create({ ...bieszczady, title: 'Bez dat', start_date: null });
    expect(trips.stats).toEqual({ trips: 2, entries: 0, days: 3, photos: 0 });
  });
});

describe('days in the field', () => {
  const today = '2026-07-10';
  it('counts both ends', () => {
    expect(
      tripDays({ start_date: '2026-07-01', end_date: '2026-07-03', status: 'finished' }, today),
    ).toBe(3);
  });
  it('an active trip runs until today; one in the future has none yet', () => {
    expect(tripDays({ start_date: '2026-07-08', end_date: null, status: 'active' }, today)).toBe(3);
    expect(tripDays({ start_date: '2026-08-01', end_date: null, status: 'active' }, today)).toBe(0);
  });
  it('no start date, no days; a finished one-day trip is one', () => {
    expect(tripDays({ start_date: null, end_date: null, status: 'active' }, today)).toBe(0);
    expect(tripDays({ start_date: '2026-07-01', end_date: null, status: 'finished' }, today)).toBe(
      1,
    );
  });
});

describe('trip covers', () => {
  it('are the first photo of the earliest entry that has one', async () => {
    const { trips, sync } = await setup({ online: false });
    const trip = await trips.create(bieszczady);
    const db = sync.db!;
    const entry = (client_id: string, taken_at: string) => ({
      client_id,
      trip_client_id: trip.client_id,
      title: client_id,
      body: null,
      lat: null,
      lng: null,
      accuracy: null,
      altitude: null,
      tags: [],
      taken_at,
      updated_at: taken_at,
    });
    const photo = (id: string, entry_client_id: string, extra = {}) => ({
      id,
      entry_client_id,
      image: { bytes: new TextEncoder().encode(id).buffer as ArrayBuffer, type: 'image/webp' },
      width: 1600,
      height: 1200,
      created_at: `2026-07-0${id.at(-1)}T00:00:00Z`,
      uploaded: false,
      ...extra,
    });
    await db.put('entries', entry('late', '2026-07-03T10:00:00Z'));
    await db.put('entries', entry('early', '2026-07-01T10:00:00Z'));
    await db.put('entries', entry('none', '2026-06-30T10:00:00Z')); // no photo
    await db.put('photos', photo('p1', 'late'));
    await db.put('photos', photo('p3', 'early'));
    await db.put('photos', photo('p2', 'early'));
    await db.put('photos', photo('p4', 'early', { deleted: true }));
    await trips.update(trip.client_id, { title: 'Bieszczady 2026' }); // reloads

    const cover = trips.covers[trip.client_id]!;
    expect(cover).toMatchObject({ width: 1600, height: 1200 });
    expect(await (await fetch(cover.url)).text()).toBe('p2');
    expect(trips.stats.photos).toBe(3); // the removed one does not count
  });
});
