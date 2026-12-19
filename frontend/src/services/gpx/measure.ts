import type { ParsedTrack } from './parse';

/** [lat, lng, elevation m or null, unix time s or null]: the backend's track point. */
export type TrackPoint = [number, number, number | null, number | null];

/** What a track syncs as (backend TrackData). */
export interface TrackData {
  name: string;
  points: TrackPoint[];
  distance_m: number;
  elevation_gain_m: number | null;
  elevation_loss_m: number | null;
}

const TRACK_POINTS = 2000;
const EARTH_M = 6_371_000;
const NOISE_M = 3; // the backend's rule too (services/tracks.py)
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function metres(a: TrackPoint, b: TrackPoint) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Length along each segment; the gap between segments (GPS off) does not count. */
export function distance(segments: TrackPoint[][]) {
  let total = 0;
  for (const segment of segments) {
    for (let i = 1; i < segment.length; i++) total += metres(segment[i - 1]!, segment[i]!);
  }
  return total;
}

/** Total ascent and descent, changes under 3 m ignored (GPS and barometer jitter). */
export function climb(elevations: Iterable<number | null>) {
  let gain = 0;
  let loss = 0;
  let ref: number | null = null;
  for (const elevation of elevations) {
    if (elevation === null) continue;
    if (ref === null) ref = elevation;
    else if (elevation - ref >= NOISE_M) {
      gain += elevation - ref;
      ref = elevation;
    } else if (ref - elevation >= NOISE_M) {
      loss += ref - elevation;
      ref = elevation;
    }
  }
  return ref === null
    ? { gain: null, loss: null }
    : { gain: Math.round(gain), loss: Math.round(loss) };
}

/**
 * Douglas-Peucker in metres (a local flat projection is precise enough for one track):
 * the tolerance doubles until at most `limit` points are left. Ends and corners stay.
 */
export function simplify(points: TrackPoint[], limit = TRACK_POINTS): TrackPoint[] {
  if (points.length <= limit) return points;
  const lat0 = rad(points[0]![0]);
  const xy = points.map(([lat, lng]) => [rad(lng) * Math.cos(lat0) * EARTH_M, rad(lat) * EARTH_M]);
  for (let tolerance = 1; ; tolerance *= 2) {
    const keep = new Uint8Array(points.length);
    keep[0] = keep[points.length - 1] = 1;
    const stack: [number, number][] = [[0, points.length - 1]];
    while (stack.length) {
      const [from, to] = stack.pop()!;
      const [ax, ay] = xy[from]!;
      const [bx, by] = xy[to]!;
      const length = Math.hypot(bx! - ax!, by! - ay!);
      let far = -1;
      let farthest = tolerance;
      for (let i = from + 1; i < to; i++) {
        const [px, py] = xy[i]!;
        const off =
          length === 0
            ? Math.hypot(px! - ax!, py! - ay!)
            : Math.abs((bx! - ax!) * (ay! - py!) - (ax! - px!) * (by! - ay!)) / length;
        if (off > farthest) [far, farthest] = [i, off];
      }
      if (far < 0) continue;
      keep[far] = 1;
      stack.push([from, far], [far, to]);
    }
    const kept = points.filter((_, i) => keep[i]);
    if (kept.length <= limit) return kept;
  }
}

/** A parsed track ready to keep: measured on every point, then simplified. */
export function prepareTrack(track: ParsedTrack, fileName: string): TrackData {
  const all = track.segments.flat();
  const { gain, loss } = climb(all.map((point) => point[2]));
  return {
    name: (track.name ?? fileName.replace(/\.gpx$/i, '')).trim().slice(0, 120) || 'GPX',
    points: simplify(all),
    distance_m: Math.round(distance(track.segments)),
    elevation_gain_m: gain,
    elevation_loss_m: loss,
  };
}
