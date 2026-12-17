// @vitest-environment node -- see services/db tests
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEntries, type EntryFields } from '../entries';
import { useSync } from '../sync';
import { useTrips } from '../trips';

type Op = { client_id: string; op: string; data?: Record<string, unknown> };

function backend() {
  const sent: Op[] = [];
  const uploads: string[] = [];
  const api = {
    post: vi.fn<(path: string, body: unknown) => Promise<unknown>>(async (path, body) => {
      if (path.endsWith('/photos')) {
        uploads.push(path);
        return { id: `srv-photo-${uploads.length}` };
      }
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
    get: vi.fn<(path: string) => Promise<unknown>>(async (path) =>
      path.includes('/trips') ? { items: [], total: 0 } : { status: 'ok' },
    ),
    delete: vi.fn<(path: string) => Promise<unknown>>(async () => undefined),
  };
  return { api, sent, uploads };
}

async function setup({ online = true } = {}) {
  const { api, sent, uploads } = backend();
  const sync = useSync();
  sync.use({ api, events: new EventTarget(), isOnline: () => online });
  const trips = useTrips();
  trips.use(api);
  const entries = useEntries();
  entries.use(api);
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
  return { sync, trips, entries, trip, api, sent, uploads };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  setActivePinia(createPinia());
});
afterEach(() => useSync().stop());

const tarnica: EntryFields = {
  title: 'Tarnica',
  body: 'Wschód słońca nad połoninami.',
  lat: 49.0752,
  lng: 22.7262,
  accuracy: 8,
  altitude: null,
  tags: ['szczyt'],
  taken_at: '2026-07-01T04:50:00Z',
};
const photo = () => ({
  blob: new Blob([new Uint8Array(64)], { type: 'image/webp' }),
  width: 1600,
  height: 1200,
});

describe('entries store', () => {
  it('a new entry with photos shows at once, offline too', async () => {
    const { entries, sync, api } = await setup({ online: false });
    const before = api.post.mock.calls.length;
    await entries.create(entries.tripId!, tarnica, [photo(), photo()]);
    expect(entries.entries).toHaveLength(1);
    expect(entries.entries[0]).toMatchObject({ title: 'Tarnica', tags: ['szczyt'] });
    expect(entries.entries[0]!.photos).toHaveLength(2);
    expect(entries.entries[0]!.photos[0]!.url).toMatch(/^blob:/);
    expect(sync.pending).toBe(4); // the trip (offline too), the entry and two photos
    expect(api.post.mock.calls.length).toBe(before);
  });

  it('online, the entry goes first and its photos follow to its server id', async () => {
    const { entries, sync, sent, uploads } = await setup();
    const entry = await entries.create(entries.tripId!, tarnica, [photo()]);
    await sync.settled();
    expect(sent.at(-1)).toMatchObject({ op: 'upsert_entry', client_id: entry.client_id });
    expect(sent.at(-1)!.data).not.toHaveProperty('weather');
    expect(uploads).toEqual([`/entries/srv-${entry.client_id}/photos`]);
    expect(sync.pending).toBe(0);
  });

  it('keeps entries in the order they were written', async () => {
    const { entries } = await setup({ online: false });
    await entries.create(entries.tripId!, {
      ...tarnica,
      title: 'Później',
      taken_at: '2026-07-02T10:00:00Z',
    });
    await entries.create(entries.tripId!, { ...tarnica, title: 'Wcześniej' });
    expect(entries.entries.map((e) => e.title)).toEqual(['Wcześniej', 'Później']);
  });

  it('an edit can drop a photo: never sent → gone, sent → deleted on the server', async () => {
    const { entries, sync, api } = await setup();
    const entry = await entries.create(entries.tripId!, tarnica, [photo()]);
    await sync.settled();
    const [sent] = entries.byId(entry.client_id)!.photos;
    await entries.update(
      entry.client_id,
      { title: 'Tarnica 1346' },
      { remove: [sent!.id], add: [photo()] },
    );
    expect(entries.byId(entry.client_id)!.photos).toHaveLength(1);
    await sync.settled();
    expect(api.delete).toHaveBeenCalledWith('/photos/srv-photo-1');
    expect(sync.pending).toBe(0);
  });

  it('moving the pin clears the old weather', async () => {
    const { entries, sync } = await setup({ online: false });
    const entry = await entries.create(entries.tripId!, tarnica);
    await sync.db!.put('entries', {
      ...(await sync.db!.get('entries', entry.client_id))!,
      weather: { temperature_c: 9 },
    });
    await entries.update(entry.client_id, { lat: 49.08 });
    expect(entries.byId(entry.client_id)!.weather).toBeNull();
  });

  it('deleting an entry removes its photos here and queues the deletion', async () => {
    const { entries, sync } = await setup({ online: false });
    const entry = await entries.create(entries.tripId!, tarnica, [photo()]);
    await entries.remove(entry.client_id);
    expect(entries.entries).toEqual([]);
    expect(await sync.db!.count('photos')).toBe(0);
    const [item] = (await sync.db!.getAll('queue')).filter(
      (q) => q.operation.client_id === entry.client_id,
    );
    expect(item!.operation.op).toBe('delete_entry');
  });

  it('keeps a half-written entry as a draft', async () => {
    const { entries } = await setup({ online: false });
    await entries.saveDraft('entry:new', { fields: tarnica, photos: [{ ...photo(), id: 'p' }] });
    expect(await entries.readDraft('entry:new')).toMatchObject({ fields: { title: 'Tarnica' } });
    await entries.dropDraft('entry:new');
    expect(await entries.readDraft('entry:new')).toBeUndefined();
  });
});
