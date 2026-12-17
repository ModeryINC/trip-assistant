import {
  deleteDB,
  openDB,
  type DBSchema,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from 'idb';

import type { TrackData } from '@/services/gpx/measure';

/**
 * The offline store (DESIGN.md: offline-first). One database per account on this device,
 * so two people sharing a phone never see each other's trips. Dates are ISO strings, ids
 * are the client's UUIDs (`client_id`), which the backend keeps as the sync key.
 * Library: idb (1.5 kB gzip, typed schema, promise API over native IndexedDB; Dexie was
 * ~33 kB gzip for the same use, DESIGN.md §9).
 */
export interface LocalTrip {
  client_id: string;
  /** Server id once the backend knows the trip. */
  id?: string;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: 'active' | 'finished';
  visibility: 'private' | 'link' | 'public';
  /** Made by the server for visibility 'link'; known after the next pull. */
  share_token?: string | null;
  updated_at: string;
}

export interface LocalEntry {
  client_id: string;
  trip_client_id: string;
  id?: string;
  title: string;
  body: string | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  altitude: number | null;
  tags: string[];
  taken_at: string;
  updated_at: string;
  /** Filled by the server after a sync (Open-Meteo): never sent from here. */
  weather?: Weather | null;
}

/** Weather at the entry's hour and place, plus the terrain elevation (backend conditions.py). */
export interface Weather {
  temperature_c?: number;
  weather_code?: number;
  wind_kmh?: number;
  precipitation_mm?: number;
  elevation_m?: number;
  source?: string;
}

/**
 * Image bytes as IndexedDB keeps them in every browser: Safari refuses to store a Blob in
 * private browsing (and Playwright's WebKit is private), plain ArrayBuffers always work.
 */
export interface StoredImage {
  bytes: ArrayBuffer;
  type: string;
}

export const storeImage = async (blob: Blob): Promise<StoredImage> => ({
  bytes: await blob.arrayBuffer(),
  type: blob.type,
});

export const imageBlob = ({ bytes, type }: StoredImage) => new Blob([bytes], { type });

export interface LocalPhoto {
  id: string;
  entry_client_id: string;
  image: StoredImage;
  width: number;
  height: number;
  created_at: string;
  uploaded: boolean;
  /** The server's photo id, once uploaded. */
  server_id?: string;
  /** Removed here; the server copy still has to be deleted. */
  deleted?: boolean;
  /** The server refused it for good (too large, not an image): kept here, never resent. */
  rejected?: boolean;
}

/** A GPX track of a trip: simplified points and the stats of the whole file. */
export interface LocalTrack extends TrackData {
  client_id: string;
  trip_client_id: string;
  id?: string;
  /** The server looked up the elevations the file lacked (Open-Meteo); never sent from here. */
  elevation_filled?: boolean;
  created_at: string;
  updated_at: string;
}

/** Autosaved form state (Zeigarnik: unfinished work is kept and can be resumed). */
interface Draft {
  key: string;
  data: unknown;
  updated_at: string;
}

/** One pending change for POST /sync, in the backend's operation format. */
export type SyncOperation =
  | { op: 'upsert_trip'; client_id: string; updated_at: string; data: TripData }
  | { op: 'delete_trip'; client_id: string; updated_at: string }
  | {
      op: 'upsert_entry';
      client_id: string;
      trip_client_id: string;
      updated_at: string;
      data: EntryData;
    }
  | { op: 'delete_entry'; client_id: string; trip_client_id: string; updated_at: string }
  | {
      op: 'upsert_track';
      client_id: string;
      trip_client_id: string;
      updated_at: string;
      data: TrackData;
    }
  | { op: 'delete_track'; client_id: string; trip_client_id: string; updated_at: string };

type TripData = Pick<
  LocalTrip,
  'title' | 'description' | 'start_date' | 'end_date' | 'status' | 'visibility'
>;
export type EntryData = Omit<
  LocalEntry,
  'client_id' | 'trip_client_id' | 'id' | 'updated_at' | 'weather'
>;

export interface QueueItem {
  seq?: number;
  operation: SyncOperation;
  attempts: number;
  /** Epoch ms before which the item is not retried (backoff). */
  next_at: number;
}

export interface TripDb extends DBSchema {
  trips: { key: string; value: LocalTrip };
  entries: { key: string; value: LocalEntry; indexes: { 'by-trip': string } };
  photos: { key: string; value: LocalPhoto; indexes: { 'by-entry': string } };
  tracks: { key: string; value: LocalTrack; indexes: { 'by-trip': string } };
  drafts: { key: string; value: Draft };
  queue: { key: number; value: QueueItem; indexes: { 'by-record': string } };
}

type UpgradeTx = IDBPTransaction<TripDb, StoreNames<TripDb>[], 'versionchange'>;
type Migration = (db: IDBPDatabase<TripDb>, tx: UpgradeTx) => void;

/**
 * Schema history: entry n takes a database from version n to n + 1. Never edit a released
 * step; add a new one (and a test that data survives it).
 */
export const MIGRATIONS: Migration[] = [
  (db) => {
    db.createObjectStore('trips', { keyPath: 'client_id' });
    db.createObjectStore('entries', { keyPath: 'client_id' }).createIndex(
      'by-trip',
      'trip_client_id',
    );
    db.createObjectStore('photos', { keyPath: 'id' }).createIndex('by-entry', 'entry_client_id');
    db.createObjectStore('drafts', { keyPath: 'key' });
    db.createObjectStore('queue', { keyPath: 'seq', autoIncrement: true }).createIndex(
      'by-record',
      'operation.client_id',
    );
  },
  // 2: GPX tracks (section 11)
  (db) => {
    db.createObjectStore('tracks', { keyPath: 'client_id' }).createIndex(
      'by-trip',
      'trip_client_id',
    );
  },
];

export const DB_VERSION = MIGRATIONS.length;

const tripDbName = (userId: string) => `trip-assistant-${userId}`;

/**
 * `blocking`: another tab wants to delete or upgrade this database; close it there
 * (otherwise that tab waits for this one forever).
 */
export function openTripDb(
  userId: string,
  { migrations = MIGRATIONS, blocking }: { migrations?: Migration[]; blocking?: () => void } = {},
) {
  return openDB<TripDb>(tripDbName(userId), migrations.length, {
    upgrade(db, oldVersion, _newVersion, tx) {
      for (const migrate of migrations.slice(oldVersion)) migrate(db, tx);
    },
    blocking,
  });
}

/**
 * Deletes an account's database on this device. Rejects with "blocked" when another tab
 * keeps it open and does not let go (the deletion still happens once it closes).
 */
export function deleteTripDb(userId: string) {
  return new Promise<void>((resolve, reject) => {
    deleteDB(tripDbName(userId), { blocked: () => reject(new Error('blocked')) }).then(
      resolve,
      reject,
    );
  });
}

/**
 * Removes a trip from this device with everything under it: its entries, their photos, its
 * tracks and the changes to them still waiting in the queue (the server drops those with
 * the trip).
 * The trip's own queue item is left to the caller (a delete_trip may need to be sent).
 */
export async function deleteTripLocally(db: IDBPDatabase<TripDb>, clientId: string) {
  const tx = db.transaction(['trips', 'entries', 'photos', 'tracks', 'queue'], 'readwrite');
  for (const track of await tx.objectStore('tracks').index('by-trip').getAllKeys(clientId)) {
    await tx.objectStore('tracks').delete(track);
  }
  const entries = await tx.objectStore('entries').index('by-trip').getAllKeys(clientId);
  for (const entry of entries) {
    for (const photo of await tx.objectStore('photos').index('by-entry').getAllKeys(entry)) {
      await tx.objectStore('photos').delete(photo);
    }
    await tx.objectStore('entries').delete(entry);
  }
  let cursor = await tx.objectStore('queue').openCursor();
  while (cursor) {
    const { operation } = cursor.value;
    if ('trip_client_id' in operation && operation.trip_client_id === clientId) {
      await cursor.delete();
    }
    cursor = await cursor.continue();
  }
  await tx.objectStore('trips').delete(clientId);
  await tx.done;
}

/** Removes an entry and its photos from this device (the server deletes its own copies). */
export async function deleteEntryLocally(db: IDBPDatabase<TripDb>, clientId: string) {
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  for (const photo of await tx.objectStore('photos').index('by-entry').getAllKeys(clientId)) {
    await tx.objectStore('photos').delete(photo);
  }
  await tx.objectStore('entries').delete(clientId);
  await tx.done;
}
