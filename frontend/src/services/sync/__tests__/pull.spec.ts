// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { openTripDb, type LocalTrip } from '@/services/db';
import { pullEntries, pullTrips } from '../pull';
import { enqueue } from '../queue';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const local = (client_id: string, over: Partial<LocalTrip> = {}): LocalTrip => ({
  client_id,
  title: 'Lokalna',
  description: null,
  start_date: null,
  end_date: null,
  status: 'active',
  visibility: 'private',
  updated_at: '2026-07-01T10:00:00Z',
  ...over,
});

const remote = (client_id: string, over: Record<string, unknown> = {}) => ({
  id: `srv-${client_id}`,
  client_id,
  title: 'Z serwera',
  description: null,
  start_date: '2026-07-01',
  end_date: null,
  status: 'active',
  visibility: 'private',
  share_token: null,
  created_at: '2026-07-01T09:00:00Z',
  updated_at: '2026-07-01T10:00:00Z',
  ...over,
});

function server(trips: ReturnType<typeof remote>[]) {
  return {
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      const url = new URL(path, 'http://x');
      const limit = Number(url.searchParams.get('limit'));
      const offset = Number(url.searchParams.get('offset'));
      return { items: trips.slice(offset, offset + limit), total: trips.length };
    }),
  };
}

describe('pulling trips', () => {
  it('brings the account’s trips to a new device', async () => {
    const db = await openTripDb('u');
    await pullTrips(db, server([remote('a'), remote('b')]));
    const trips = await db.getAll('trips');
    expect(trips.map((t) => t.client_id).sort()).toEqual(['a', 'b']);
    expect(trips[0]).toMatchObject({ id: 'srv-a', title: 'Z serwera', start_date: '2026-07-01' });
  });

  it('takes a newer server version and keeps a newer local one', async () => {
    const db = await openTripDb('u');
    await db.put('trips', local('old', { id: 'srv-old', updated_at: '2026-07-01T10:00:00Z' }));
    await db.put('trips', local('new', { id: 'srv-new', updated_at: '2026-07-05T10:00:00Z' }));
    await pullTrips(
      db,
      server([
        remote('old', { title: 'Nowszy tytuł', updated_at: '2026-07-02T10:00:00+00:00' }),
        remote('new', { title: 'Starszy tytuł', updated_at: '2026-07-03T10:00:00' }), // naive = UTC
      ]),
    );
    expect((await db.get('trips', 'old'))?.title).toBe('Nowszy tytuł');
    expect((await db.get('trips', 'new'))?.title).toBe('Lokalna');
  });

  it('takes the share link the server made, keeping the local edit', async () => {
    const db = await openTripDb('u');
    const sent = { id: 'srv-a', title: 'Moja', visibility: 'link' as const };
    await db.put('trips', local('a', sent));
    await pullTrips(db, server([remote('a', { visibility: 'link', share_token: 'abc' })]));
    expect(await db.get('trips', 'a')).toMatchObject({ title: 'Moja', share_token: 'abc' });
  });

  it('never overwrites a change that still waits to be sent', async () => {
    const db = await openTripDb('u');
    await db.put('trips', local('a', { title: 'Moja zmiana' }));
    await enqueue(db, {
      op: 'upsert_trip',
      client_id: 'a',
      updated_at: '2026-07-01T10:00:00Z',
      data: {
        title: 'Moja zmiana',
        description: null,
        start_date: null,
        end_date: null,
        status: 'active',
        visibility: 'private',
      },
    });
    await pullTrips(db, server([remote('a', { updated_at: '2026-08-01T10:00:00Z' })]));
    expect((await db.get('trips', 'a'))?.title).toBe('Moja zmiana');
  });

  it('removes a trip deleted on another device, keeps one not sent yet', async () => {
    const db = await openTripDb('u');
    await db.put('trips', local('gone', { id: 'srv-gone' }));
    await db.put('entries', {
      client_id: 'e1',
      trip_client_id: 'gone',
      title: 'Wpis',
      body: null,
      lat: null,
      lng: null,
      accuracy: null,
      altitude: null,
      tags: [],
      taken_at: '2026-07-01T10:00:00Z',
      updated_at: '2026-07-01T10:00:00Z',
    });
    await db.put('trips', local('fresh')); // made here, no server id yet
    await pullTrips(db, server([]));
    expect(await db.get('trips', 'gone')).toBeUndefined();
    expect(await db.count('entries')).toBe(0);
    expect(await db.get('trips', 'fresh')).toBeDefined();
  });

  it('reads every page', async () => {
    const db = await openTripDb('u');
    const many = Array.from({ length: 230 }, (_, i) => remote(`t${i}`));
    const api = server(many);
    await pullTrips(db, api);
    expect(await db.count('trips')).toBe(230);
    expect(api.get).toHaveBeenCalledTimes(3);
  });
});

