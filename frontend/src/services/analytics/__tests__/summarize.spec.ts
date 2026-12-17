import { describe, expect, it } from 'vitest';

import type { LocalEntry, LocalPhoto, LocalTrack, LocalTrip } from '@/services/db';
import { summarize, ticks } from '../summarize';

const trip = (client_id: string, over: Partial<LocalTrip> = {}): LocalTrip => ({
  client_id,
  title: client_id,
  description: null,
  start_date: '2026-07-01',
  end_date: '2026-07-03',
  status: 'finished',
  visibility: 'private',
  updated_at: '2026-07-03T10:00:00Z',
  ...over,
});
const entry = (trip_client_id: string, taken_at: string) =>
  ({ client_id: taken_at, trip_client_id, taken_at }) as LocalEntry;
const track = (trip_client_id: string, distance_m: number, gain: number | null) =>
  ({
    client_id: `${trip_client_id}${distance_m}`,
    trip_client_id,
    distance_m,
    elevation_gain_m: gain,
  }) as LocalTrack;
const photo = (deleted = false) => ({ id: String(Math.random()), deleted }) as LocalPhoto;

describe('summarize', () => {
  const summary = summarize(
    {
      trips: [
        trip('Bieszczady'),
        trip('Mazury', { start_date: '2026-12-15', end_date: null, status: 'active' }),
        trip('Notatki', { start_date: null, end_date: null }),
      ],
      entries: [
        entry('Bieszczady', '2026-07-01T08:00:00'),
        entry('Bieszczady', '2026-07-02T08:00:00'),
        entry('Mazury', '2026-12-16T08:00:00'),
        entry('Mazury', '2025-01-01T08:00:00'), // older than a year: in the totals only
      ],
      photos: [photo(), photo(), photo(true)],
      tracks: [
        track('Bieszczady', 12_000, 700),
        track('Bieszczady', 8_000, null),
        track('Mazury', 30_000, 20),
      ],
    },
    new Date(2026, 11, 17, 12),
  );

  it('adds up the trips, days in the field, photos still there, distance and climb', () => {
    expect(summary.totals).toEqual({
      trips: 3,
      entries: 4,
      days: 3 + 3, // Bieszczady 1–3 July; Mazury 15 December until today
      photos: 2,
      distance_m: 50_000,
      climb_m: 720,
    });
  });

  it('counts entries in each of the last twelve months, this one last', () => {
    expect(summary.months).toHaveLength(12);
    expect(summary.months[0]).toEqual({ month: '2026-01', entries: 0 });
    expect(summary.months.find((m) => m.month === '2026-07')?.entries).toBe(2);
    expect(summary.months.at(-1)).toEqual({ month: '2026-12', entries: 1 });
  });

  it('lists the trips with a distance, longest first', () => {
    expect(summary.trips.map((t) => [t.title, t.distance_m, t.climb_m])).toEqual([
      ['Mazury', 30_000, 20],
      ['Bieszczady', 20_000, 700],
    ]);
  });
});

describe('ticks', () => {
  it('gives round steps for counts, never fractions', () => {
    expect(ticks(0)).toEqual([0, 1]);
    expect(ticks(1)).toEqual([0, 1]);
    expect(ticks(3)).toEqual([0, 1, 2, 3]);
    expect(ticks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(ticks(37)).toEqual([0, 10, 20, 30, 40]);
  });
});
