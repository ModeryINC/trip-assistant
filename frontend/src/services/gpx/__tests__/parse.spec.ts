import { describe, expect, it } from 'vitest';

import { GpxError, parseGpx } from '../parse';

const gpx = (body: string) =>
  `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;

describe('parseGpx', () => {
  it('reads a track with segments, elevation and time', () => {
    const file = parseGpx(
      gpx(`<metadata><name>Bieszczady</name></metadata>
      <trk><name>Dzień 1</name>
        <trkseg>
          <trkpt lat="49.0752" lon="22.7262"><ele>1346.2</ele><time>2026-07-01T09:00:00Z</time></trkpt>
          <trkpt lat="49.0760" lon="22.7270"><ele>1340</ele><time>2026-07-01T09:05:00Z</time></trkpt>
        </trkseg>
        <trkseg><trkpt lat="49.08" lon="22.73"/></trkseg>
      </trk>`),
    );
    expect(file.name).toBe('Bieszczady');
    expect(file.tracks).toHaveLength(1);
    const [track] = file.tracks;
    expect(track!.name).toBe('Dzień 1');
    expect(track!.segments).toEqual([
      [
        [49.0752, 22.7262, 1346.2, Date.parse('2026-07-01T09:00:00Z') / 1000],
        [49.076, 22.727, 1340, Date.parse('2026-07-01T09:05:00Z') / 1000],
      ],
      [[49.08, 22.73, null, null]],
    ]);
  });

  it('reads a route as a track, and waypoints', () => {
    const file = parseGpx(
      gpx(`<wpt lat="49.1" lon="22.6"><ele>1200</ele><time>2026-07-01T10:00:00Z</time><name>Schronisko</name><desc>Herbata</desc></wpt>
      <wpt lat="49.2" lon="22.7"/>
      <rte><name>Plan</name><rtept lat="49" lon="22"/><rtept lat="49.01" lon="22.01"/></rte>`),
    );
    expect(file.tracks).toEqual([
      {
        name: 'Plan',
        segments: [
          [
            [49, 22, null, null],
            [49.01, 22.01, null, null],
          ],
        ],
      },
    ]);
    expect(file.waypoints).toEqual([
      {
        name: 'Schronisko',
        description: 'Herbata',
        lat: 49.1,
        lng: 22.6,
        elevation: 1200,
        time: '2026-07-01T10:00:00.000Z',
      },
      { name: null, description: null, lat: 49.2, lng: 22.7, elevation: null, time: null },
    ]);
  });

  it('skips points without a valid position', () => {
    const file = parseGpx(
      gpx(
        `<trk><trkseg><trkpt lat="x" lon="1"/><trkpt lat="95" lon="1"/><trkpt lat="1" lon="2"/><trkpt lat="1.1" lon="2"/></trkseg></trk>`,
      ),
    );
    expect(file.tracks[0]!.segments[0]).toEqual([
      [1, 2, null, null],
      [1.1, 2, null, null],
    ]);
  });

  it('keeps only what the server takes: tracks of two points or more, real elevations', () => {
    const file = parseGpx(
      gpx(
        `<trk><name>Jeden punkt</name><trkseg><trkpt lat="1" lon="2"/></trkseg></trk>` +
          `<trk><trkseg><trkpt lat="1" lon="2"><ele>-9999</ele></trkpt><trkpt lat="1.1" lon="2"><ele>12000</ele></trkpt><trkpt lat="1.2" lon="2"><ele>2499</ele></trkpt></trkseg></trk>` +
          `<wpt lat="1" lon="2"><ele>-777</ele><desc>${'x'.repeat(25_000)}</desc></wpt>`,
      ),
    );
    expect(file.tracks).toHaveLength(1);
    expect(file.tracks[0]!.segments[0]!.map((point) => point[2])).toEqual([null, null, 2499]);
    expect(file.waypoints[0]!.elevation).toBeNull();
    expect(file.waypoints[0]!.description).toHaveLength(20_000);
  });

  it('refuses a broken file and one with nothing to show', () => {
    expect(() => parseGpx('<gpx><trk>')).toThrow(GpxError);
    expect(() => parseGpx('<kml></kml>')).toThrow(expect.objectContaining({ reason: 'not_gpx' }));
    expect(() => parseGpx(gpx('<trk><trkseg/></trk>'))).toThrow(
      expect.objectContaining({ reason: 'empty' }),
    );
  });
});
