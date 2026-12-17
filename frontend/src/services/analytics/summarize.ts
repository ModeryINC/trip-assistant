import type { LocalEntry, LocalPhoto, LocalTrack, LocalTrip } from '@/services/db';
import { localDate, tripDays } from '@/stores/trips';

/** Months shown in the activity chart, the current one last. */
const MONTHS = 12;
/** Trips shown in the distance chart; the rest are only in the totals. */
export const TOP_TRIPS = 8;

export interface Summary {
  totals: {
    trips: number;
    entries: number;
    days: number;
    photos: number;
    distance_m: number;
    climb_m: number;
  };
  /** Entries by local month (YYYY-MM), the last MONTHS months, oldest first. */
  months: { month: string; entries: number }[];
  /** Trips with a distance, longest first. */
  trips: { client_id: string; title: string; distance_m: number; climb_m: number }[];
}

const monthOf = (date: Date) => localDate(date).slice(0, 7);

/**
 * Everything the analytics view shows (14.1), from what the device holds: works offline,
 * and in one pass over the data. Metric throughout; the view converts for display.
 */
export function summarize(
  data: { trips: LocalTrip[]; entries: LocalEntry[]; photos: LocalPhoto[]; tracks: LocalTrack[] },
  now = new Date(),
): Summary {
  const today = localDate(now);
  const months = Array.from({ length: MONTHS }, (_, i) => ({
    month: monthOf(new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1)),
    entries: 0,
  }));
  const byMonth = new Map(months.map((m) => [m.month, m]));
  for (const entry of data.entries) {
    const found = byMonth.get(monthOf(new Date(entry.taken_at)));
    if (found) found.entries += 1;
  }

  const perTrip = new Map<string, { distance_m: number; climb_m: number }>();
  for (const track of data.tracks) {
    const sum = perTrip.get(track.trip_client_id) ?? { distance_m: 0, climb_m: 0 };
    sum.distance_m += track.distance_m;
    sum.climb_m += track.elevation_gain_m ?? 0;
    perTrip.set(track.trip_client_id, sum);
  }
  const trips = data.trips
    .map(({ client_id, title }) => ({
      client_id,
      title,
      ...(perTrip.get(client_id) ?? { distance_m: 0, climb_m: 0 }),
    }))
    .filter((trip) => trip.distance_m > 0)
    .sort((a, b) => b.distance_m - a.distance_m);

  return {
    totals: {
      trips: data.trips.length,
      entries: data.entries.length,
      days: data.trips.reduce((sum, trip) => sum + tripDays(trip, today), 0),
      photos: data.photos.filter((photo) => !photo.deleted).length,
      distance_m: trips.reduce((sum, trip) => sum + trip.distance_m, 0),
      climb_m: trips.reduce((sum, trip) => sum + trip.climb_m, 0),
    },
    months,
    trips,
  };
}

/** Round axis ticks for counts, from 0 up to at least `max`: 0, 1, 2… or 0, 5, 10… (~5 steps). */
export function ticks(max: number) {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw)!,
  );
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}
