// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEntries, type EntryFields } from '../entries';
import { usePlaces } from '../places';
import { useSync } from '../sync';
import { useTrips } from '../trips';

/** A server with one trip of its own ("from another device") holding one placed entry. */
function backend() {
  const api = {
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => ({
      results: (body as { operations: { client_id: string }[] }).operations.map((o) => ({
        client_id: o.client_id,
        status: 'applied',
        id: `srv-${o.client_id}`,
      })),
    })),
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      if (path.startsWith('/trips/srv-remote/entries')) {
        const items = [
          {
            id: 'srv-rysy',
            client_id: 'rysy',
            trip_id: 'srv-remote',
            title: 'Rysy',
            body: null,
            lat: 49.1795,
            lng: 20.0881,
            accuracy: 5,
            altitude: 2499,
            tags: [],
            weather: null,
            taken_at: '2026-08-01T09:00:00Z',
            created_at: '2026-08-01T09:00:00Z',
            updated_at: '2026-08-01T09:00:00Z',
          },
        ];
        return { items, total: 1 };
      }
      if (path.startsWith('/trips?')) {
        const at = '2026-08-01T08:00:00Z';
        const remote = {
          id: 'srv-remote',
          client_id: 'remote',
          title: 'Tatry',
          description: null,
          start_date: '2026-08-01',
          end_date: null,
          status: 'finished',
          visibility: 'private',
          created_at: at,
          updated_at: at,
        };
        return { items: [remote], total: 1 };
      }
      if (path.startsWith('/trips/')) return { items: [], total: 0 };
      return { status: 'ok' };
    }),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  return api;
}

const at = (title: string, lat: number | null, taken_at: string): EntryFields => ({
  title,
  body: null,
  lat,
  lng: lat === null ? null : 22.7,
  accuracy: 8,
  altitude: null,
  tags: [],
  taken_at,
});

async function setup({ online = true } = {}) {
  const api = backend();
  const sync = useSync();
  sync.use({ api, events: new EventTarget(), isOnline: () => online });
  const trips = useTrips();
  trips.use(api);
  const entries = useEntries();
  entries.use(api);
  const places = usePlaces();
  places.use(api);
  await sync.start('u1');
  return { api, sync, trips, entries, places };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

describe('places store', () => {
  it('lists placed entries of every trip, oldest first, with the trip and first photo', async () => {
    const { trips, entries, places } = await setup({ online: false });
    const trip = await trips.create({
      title: 'Bieszczady',
      description: null,
      start_date: '2026-07-01',
      end_date: null,
      visibility: 'private',
    });
    const photo = { blob: new Blob(['x'], { type: 'image/webp' }), width: 1600, height: 1200 };
    await entries.create(trip.client_id, at('Halicz', 49.06, '2026-07-02T09:00:00Z'));
    await entries.create(trip.client_id, at('Tarnica', 49.07, '2026-07-01T09:00:00Z'), [photo]);
    await entries.create(trip.client_id, at('Schronisko', null, '2026-07-01T20:00:00Z'));
    await places.open();
    expect(places.places.map((p) => p.label)).toEqual(['Tarnica', 'Halicz']);
    expect(places.places[0]).toMatchObject({
      tripId: trip.client_id,
      tripTitle: 'Bieszczady',
      lat: 49.07,
      accuracy: 8,
      photo: { width: 1600, height: 1200 },
    });
    expect(places.places[0]!.photo!.url).toMatch(/^blob:/);
    expect(places.places[1]!.photo).toBeNull();
  });

  it('fetches the entries of trips from other devices once the map is opened', async () => {
    const { api, sync, trips, places } = await setup();
    await sync.settled();
    await vi.waitFor(() => expect(trips.byId('remote')).toBeDefined());
    const asked = () => api.get.mock.calls.filter(([p]) => p.includes('/entries')).length;
    expect(asked()).toBe(0); // nothing for the map until someone opens it

    await places.open();
    await vi.waitFor(() => expect(places.places.map((p) => p.label)).toEqual(['Rysy']));
    expect(places.places[0]).toMatchObject({ tripTitle: 'Tatry', altitude: 2499 });
    await places.open();
    expect(asked()).toBe(1); // once a session
  });
});
