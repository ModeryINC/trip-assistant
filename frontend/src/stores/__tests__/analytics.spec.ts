// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAnalytics } from '../analytics';
import { useSync } from '../sync';
import { useTrips } from '../trips';

type Op = { client_id: string };

function backend() {
  const api = {
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (_path, body) => ({
      results: (body as { operations: Op[] }).operations.map((o) => ({
        client_id: o.client_id,
        status: 'applied',
        id: `srv-${o.client_id}`,
      })),
    })),
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) => {
      if (path.includes('/tracks')) {
        const trip = path.split('/')[2]!;
        const track = {
          id: `t-${trip}`,
          client_id: `t-${trip}`,
          trip_id: trip,
          name: 'Dzień 1',
          points: [],
          distance_m: 12_000,
          elevation_gain_m: 700,
          elevation_loss_m: 650,
          created_at: '2026-07-01T08:00:00Z',
          updated_at: '2026-07-01T08:00:00Z',
        };
        return { items: [track], total: 1 };
      }
      if (path.includes('/entries') || path.startsWith('/trips')) return { items: [], total: 0 };
      return { status: 'ok' };
    }),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  return api;
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

describe('analytics', () => {
  it('counts what the device has, then adds the tracks the server has', async () => {
    const api = backend();
    const sync = useSync();
    sync.use({ api, events: new EventTarget(), isOnline: () => true });
    const trips = useTrips();
    trips.use(api);
    const analytics = useAnalytics();
    analytics.use(api);
    await sync.start('u1');
    await trips.create({
      title: 'Bieszczady',
      description: null,
      start_date: '2026-07-01',
      end_date: '2026-07-03',
      visibility: 'private',
    });
    await sync.settled();

    await analytics.open();
    await vi.waitFor(() => expect(analytics.summary?.totals.distance_m).toBe(12_000));
    expect(analytics.summary?.totals).toMatchObject({ trips: 1, days: 3, climb_m: 700 });
    expect(api.get).toHaveBeenCalledWith(expect.stringMatching(/^\/trips\/srv-.+\/tracks/));
  });

  it('fetches a trip that failed again once the queue moves', async () => {
    const api = backend();
    const sync = useSync();
    sync.use({ api, events: new EventTarget(), isOnline: () => true });
    const trips = useTrips();
    trips.use(api);
    const analytics = useAnalytics();
    analytics.use(api);
    await sync.start('u1');
    const plan = {
      description: null,
      start_date: '2026-07-01',
      end_date: '2026-07-03',
      visibility: 'private' as const,
    };
    await trips.create({ ...plan, title: 'Bieszczady' });
    await sync.settled();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const get = api.get.getMockImplementation()!;
    api.get.mockImplementationOnce(async () => {
      throw new Error('offline for a moment');
    });

    await analytics.open();
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(analytics.summary?.totals.distance_m).toBe(0);

    api.get.mockImplementation(get);
    await trips.create({ ...plan, title: 'Mazury' });
    await vi.waitFor(() => expect(analytics.summary?.totals.distance_m).toBe(24_000));
    warn.mockRestore();
  });
});
