import { defineStore } from 'pinia';
import { ref, shallowRef, watch } from 'vue';

import {
  deleteEntryLocally,
  imageBlob,
  storeImage,
  type EntryData,
  type LocalEntry,
  type LocalPhoto,
  type StoredImage,
} from '@/services/db';
import type { CompressedPhoto } from '@/services/photos/compress';
import { pullEntries } from '@/services/sync/pull';
import { useSync } from './sync';
import { useTrips } from './trips';

/** What the entry form edits. */
export type EntryFields = EntryData;

interface PhotoView {
  id: string;
  url: string;
  width: number;
  height: number;
}

export interface EntryView extends LocalEntry {
  photos: PhotoView[];
}

/** How a draft is stored: its photos as bytes. */
interface StoredDraft {
  fields: EntryFields;
  photos: { id: string; width: number; height: number; image: StoredImage }[];
}

/** A form left half-way (Zeigarnik): its fields and the photos already compressed. */
export interface EntryDraft {
  fields: EntryFields;
  photos: (CompressedPhoto & { id: string })[];
}

const byTime = (a: LocalEntry, b: LocalEntry) => a.taken_at.localeCompare(b.taken_at);

/**
 * The entries of the trip on screen, offline-first like trips: written to IndexedDB and
 * queued at once; photos are kept on the device and uploaded once their entry is on the
 * server (services/sync/queue). Photos are shown through object URLs, freed on reload.
 */
