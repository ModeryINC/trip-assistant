import type { LocalEntry } from '@/services/db';
import type { TrackPoint } from './measure';

/**
 * A trip as GPX 1.1 (section 11.4): its tracks as trk, its placed entries as wpt (title,
 * note, elevation, time). Built as text: no library, nothing to load.
 */
export interface GpxExport {
  name: string;
  tracks: { name: string; points: TrackPoint[] }[];
  waypoints: Pick<LocalEntry, 'title' | 'body' | 'lat' | 'lng' | 'altitude' | 'taken_at'>[];
}

const escape = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) => `&${{ '<': 'lt', '>': 'gt', '&': 'amp', '"': 'quot', "'": 'apos' }[c]};`,
  );

const tag = (name: string, value: string | number | null) =>
  value === null ? '' : `<${name}>${escape(String(value))}</${name}>`;

const iso = (seconds: number | null) =>
  seconds === null ? null : new Date(seconds * 1000).toISOString();

export function writeGpx({ name, tracks, waypoints }: GpxExport) {
  const wpt = waypoints
    .filter((entry) => entry.lat !== null && entry.lng !== null)
    .map(
      (entry) =>
        `  <wpt lat="${entry.lat}" lon="${entry.lng}">${tag('ele', entry.altitude)}${tag('time', new Date(entry.taken_at).toISOString())}${tag('name', entry.title)}${tag('desc', entry.body)}</wpt>`,
    );
  const trk = tracks.map((track) => {
    const points = track.points
      .map(
        ([lat, lng, ele, time]) =>
          `      <trkpt lat="${lat}" lon="${lng}">${tag('ele', ele)}${tag('time', iso(time))}</trkpt>`,
      )
      .join('\n');
    return `  <trk>${tag('name', track.name)}\n    <trkseg>\n${points}\n    </trkseg>\n  </trk>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Trip Assistant" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata>${tag('name', name)}</metadata>`,
    ...wpt,
    ...trk,
    '</gpx>',
    '',
  ].join('\n');
}
