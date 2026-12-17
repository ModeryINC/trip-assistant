// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ParsedGpx } from '@/services/gpx/parse';
import { useEntries } from '../entries';
import { useSync } from '../sync';
import { useTracks } from '../tracks';
import { useTrips } from '../trips';

type Op = { client_id: string; op: string; data?: Record<string, unknown> };

function backend(serverTracks: unknown[] = []) {
  const sent: Op[] = [];
  const api = {
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => {
      const ops = (body as { operations: Op[] }).operations;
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
      if (path.includes('/tracks')) return { items: serverTracks, total: serverTracks.length };
      return path.includes('/trips') ? { items: [], total: 0 } : { status: 'ok' };
    }),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  return { api, sent };
}

async function setup(serverTracks: unknown[] = []) {
  const { api, sent } = backend(serverTracks);
  const sync = useSync();
  sync.use({ api, events: new EventTarget(), isOnline: () => true });
  const trips = useTrips();
  trips.use(api);
  const entries = useEntries();
  entries.use(api);
  const tracks = useTracks();
  tracks.use(api);
  await sync.start('u1');
  const trip = await trips.create({
    title: 'Bieszczady',
    description: null,
    start_date: '2026-07-01',
    end_date: null,
    visibility: 'private',
  });
  await sync.settled();
  await entries.open(trip.client_id);
  await tracks.open(trip.client_id);
  return { sync, trips, entries, tracks, trip, api, sent };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

const START = Date.parse('2026-07-01T08:00:00Z') / 1000;
const file: ParsedGpx = {
  name: 'Bieszczady',
  tracks: [
    {
      name: 'Dzień 1',
      segments: [
        [
          [49.0, 22.5, 600, START],
          [49.01, 22.5, 650, START + 600],
        ],
      ],
    },
    {
      name: null,
      segments: [
        [
          [49.1, 22.6, null, null],
          [49.11, 22.6, null, null],
        ],
      ],
    },
  ],
  waypoints: [
    {
      name: 'Schronisko',
      description: 'Herbata',
      lat: 49.005,
      lng: 22.5,
      elevation: 620,
      time: null,
    },
  ],
};

describe('tracks store', () => {
  it('imports tracks and turns waypoints into entries, all queued for the server', async () => {
    const { tracks, entries, trip, sync, sent } = await setup();

    const added = await tracks.importGpx(trip.client_id, file, 'wyprawa.gpx');

    expect(added).toEqual({ tracks: 2, entries: 1 });
    // by start: the timed day first, the untimed one at its import time (later)
    expect(tracks.tracks.map((t) => t.name)).toEqual(['Dzień 1', 'wyprawa']);
    const day = tracks.tracks.find((t) => t.name === 'Dzień 1')!;
    expect(day.distance_m).toBe(1112);
    expect(day.elevation_gain_m).toBe(50);
    const shelter = entries.entries.find((e) => e.title === 'Schronisko')!;
    expect(shelter).toMatchObject({ body: 'Herbata', lat: 49.005, altitude: 620 });
    expect(shelter.taken_at).toBe('2026-07-01T08:00:00.000Z'); // no time: the track's start

    await sync.settled();
    expect(sent.filter((o) => o.op === 'upsert_track')).toHaveLength(2);
    expect(sent.filter((o) => o.op === 'upsert_entry')).toHaveLength(1);
    await tracks.open(trip.client_id);
    expect(tracks.tracks.every((t) => t.id === `srv-${t.client_id}`)).toBe(true);
  });

  it('removes a track here and on the server', async () => {
    const { tracks, trip, sync, sent } = await setup();
    await tracks.importGpx(
      trip.client_id,
      { ...file, tracks: [file.tracks[0]!], waypoints: [] },
      'a.gpx',
    );
    const [track] = tracks.tracks;

    await tracks.remove(track!.client_id);
    await sync.settled();

    expect(tracks.tracks).toEqual([]);
    expect(sent.at(-1)).toMatchObject({ op: 'delete_track', client_id: track!.client_id });
  });

  it('takes the elevations the server looked up', async () => {
    const { tracks, trip, sync, api } = await setup();
    await tracks.importGpx(
      trip.client_id,
      { ...file, tracks: [file.tracks[1]!], waypoints: [] },
      'p.gpx',
    );
    await sync.settled();
    const [mine] = tracks.tracks;
    const filled = {
      ...mine,
      id: `srv-${mine!.client_id}`,
      trip_id: `srv-${trip.client_id}`,
      points: mine!.points.map((p) => [p[0], p[1], 700, null]),
      elevation_gain_m: 0,
      elevation_loss_m: 0,
      elevation_filled: true,
    };
    api.get.mockImplementation(async (path) =>
      path.includes('/tracks') ? { items: [filled], total: 1 } : { items: [], total: 0 },
    );

    await tracks.open(trip.client_id);
    await vi.waitFor(() => expect(tracks.tracks[0]!.elevation_filled).toBe(true));
    expect(tracks.tracks[0]!.points[0]![2]).toBe(700);
  });
});
