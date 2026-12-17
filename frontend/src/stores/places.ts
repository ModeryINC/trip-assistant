import { defineStore } from 'pinia';
import { ref, shallowRef, watch } from 'vue';

import { imageBlob, type LocalEntry, type LocalPhoto, type LocalTrip } from '@/services/db';
import { pullEntries } from '@/services/sync/pull';
import { useSync } from './sync';
import { useTrips } from './trips';

/** An entry with a position, ready for the map and its point sheet. */
export interface Place {
  id: string;
  tripId: string;
  tripTitle: string;
  lat: number;
  lng: number;
  /** The entry title: the pin's name and the list's text. */
  label: string;
  takenAt: string;
  accuracy: number | null;
  altitude: number | null;
  photo: { url: string; width: number; height: number } | null;
  /** Where "Otwórz wpis" leads; the owner's entry page when absent. */
  to?: string;
}

const placed = (entry: LocalEntry): entry is LocalEntry & { lat: number; lng: number } =>
  entry.lat !== null && entry.lng !== null;

/**
 * Every placed entry of every trip, read from the device (so the map works offline), with
 * each entry's first photo for the point sheet. When the server is up, each trip's entries
 * are fetched once a session (as trips arrive), so places written on another device show too.
 */
export const usePlaces = defineStore('places', () => {
  const sync = useSync();
  const trips = useTrips();
  const places = ref<Place[]>([]);
  const loaded = ref(false);
  const urls = shallowRef<string[]>([]);
  let api: Parameters<typeof pullEntries>[1] | null = null;
  /** Trips (server ids) whose entries were fetched this session. */
  let pulled = new Set<string>();
  let opened = false;

  async function load() {
    const db = sync.db;
    if (!db) {
      places.value = [];
      loaded.value = false;
      return;
    }
    let trips: LocalTrip[], entries: LocalEntry[], photos: LocalPhoto[];
    try {
      [trips, entries, photos] = await Promise.all([
        db.getAll('trips'),
        db.getAll('entries'),
        db.getAll('photos'),
      ]);
    } catch (error) {
      if (db !== sync.db) return; // signed out meanwhile
      throw error;
    }
    if (db !== sync.db) return;
    const titles = new Map(trips.map((trip) => [trip.client_id, trip.title]));
    const first = new Map<string, LocalPhoto>();
    for (const photo of photos) {
      if (photo.deleted) continue;
      const known = first.get(photo.entry_client_id);
      if (!known || photo.created_at < known.created_at) first.set(photo.entry_client_id, photo);
    }
    const made: string[] = [];
    places.value = entries
      .filter(placed)
      .filter((entry) => titles.has(entry.trip_client_id))
      .sort((a, b) => a.taken_at.localeCompare(b.taken_at))
      .map((entry) => {
        const photo = first.get(entry.client_id);
        let view: Place['photo'] = null;
        if (photo) {
          const url = URL.createObjectURL(imageBlob(photo.image));
          made.push(url);
          view = { url, width: photo.width, height: photo.height };
        }
        return {
          id: entry.client_id,
          tripId: entry.trip_client_id,
          tripTitle: titles.get(entry.trip_client_id)!,
          lat: entry.lat,
          lng: entry.lng,
          label: entry.title,
          takenAt: entry.taken_at,
          accuracy: entry.accuracy,
          altitude: entry.altitude,
          photo: view,
        };
      });
    for (const url of urls.value) URL.revokeObjectURL(url);
    urls.value = made;
    loaded.value = true;
  }

  /** Fetches the entries of each trip on the server not fetched yet this session. */
  async function pullAll() {
    const db = sync.db;
    if (!api || !db || !opened || sync.server !== 'up') return;
    const todo = trips.trips.filter((trip) => trip.id && !pulled.has(trip.id));
    if (!todo.length) return;
    for (const trip of todo) pulled.add(trip.id!);
    try {
      for (const trip of todo) await pullEntries(db, api, trip);
    } catch {
      for (const trip of todo) pulled.delete(trip.id!); // again when the server is next up
    }
    await load();
  }

  watch(
    () => sync.db,
    () => {
      pulled = new Set();
      void load();
    },
  );
  watch(() => sync.pending, load);
  // the server waking up, and trips arriving from it, both may bring entries to fetch
  watch(
    () => `${sync.server} ${trips.trips.map((trip) => trip.id).join()}`, // changes only
    () => void pullAll(),
  );

  return {
    places,
    loaded,
    use(client: NonNullable<typeof api>) {
      api = client;
    },
    /** Loads what the device has, then what the server has (when it is up). */
    async open() {
      opened = true; // nothing is fetched for the map until someone opens it
      await load();
      await pullAll();
    },
  };
});
