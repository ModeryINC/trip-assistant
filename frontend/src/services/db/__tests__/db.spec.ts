// @vitest-environment node -- jsdom's Blob cannot be structured-cloned; Node's (like a browser's) can
import 'fake-indexeddb/auto'; // IDBRequest, IDBKeyRange… as globals, as idb expects
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  DB_VERSION,
  imageBlob,
  MIGRATIONS,
  openTripDb,
  storeImage,
  type LocalEntry,
  type LocalTrip,
} from '../index';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory(); // a clean browser profile per test
});

const trip = (client_id: string): LocalTrip => ({
  client_id,
  title: 'Bieszczady',
  description: null,
  start_date: '2026-07-01',
  end_date: null,
  status: 'active',
  visibility: 'private',
  updated_at: '2026-07-01T08:00:00Z',
});

const entry = (client_id: string, trip_client_id: string): LocalEntry => ({
  client_id,
  trip_client_id,
  title: 'Tarnica',
  body: null,
  lat: 49.07,
  lng: 22.73,
  accuracy: 8,
  altitude: 1346,
  tags: ['szczyt'],
  taken_at: '2026-07-02T10:00:00Z',
  updated_at: '2026-07-02T10:00:00Z',
});

describe('trip database', () => {
  it('has the stores the offline core needs', async () => {
    const db = await openTripDb('u1');
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual([
      'drafts',
      'entries',
      'photos',
      'queue',
      'tracks',
      'trips',
    ]);
    db.close();
  });

  it('finds the entries of one trip', async () => {
    const db = await openTripDb('u1');
    await db.put('trips', trip('t1'));
    await db.put('entries', entry('e1', 't1'));
    await db.put('entries', entry('e2', 't1'));
    await db.put('entries', entry('e3', 't2'));
    const found = await db.getAllFromIndex('entries', 'by-trip', 't1');
    expect(found.map((e) => e.client_id).sort()).toEqual(['e1', 'e2']);
    db.close();
  });

  it('keeps photos as bytes, which every browser stores, and gives them back as Blobs', async () => {
    const db = await openTripDb('u1');
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    await db.put('photos', {
      id: 'p1',
      entry_client_id: 'e1',
      image: await storeImage(blob),
      width: 1600,
      height: 1200,
      created_at: '2026-07-02T10:00:00Z',
      uploaded: false,
    });
    const stored = await db.get('photos', 'p1');
    expect(stored?.image.bytes).toBeInstanceOf(ArrayBuffer);
    const back = imageBlob(stored!.image);
    expect(back.type).toBe('image/jpeg');
    expect([...new Uint8Array(await back.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(await db.getAllKeysFromIndex('photos', 'by-entry', 'e1')).toEqual(['p1']);
    db.close();
  });

  it('keeps each account on this device apart', async () => {
    const ala = await openTripDb('ala');
    await ala.put('trips', trip('t1'));
    ala.close();
    const olek = await openTripDb('olek');
    expect(await olek.count('trips')).toBe(0);
    olek.close();
  });

  it('runs only the migrations a stored database has not seen, and keeps its data', async () => {
    const v1 = await openTripDb('u1', { migrations: MIGRATIONS.slice(0, 1) });
    await v1.put('entries', entry('e1', 't1'));
    v1.close();

    const ran: number[] = [];
    const v2 = await openTripDb('u1', {
      migrations: [
        (db) => ran.push(1) && db,
        (_db, tx) => {
          ran.push(2);
          tx.objectStore('entries').createIndex('by-taken' as never, 'taken_at');
        },
      ],
    });
    expect(v2.version).toBe(2);
    expect(ran).toEqual([2]); // version 1 was already there
    expect(await v2.getAllFromIndex('entries', 'by-taken' as never)).toHaveLength(1);
    v2.close();
    expect(MIGRATIONS).toHaveLength(DB_VERSION);
  });

  it('adds GPX tracks to a database from before them, entries kept', async () => {
    const v1 = await openTripDb('u1', { migrations: MIGRATIONS.slice(0, 1) });
    await v1.put('entries', entry('e1', 't1'));
    v1.close();

    const now = await openTripDb('u1');
    expect(await now.count('entries')).toBe(1);
    expect(await now.getAllFromIndex('tracks', 'by-trip', 't1')).toEqual([]);
    now.close();
  });
});
