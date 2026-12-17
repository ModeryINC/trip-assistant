import type { IDBPDatabase } from 'idb';

import {
  deleteEntryLocally,
  deleteTripLocally,
  type LocalEntry,
  type LocalTrack,
  type LocalTrip,
  type TripDb,
} from '@/services/db';

/** GET /trips item (TripOut). */
interface ServerTrip extends Omit<LocalTrip, 'id'> {
  id: string;
  created_at: string;
}

/** GET /trips/{id}/entries item (EntryOut). */
interface ServerEntry extends Omit<LocalEntry, 'id' | 'trip_client_id'> {
  id: string;
  trip_id: string;
  created_at: string;
}

/** GET /trips/{id}/tracks item (TrackOut). */
interface ServerTrack extends Omit<LocalTrack, 'id' | 'trip_client_id'> {
  id: string;
  trip_id: string;
}

interface Page<T> {
  items: T[];
  total: number;
}

type Api = { get: (path: string) => Promise<unknown> };

async function allPages<T>(api: Api, path: string) {
  const all: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = (await api.get(`${path}?limit=${PAGE}&offset=${offset}`)) as Page<T>;
    all.push(...page.items);
    if (page.items.length === 0 || all.length >= page.total) return all;
  }
}

/** Client ids with a change still waiting in the queue: the server must not overwrite them. */
async function waitingIds(db: IDBPDatabase<TripDb>) {
  return new Set((await db.getAll('queue')).map((item) => item.operation.client_id));
}

/**
 * Asks the server while keeping track of the queue: what waited when the question went out
 * may have been sent meanwhile, so the answer is too old to list it, yet it is no deletion.
 */
async function ask<T>(db: IDBPDatabase<TripDb>, question: () => Promise<T>) {
  const before = await waitingIds(db);
  const answer = await question();
  const waiting = await waitingIds(db);
  for (const id of before) waiting.add(id);
  return { answer, waiting };
}

const PAGE = 100; // backend limit

/** Times from SQLite come without a zone; every stored time is UTC. */
const toMs = (iso: string) => Date.parse(/[Zz]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);

/**
 * Brings this device up to date with the server's trips (a new device, edits made
 * elsewhere). Last write wins on updated_at, but a change still waiting in the queue is
 * never overwritten: it goes out first and the server decides. A trip the server knew
 * (it has an id here) and no longer lists was deleted elsewhere, so it goes here too.
 */
export async function pullTrips(db: IDBPDatabase<TripDb>, api: Api) {
  const { answer: server, waiting } = await ask(db, () => allPages<ServerTrip>(api, '/trips'));
  const listed = new Set(server.map((trip) => trip.client_id));
  const tx = db.transaction('trips', 'readwrite');
  const here = new Map((await tx.store.getAll()).map((trip) => [trip.client_id, trip]));
  for (const { created_at: _created, ...trip } of server) {
    if (waiting.has(trip.client_id)) continue;
    const mine = here.get(trip.client_id);
    if (!mine || toMs(trip.updated_at) > toMs(mine.updated_at)) await tx.store.put(trip);
    // The share link is the server's addition (it does not move updated_at): taken as is.
    else if (mine.id !== trip.id || (mine.share_token ?? null) !== trip.share_token) {
      await tx.store.put({ ...mine, id: trip.id, share_token: trip.share_token });
    }
  }
  await tx.done;

  for (const trip of here.values()) {
    if (trip.id && !listed.has(trip.client_id) && !waiting.has(trip.client_id)) {
      await deleteTripLocally(db, trip.client_id);
    }
  }
}

/**
 * One trip's entries from the server (the trip view, when online). Same rules as trips;
 * besides, the weather the server added after a sync is taken even when this device's copy
 * is as new: it is the server's addition, not an edit (it does not move updated_at).
 */
export async function pullEntries(
  db: IDBPDatabase<TripDb>,
  api: Api,
  trip: { client_id: string; id?: string },
) {
  if (!trip.id) return; // not on the server yet: nothing to fetch
  const { answer: server, waiting } = await ask(db, () =>
    allPages<ServerEntry>(api, `/trips/${trip.id}/entries`),
  );
  const listed = new Set(server.map((entry) => entry.client_id));
  const tx = db.transaction('entries', 'readwrite');
  const here = new Map(
    (await tx.store.index('by-trip').getAll(trip.client_id)).map((e) => [e.client_id, e]),
  );
  for (const { created_at: _c, trip_id: _t, ...entry } of server) {
    if (waiting.has(entry.client_id)) continue;
    const mine = here.get(entry.client_id);
    const record = { ...entry, trip_client_id: trip.client_id };
    if (!mine || toMs(entry.updated_at) > toMs(mine.updated_at)) await tx.store.put(record);
    else if (mine.id !== entry.id || (entry.weather && !mine.weather)) {
      const altitude = mine.altitude ?? entry.altitude;
      await tx.store.put({ ...mine, id: entry.id, weather: entry.weather, altitude });
    }
  }
  await tx.done;
  for (const entry of here.values()) {
    if (entry.id && !listed.has(entry.client_id) && !waiting.has(entry.client_id)) {
      await deleteEntryLocally(db, entry.client_id);
    }
  }
}

/**
 * One trip's GPX tracks from the server, like its entries. The elevations the server
 * looked up for a file without them are taken even when this copy is as new: they are the
 * server's addition, not an edit.
 */
export async function pullTracks(
  db: IDBPDatabase<TripDb>,
  api: Api,
  trip: { client_id: string; id?: string },
) {
  if (!trip.id) return;
  const { answer: server, waiting } = await ask(db, () =>
    allPages<ServerTrack>(api, `/trips/${trip.id}/tracks`),
  );
  const listed = new Set(server.map((track) => track.client_id));
  const tx = db.transaction('tracks', 'readwrite');
  const here = new Map(
    (await tx.store.index('by-trip').getAll(trip.client_id)).map((t) => [t.client_id, t]),
  );
  for (const { trip_id: _t, ...track } of server) {
    if (waiting.has(track.client_id)) continue;
    const mine = here.get(track.client_id);
    const record = { ...track, trip_client_id: trip.client_id };
    if (!mine || toMs(track.updated_at) > toMs(mine.updated_at)) await tx.store.put(record);
    else if (track.elevation_filled && !mine.elevation_filled) await tx.store.put(record);
    else if (mine.id !== track.id) await tx.store.put({ ...mine, id: track.id });
  }
  for (const track of here.values()) {
    if (track.id && !listed.has(track.client_id) && !waiting.has(track.client_id)) {
      await tx.store.delete(track.client_id);
    }
  }
  await tx.done;
}
