import type { IDBPDatabase } from 'idb';

import { deleteTripLocally, type LocalTrip, type TripDb } from '@/services/db';

/** GET /trips item (TripOut). */
interface ServerTrip extends Omit<LocalTrip, 'id'> {
  id: string;
  created_at: string;
}

interface Page {
  items: ServerTrip[];
  total: number;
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
export async function pullTrips(
  db: IDBPDatabase<TripDb>,
  api: { get: (path: string) => Promise<unknown> },
) {
  const server: ServerTrip[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = (await api.get(`/trips?limit=${PAGE}&offset=${offset}`)) as Page;
    server.push(...page.items);
    if (page.items.length === 0 || server.length >= page.total) break;
  }

  const waiting = new Set((await db.getAll('queue')).map((item) => item.operation.client_id));
  const listed = new Set(server.map((trip) => trip.client_id));
  const tx = db.transaction('trips', 'readwrite');
  const here = new Map((await tx.store.getAll()).map((trip) => [trip.client_id, trip]));
  for (const { created_at: _created, ...trip } of server) {
    if (waiting.has(trip.client_id)) continue;
    const mine = here.get(trip.client_id);
    if (!mine || toMs(trip.updated_at) > toMs(mine.updated_at)) await tx.store.put(trip);
    else if (mine.id !== trip.id) await tx.store.put({ ...mine, id: trip.id });
  }
  await tx.done;

  for (const trip of here.values()) {
    if (trip.id && !listed.has(trip.client_id) && !waiting.has(trip.client_id)) {
      await deleteTripLocally(db, trip.client_id);
    }
  }
}
