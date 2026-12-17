import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';

import {
  deleteTripLocally,
  imageBlob,
  type LocalEntry,
  type LocalPhoto,
  type LocalTrip,
} from '@/services/db';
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

export interface Cover {
  url: string;
  width: number;
  height: number;
}

/**
 * Each trip's cover (the user's choice: automatic): the first photo of its earliest entry
 * that has one. Trips without photos get none (the view shows the placeholder sketch).
 */
function pickCovers(entries: LocalEntry[], photos: LocalPhoto[]) {
  const byEntry = new Map<string, LocalPhoto>();
  for (const photo of photos) {
    const first = byEntry.get(photo.entry_client_id);
    if (!first || photo.created_at < first.created_at) byEntry.set(photo.entry_client_id, photo);
  }
  const chosen = new Map<string, LocalPhoto>();
  for (const entry of [...entries].sort((a, b) => a.taken_at.localeCompare(b.taken_at))) {
    const photo = byEntry.get(entry.client_id);
    if (photo && !chosen.has(entry.trip_client_id)) chosen.set(entry.trip_client_id, photo);
  }
  return chosen;
}

/**
 * The account's trips, offline-first (DESIGN.md §5): every change is written to IndexedDB
 * and queued at once; the server's copy is pulled whenever it is reachable.
 */
export const useTrips = defineStore('trips', () => {
  const sync = useSync();
  const trips = ref<LocalTrip[]>([]);
  const counts = ref({ entries: 0, photos: 0 });
  const covers = shallowRef<Record<string, Cover>>({});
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
    let all: LocalTrip[], entries: LocalEntry[], photos: LocalPhoto[];
    try {
      [all, entries, photos] = await Promise.all([
        db.getAll('trips'),
        db.getAll('entries'),
        db.getAll('photos'),
      ]);
    } catch (error) {
      if (db !== sync.db) return; // signed out meanwhile: that database is closed
      throw error;
    }
    if (db !== sync.db) return; // the account changed meanwhile
    photos = photos.filter((photo) => !photo.deleted);
    trips.value = all.sort(byRecent);
    counts.value = { entries: entries.length, photos: photos.length };
    for (const cover of Object.values(covers.value)) URL.revokeObjectURL(cover.url);
    covers.value = Object.fromEntries(
      [...pickCovers(entries, photos)].map(([trip, { image, width, height }]) => [
        trip,
        { url: URL.createObjectURL(imageBlob(image)), width, height },
      ]),
    );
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
    covers,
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
    /**
     * A shared trip's link is made by the server when the change arrives there: asked for
     * when the trip is shown without one (once it is on the server). Quiet when offline.
     */
    async fetchShareLink(clientId: string) {
      const db = sync.db;
      const trip = await db?.get('trips', clientId);
      if (!api || !db || !trip?.id || trip.visibility === 'private' || trip.share_token) return;
      try {
        const server = (await api.get(`/trips/${trip.id}`)) as { share_token: string | null };
        const current = await db.get('trips', clientId);
        if (current && server.share_token && current.visibility !== 'private') {
          await db.put('trips', { ...current, share_token: server.share_token });
          await load();
        }
      } catch {
        /* offline or not there yet: the next visit asks again */
      }
    },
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
