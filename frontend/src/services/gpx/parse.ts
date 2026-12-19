import type { TrackPoint } from './measure';

/**
 * GPX 1.0/1.1 read with the browser's own DOMParser (no library). A Web Worker has no
 * DOMParser, so this runs on the page, loaded only when a file is imported; a 5 MB file
 * takes a fraction of a second. Tracks (trk) and routes (rte) become tracks; waypoints
 * (wpt) are returned for the caller (they become entries). Points without a valid
 * position are skipped; elevation and time are optional.
 */
export interface ParsedTrack {
  name: string | null;
  /** Each trkseg on its own: no distance across the gap between two. */
  segments: TrackPoint[][];
}

export interface Waypoint {
  name: string | null;
  description: string | null;
  lat: number;
  lng: number;
  elevation: number | null;
  /** ISO time, or null when the file has none. */
  time: string | null;
}

export interface ParsedGpx {
  name: string | null;
  tracks: ParsedTrack[];
  waypoints: Waypoint[];
}

export class GpxError extends Error {
  constructor(readonly reason: 'invalid' | 'not_gpx' | 'empty') {
    super(`GPX: ${reason}`);
  }
}

/** Children by local name: files use the 1.0 or 1.1 namespace, or none. */
const children = (parent: Element, name: string) =>
  [...parent.children].filter((child) => child.localName === name);

function text(parent: Element, name: string) {
  const value = children(parent, name)[0]?.textContent?.trim();
  return value ? value : null;
}

function number(value: string | null) {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** The server's limits (backend schemas): what passes them is kept, the rest left out. */
const ELEVATION = { min: -500, max: 9000 };
const NOTE_MAX = 20_000;

/** An elevation the server accepts, or none (it looks the terrain up itself). */
function elevation(value: string | null) {
  const metres = number(value);
  return metres !== null && metres >= ELEVATION.min && metres <= ELEVATION.max ? metres : null;
}

function position(el: Element) {
  const lat = number(el.getAttribute('lat'));
  const lng = number(el.getAttribute('lon'));
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

function time(el: Element) {
  const value = text(el, 'time');
  const ms = value === null ? NaN : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function points(elements: Element[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (const el of elements) {
    const at = position(el);
    if (!at) continue;
    const ms = time(el);
    out.push([
      at.lat,
      at.lng,
      elevation(text(el, 'ele')),
      ms === null ? null : Math.round(ms / 1000),
    ]);
  }
  return out;
}

export function parseGpx(source: string): ParsedGpx {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new GpxError('invalid');
  const root = doc.documentElement;
  if (root.localName !== 'gpx') throw new GpxError('not_gpx');

  const tracks: ParsedTrack[] = [];
  for (const trk of children(root, 'trk')) {
    const segments = children(trk, 'trkseg')
      .map((seg) => points(children(seg, 'trkpt')))
      .filter((segment) => segment.length);
    // a line needs two points (one alone is not a track the server takes)
    if (segments.flat().length > 1) tracks.push({ name: text(trk, 'name'), segments });
  }
  for (const rte of children(root, 'rte')) {
    const segment = points(children(rte, 'rtept'));
    if (segment.length > 1) tracks.push({ name: text(rte, 'name'), segments: [segment] });
  }
  const waypoints: Waypoint[] = [];
  for (const wpt of children(root, 'wpt')) {
    const at = position(wpt);
    if (!at) continue;
    const ms = time(wpt);
    waypoints.push({
      name: text(wpt, 'name'),
      description: text(wpt, 'desc')?.slice(0, NOTE_MAX) ?? null,
      ...at,
      elevation: elevation(text(wpt, 'ele')),
      time: ms === null ? null : new Date(ms).toISOString(),
    });
  }
  if (!tracks.length && !waypoints.length) throw new GpxError('empty');
  const metadata = children(root, 'metadata')[0];
  return { name: (metadata && text(metadata, 'name')) ?? text(root, 'name'), tracks, waypoints };
}
