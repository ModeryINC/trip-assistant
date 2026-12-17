import { defineStore } from 'pinia';
import { ref, shallowRef, watch } from 'vue';

import { summarize, type Summary } from '@/services/analytics/summarize';
import { pullEntries, pullTracks } from '@/services/sync/pull';
import { useSync } from './sync';
import { useTrips } from './trips';

type Api = Parameters<typeof pullEntries>[1];

/**
 * The numbers of every trip on this account (14.1): read from the device, so they show
 * offline; once the view is opened, each trip's entries and tracks are fetched from the
 * server once a session, and the numbers follow.
 */
export const useAnalytics = defineStore('analytics', () => {
  const sync = useSync();
  const trips = useTrips();
  const summary = shallowRef<Summary | null>(null);
  const loaded = ref(false);
  let api: Api | null = null;
  let opened = false;
  let pulled = new Set<string>();

  async function load() {
    const db = sync.db;
    if (!db) return void ((summary.value = null), (loaded.value = false));
    try {
      const [all, entries, photos, tracks] = await Promise.all([
        db.getAll('trips'),
        db.getAll('entries'),
        db.getAll('photos'),
        db.getAll('tracks'),
      ]);
      if (db !== sync.db) return; // the account changed meanwhile
      summary.value = summarize({ trips: all, entries, photos, tracks });
      loaded.value = true;
    } catch {
      /* signed out meanwhile: that database is closed */
    }
  }

  /**
   * Entries and tracks of each trip on the server not fetched yet this session; a trip
   * that fails is tried again on the next change of the queue or the server.
   */
  async function pullAll() {
    const db = sync.db;
    if (!api || !db || !opened || sync.server !== 'up') return;
    const todo = trips.trips.filter((trip) => trip.id && !pulled.has(trip.id));
    if (!todo.length) return;
    for (const trip of todo) pulled.add(trip.id!);
    for (const trip of todo) {
      try {
        await pullEntries(db, api, trip);
        await pullTracks(db, api, trip);
      } catch (error) {
        if (db !== sync.db) return; // signed out meanwhile
        pulled.delete(trip.id!);
        console.warn('analytics: could not fetch a trip', trip.id, error);
      }
    }
    await load();
  }

  watch(
    () => sync.db,
    () => {
      pulled = new Set();
      if (opened) void load().then(pullAll);
    },
  );
  watch(
    () => sync.pending,
    () => opened && void load().then(pullAll),
  );
  watch(
    () => `${sync.server} ${trips.trips.map((trip) => trip.id).join()}`,
    () => void pullAll(),
  );

  return {
    summary,
    loaded,
    use: (client: Api) => void (api = client),
    /** What the device has at once, then what the server adds. */
    async open() {
      opened = true;
      await load();
      await pullAll();
    },
  };
});
