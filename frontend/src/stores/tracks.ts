import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

import type { LocalTrack } from '@/services/db';
import { prepareTrack } from '@/services/gpx/measure';
import type { ParsedGpx, Waypoint } from '@/services/gpx/parse';
import { pullTracks } from '@/services/sync/pull';
import { useEntries, type EntryFields } from './entries';
import { useSync } from './sync';
import { useTrips } from './trips';

/** When a track starts: its first timed point, else when it was imported. */
export const trackStart = (track: LocalTrack) => {
  const timed = track.points.find((point) => point[3] !== null);
  return timed ? new Date(timed[3]! * 1000).toISOString() : track.created_at;
};

const byStart = (a: LocalTrack, b: LocalTrack) => trackStart(a).localeCompare(trackStart(b));

/** A GPX waypoint as an entry (the user's choice): it can be filled in later. */
function waypointEntry(point: Waypoint, fallbackTime: string, index: number): EntryFields {
  return {
    title: (point.name ?? `Punkt ${index + 1}`).slice(0, 120),
    body: point.description,
    lat: point.lat,
    lng: point.lng,
    accuracy: null,
    altitude: point.elevation,
    tags: [],
    taken_at: point.time ?? fallbackTime,
  };
}

/**
 * The GPX tracks of the trip on screen, offline-first like entries: imported on the device
 * (measured, simplified), kept in IndexedDB and queued; the server adds elevations a file
 * lacked, which come back with the next pull.
 */
export const useTracks = defineStore('tracks', () => {
  const sync = useSync();
  const trips = useTrips();
  const entries = useEntries();
  const tripId = ref<string | null>(null);
  const tracks = ref<LocalTrack[]>([]);
  let api: { get: (path: string) => Promise<unknown> } | null = null;

  const database = () => {
    if (!sync.db) throw new Error('useTracks: no account database (signed out?)');
    return sync.db;
  };

  async function load() {
    const db = sync.db;
    const trip = tripId.value;
    if (!db || !trip) return void (tracks.value = []);
    const found = await db.getAllFromIndex('tracks', 'by-trip', trip).catch(() => null);
    if (!found || db !== sync.db || trip !== tripId.value) return;
    tracks.value = found.sort(byStart);
  }

  async function pull() {
    const db = sync.db;
    const trip = tripId.value;
    if (!api || !db || !trip || sync.server !== 'up') return;
    const record = await db.get('trips', trip);
    if (!record) return;
    try {
      await pullTracks(db, api, record);
    } catch {
      return; // the local copy stays
    }
    await load();
  }

  watch(() => sync.db, load);
  watch(() => sync.pending, load);
  watch(
    () => `${sync.server} ${tripId.value && trips.byId(tripId.value)?.id}`,
    () => sync.server === 'up' && void pull(),
  );

  async function save(track: LocalTrack) {
    await database().put('tracks', track);
    const { client_id, trip_client_id, updated_at, name, points, distance_m } = track;
    const { elevation_gain_m, elevation_loss_m } = track;
    await sync.record({
      op: 'upsert_track',
      client_id,
      trip_client_id,
      updated_at,
      data: { name, points, distance_m, elevation_gain_m, elevation_loss_m },
    });
  }

  return {
    tripId,
    tracks,
    use: (client: { get: (path: string) => Promise<unknown> }) => void (api = client),
    async open(tripClientId: string) {
      if (tripId.value !== tripClientId) {
        tripId.value = tripClientId;
        tracks.value = [];
      }
      await load();
      void pull();
    },
    /**
     * A parsed GPX file into a trip: each track and route becomes a track, each waypoint an
     * entry. Returns how many of each were added.
     */
    async importGpx(tripClientId: string, file: ParsedGpx, fileName: string) {
      const now = new Date().toISOString();
      for (const parsed of file.tracks) {
        const data = prepareTrack(
          parsed,
          file.tracks.length === 1 ? (file.name ?? fileName) : fileName,
        );
        await save({
          ...data,
          client_id: crypto.randomUUID(),
          trip_client_id: tripClientId,
          created_at: now,
          updated_at: now,
        });
      }
      const first = file.tracks.flatMap((t) => t.segments.flat()).find((p) => p[3] !== null);
      const fallback = first ? new Date(first[3]! * 1000).toISOString() : now;
      await entries.createMany(
        tripClientId,
        file.waypoints.map((point, i) => waypointEntry(point, fallback, i)),
      );
      if (tripClientId === tripId.value) await load();
      return { tracks: file.tracks.length, entries: file.waypoints.length };
    },
    async remove(clientId: string) {
      const db = database();
      const current = await db.get('tracks', clientId);
      if (!current) return;
      await db.delete('tracks', clientId);
      await sync.record({
        op: 'delete_track',
        client_id: clientId,
        trip_client_id: current.trip_client_id,
        updated_at: new Date().toISOString(),
      });
      await load();
    },
  };
});