export const useEntries = defineStore('entries', () => {
  const sync = useSync();
  const trips = useTrips();
  const tripId = ref<string | null>(null);
  const entries = ref<EntryView[]>([]);
  const loaded = ref(false);
  const urls = shallowRef<string[]>([]);
  let api: { get: (path: string) => Promise<unknown> } | null = null;

  const database = () => {
    if (!sync.db) throw new Error('useEntries: no account database (signed out?)');
    return sync.db;
  };

  async function load() {
    const db = sync.db;
    const trip = tripId.value;
    if (!db || !trip) {
      entries.value = [];
      loaded.value = false;
      return;
    }
    let found: LocalEntry[];
    let photos: LocalPhoto[][];
    try {
      found = await db.getAllFromIndex('entries', 'by-trip', trip);
      photos = await Promise.all(
        found.map((entry) => db.getAllFromIndex('photos', 'by-entry', entry.client_id)),
      );
    } catch (error) {
      if (db !== sync.db) return; // signed out meanwhile
      throw error;
    }
    if (db !== sync.db || trip !== tripId.value) return;
    const made: string[] = [];
    const views = found.map((entry, i) => ({
      ...entry,
      photos: photos[i]!.filter((photo) => !photo.deleted)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map(({ id, image, width, height }) => {
          const url = URL.createObjectURL(imageBlob(image));
          made.push(url);
          return { id, url, width, height };
        }),
    }));
    for (const url of urls.value) URL.revokeObjectURL(url);
    urls.value = made;
    entries.value = views.sort(byTime);
    loaded.value = true;
  }

  async function pull() {
    const db = sync.db;
    const trip = tripId.value;
    if (!api || !db || !trip || sync.server !== 'up') return;
    const record = await db.get('trips', trip);
    if (!record) return;
    try {
      await pullEntries(db, api, record);
    } catch {
      return; // the local copy stays
    }
    await load();
  }

  watch(() => sync.db, load);
  watch(() => sync.pending, load); // the queue writes server ids; photos change state
  // the server waking up, or the open trip arriving from it (opened by its address)
  watch(
    () => `${sync.server} ${tripId.value && trips.byId(tripId.value)?.id}`, // changes only
    () => sync.server === 'up' && void pull(),
  );

  async function addPhotos(entryId: string, photos: CompressedPhoto[]) {
    const db = database();
    for (const { blob, ...photo } of photos) {
      await db.put('photos', {
        ...photo,
        image: await storeImage(blob),
        id: crypto.randomUUID(),
        entry_client_id: entryId,
        created_at: new Date().toISOString(),
        uploaded: false,
      });
    }
  }

  async function save(entry: LocalEntry) {
    await database().put('entries', entry);
    const { client_id, trip_client_id, updated_at, id: _id, weather: _w, ...data } = entry;
    await sync.record({ op: 'upsert_entry', client_id, trip_client_id, updated_at, data });
    return entry;
  }

  return {
    tripId,
    entries,
    loaded,
    use: (client: { get: (path: string) => Promise<unknown> }) => void (api = client),
    /** Shows a trip's entries: from the device at once, then the server's when it is up. */
    async open(tripClientId: string) {
      if (tripId.value !== tripClientId) {
        tripId.value = tripClientId;
        entries.value = [];
        loaded.value = false;
      }
      await load();
      void pull();
    },
    byId: (clientId: string) => entries.value.find((entry) => entry.client_id === clientId),
    async create(tripClientId: string, fields: EntryFields, photos: CompressedPhoto[] = []) {
      const now = new Date().toISOString();
      const entry: LocalEntry = {
        ...fields,
        client_id: crypto.randomUUID(),
        trip_client_id: tripClientId,
        updated_at: now,
      };
      await addPhotos(entry.client_id, photos); // before the entry: its upload needs both
      await save(entry);
      await load();
      return entry;
    },
    /** Several entries at once (waypoints of a GPX file): one reload at the end. */
    async createMany(tripClientId: string, many: EntryFields[]) {
      const now = new Date().toISOString();
      for (const fields of many) {
        await save({
          ...fields,
          client_id: crypto.randomUUID(),
          trip_client_id: tripClientId,
          updated_at: now,
        });
      }
      if (tripClientId === tripId.value) await load();
    },
    /** Edits an entry: new photos added, removed ones deleted here and on the server. */
    async update(
      clientId: string,
      fields: Partial<EntryFields>,
      photos: { add?: CompressedPhoto[]; remove?: string[] } = {},
    ) {
      const db = database();
      const current = await db.get('entries', clientId);
      if (!current) throw new Error(`useEntries: no entry ${clientId}`);
      for (const id of photos.remove ?? []) {
        const photo = await db.get('photos', id);
        if (!photo) continue;
        if (photo.uploaded) await db.put('photos', { ...photo, deleted: true });
        else await db.delete('photos', id); // never left the device
      }
      await addPhotos(clientId, photos.add ?? []);
      const moved = fields.lat !== undefined && fields.lat !== current.lat;
      const entry = await save({
        ...current,
        ...fields,
        ...(moved ? { weather: null } : {}),
        updated_at: new Date().toISOString(),
      });
      await load();
      return entry;
    },
    async remove(clientId: string) {
      const db = database();
      const current = await db.get('entries', clientId);
      if (!current) return;
      await deleteEntryLocally(db, clientId);
      await sync.record({
        op: 'delete_entry',
        client_id: clientId,
        trip_client_id: current.trip_client_id,
        updated_at: new Date().toISOString(),
      });
      await load();
    },
    // Drafts keep their photos as bytes too (see StoredImage); the form works with Blobs.
    async readDraft(key: string): Promise<EntryDraft | undefined> {
      const stored = (await sync.db?.get('drafts', key))?.data as StoredDraft | undefined;
      if (!stored) return undefined;
      const photos = stored.photos.map(({ image, ...photo }) => ({
        ...photo,
        blob: imageBlob(image),
      }));
      return { ...stored, photos };
    },
    async saveDraft(key: string, { fields, photos }: EntryDraft) {
      const data: StoredDraft = {
        fields,
        photos: await Promise.all(
          photos.map(async ({ blob, ...photo }) => ({ ...photo, image: await storeImage(blob) })),
        ),
      };
      return database().put('drafts', { key, data, updated_at: new Date().toISOString() });
    },
    dropDraft: (key: string) => database().delete('drafts', key),
  };
});
