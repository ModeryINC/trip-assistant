import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';

import { deleteTripLocally, type LocalTrip } from '@/services/db';
import { pullTrips } from '@/services/sync/pull';
import { useSync } from './sync';

/** What the trip form edits; status changes through finish()/reopen(). */
export type TripFields = Pick<
  LocalTrip,
  'title' | 'description' | 'start_date' | 'end_date' | 'visibility'
>;

/** YYYY-MM-DD of a moment in the device's time zone. */
export const localDate = (moment: Date) =>
  `${moment.getFullYear()}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`;

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/**
 * Days in the field, both ends counted: an active trip runs until today, a finished one
 * without an end date lasted one day; none before it starts or without a start date.
 */
export function tripDays(
  trip: Pick<LocalTrip, 'start_date' | 'end_date' | 'status'>,
  today: string,
): number {
  if (!trip.start_date) return 0;
  const end = trip.end_date ?? (trip.status === 'active' ? today : trip.start_date);
  return Math.max(0, dayNumber(end) - dayNumber(trip.start_date) + 1);
}

const byRecent = (a: LocalTrip, b: LocalTrip) => b.updated_at.localeCompare(a.updated_at);

/**
 * The account's trips, offline-first (DESIGN.md §5): every change is written to IndexedDB
 * and queued at once; the server's copy is pulled whenever it is reachable.
 */
export const useTrips = defineStore('trips', () => {
  const sync = useSync();
  const trips = ref<LocalTrip[]>([]);
  const counts = ref({ entries: 0, photos: 0 });
  const loaded = ref(false);
  let api: { get: (path: string) => Promise<unknown> } | null = null;

  const database = () => {
    if (!sync.db) throw new Error('useTrips: no account database (signed out?)');
    return sync.db;
  };

  async function load() {
    const db = sync.db;
    if (!db) {
      trips.value = [];
      loaded.value = false;
      return;
    }
    let all: LocalTrip[], entries: number, photos: number;
    try {
      all = await db.getAll('trips');
      [entries, photos] = await Promise.all([db.count('entries'), db.count('photos')]);
    } catch (error) {
      if (db !== sync.db) return; // signed out meanwhile: that database is closed
      throw error;
    }
    if (db !== sync.db) return; // the account changed meanwhile
    trips.value = all.sort(byRecent);
    counts.value = { entries, photos };
    loaded.value = true;
  }

  async function pull() {
    const db = sync.db;
    if (!api || !db) return;
    try {
      await pullTrips(db, api);
    } catch {
      return; // the local copy stays; the next time the server is up we try again
    }
    await load();
  }

  watch(() => sync.db, load, { immediate: true });
  watch(
    () => sync.server,
    (server) => server === 'up' && void pull(),
  );
  // the queue writes server ids into the records; keep the list in step after each send
  watch(() => sync.pending, load);

  async function save(trip: LocalTrip) {
    const db = database();
    await db.put('trips', trip);
    await load();
    const { client_id, updated_at, title, description, start_date, end_date, status, visibility } =
      trip;
    await sync.record({
      op: 'upsert_trip',
      client_id,
      updated_at,
      data: { title, description, start_date, end_date, status, visibility },
    });
    return trip;
  }

  /** Changes a stored trip: read fresh, so a server id written meanwhile is kept. */
  async function change(clientId: string, changes: Partial<LocalTrip>) {
    const current = await database().get('trips', clientId);
    if (!current) throw new Error(`useTrips: no trip ${clientId}`);
    return save({ ...current, ...changes, updated_at: new Date().toISOString() });
  }

  return {
    trips,
    loaded,
    /** The trip in progress: the active one changed most recently. */
    active: computed(() => trips.value.find((trip) => trip.status === 'active') ?? null),
    stats: computed(() => {
      const today = localDate(new Date());
      return {
        trips: trips.value.length,
        entries: counts.value.entries,
        days: trips.value.reduce((sum, trip) => sum + tripDays(trip, today), 0),
        photos: counts.value.photos,
      };
    }),
    use: (client: { get: (path: string) => Promise<unknown> }) => void (api = client),
    byId: (clientId: string) => trips.value.find((trip) => trip.client_id === clientId),
    create: (fields: TripFields) =>
      save({
        ...fields,
        client_id: crypto.randomUUID(),
        status: 'active',
        updated_at: new Date().toISOString(),
      }),
    update: (clientId: string, fields: Partial<TripFields>) => change(clientId, fields),
    async finish(clientId: string) {
      const current = await database().get('trips', clientId);
      return change(clientId, {
        status: 'finished',
        end_date: current?.end_date ?? localDate(new Date()),
      });
    },
    reopen: (clientId: string) => change(clientId, { status: 'active' }),
    async remove(clientId: string) {
      const db = database();
      await deleteTripLocally(db, clientId);
      await load();
      await sync.record({
        op: 'delete_trip',
        client_id: clientId,
        updated_at: new Date().toISOString(),
      });
    },
  };
});