const entry = (client_id: string, over: Record<string, unknown> = {}) => ({
  id: `srv-${client_id}`,
  trip_id: 'srv-t',
  client_id,
  title: 'Tarnica',
  body: null,
  lat: 49.1,
  lng: 22.6,
  accuracy: 8,
  altitude: null,
  weather: null,
  tags: [],
  taken_at: '2026-07-01T10:00:00Z',
  created_at: '2026-07-01T10:00:00Z',
  updated_at: '2026-07-01T10:00:00Z',
  ...over,
});

function entriesServer(items: ReturnType<typeof entry>[]) {
  return {
    get: vi.fn<(path: string) => Promise<unknown>>(async () => ({ items, total: items.length })),
  };
}

describe('pulling entries', () => {
  const trip = { client_id: 't', id: 'srv-t' };

  it('brings a trip’s entries, under the trip’s local id', async () => {
    const db = await openTripDb('u');
    const api = entriesServer([entry('e1')]);
    await pullEntries(db, api, trip);
    expect(api.get).toHaveBeenCalledWith('/trips/srv-t/entries?limit=100&offset=0');
    expect(await db.get('entries', 'e1')).toMatchObject({ trip_client_id: 't', id: 'srv-e1' });
  });

  it('takes the weather the server added without overwriting the entry', async () => {
    const db = await openTripDb('u');
    const { id: _id, trip_id: _t, created_at: _c, ...mine } = entry('e1', { title: 'Moja' });
    await db.put('entries', { ...mine, trip_client_id: 't' });
    const weather = { temperature_c: 14, elevation_m: 1300, source: 'open-meteo' };
    await pullEntries(db, entriesServer([entry('e1', { weather, altitude: 1300 })]), trip);
    expect(await db.get('entries', 'e1')).toMatchObject({ title: 'Moja', weather, altitude: 1300 });
  });

  it('removes an entry deleted elsewhere, with its photos', async () => {
    const db = await openTripDb('u');
    const { id: _id, trip_id: _t, created_at: _c, ...gone } = entry('gone');
    await db.put('entries', { ...gone, id: 'srv-gone', trip_client_id: 't' });
    await db.put('photos', {
      id: 'p',
      entry_client_id: 'gone',
      image: { bytes: new TextEncoder().encode('x').buffer as ArrayBuffer, type: 'image/webp' },
      width: 1600,
      height: 1200,
      created_at: '',
      uploaded: true,
    });
    await pullEntries(db, entriesServer([]), trip);
    expect(await db.count('entries')).toBe(0);
    expect(await db.count('photos')).toBe(0);
  });

  it('keeps an entry sent while the server was answering (its list is too old for it)', async () => {
    const db = await openTripDb('u');
    const { id: _id, trip_id: _t, created_at: _c, ...fresh } = entry('fresh');
    await db.put('entries', { ...fresh, trip_client_id: 't' });
    await enqueue(db, {
      op: 'upsert_entry',
      client_id: 'fresh',
      trip_client_id: 't',
      updated_at: fresh.updated_at,
      data: { ...fresh, weather: undefined } as never,
    });
    const api = {
      get: vi.fn<(path: string) => Promise<unknown>>(async () => {
        // the sync goes through meanwhile: the entry gets its id, the queue empties
        await db.put('entries', { ...fresh, id: 'srv-fresh', trip_client_id: 't' });
        await db.clear('queue');
        return { items: [], total: 0 };
      }),
    };
    await pullEntries(db, api, trip);
    expect(await db.get('entries', 'fresh')).toMatchObject({ id: 'srv-fresh' });
  });

  it('asks nothing for a trip the server does not have yet', async () => {
    const db = await openTripDb('u');
    const api = entriesServer([]);
    await pullEntries(db, api, { client_id: 't' });
    expect(api.get).not.toHaveBeenCalled();
  });
});
