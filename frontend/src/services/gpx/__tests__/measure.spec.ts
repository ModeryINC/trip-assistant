import { describe, expect, it } from 'vitest';

import { climb, distance, prepareTrack, simplify, type TrackPoint } from '../measure';

describe('measure', () => {
  it('measures distance along segments, not across the gap between them', () => {
    const north: TrackPoint[] = [
      [49, 22, null, null],
      [49.01, 22, null, null], // ~1112 m
    ];
    const later: TrackPoint[] = [
      [50, 22, null, null],
      [50.01, 22, null, null],
    ];
    expect(Math.round(distance([north]))).toBe(1112);
    expect(Math.round(distance([north, later]))).toBe(2224);
  });

  it('counts climbing with 3 m of noise ignored (as the server)', () => {
    expect(climb([100, 101, 102, 101, 103, 150, 140])).toEqual({ gain: 50, loss: 10 });
    expect(climb([null, 100, null, 120])).toEqual({ gain: 20, loss: 0 });
    expect(climb([null, null])).toEqual({ gain: null, loss: null });
  });

  it('simplifies to at most the limit, keeping both ends and the corners', () => {
    const line: TrackPoint[] = Array.from({ length: 5001 }, (_, i) => [
      49 + i / 100_000,
      22 + (i > 2500 ? (i - 2500) / 100_000 : 0),
      null,
      null,
    ]);
    const short = simplify(line, 100);
    expect(short.length).toBeLessThanOrEqual(100);
    expect(short[0]).toEqual(line[0]);
    expect(short.at(-1)).toEqual(line.at(-1));
    expect(short).toContainEqual(line[2500]); // the corner
  });

  it('prepares a track: stats from the whole file, points simplified', () => {
    const segment: TrackPoint[] = Array.from({ length: 3000 }, (_, i) => [
      49 + i / 10_000,
      22 + Math.sin(i / 50) / 1000,
      500 + (i % 100 < 50 ? i % 100 : 100 - (i % 100)),
      null,
    ]);
    const track = prepareTrack({ name: 'Dzień 1', segments: [segment] }, 'plik.gpx');
    expect(track.name).toBe('Dzień 1');
    expect(track.points.length).toBeLessThanOrEqual(2000);
    expect(track.distance_m).toBeGreaterThan(33_000);
    expect(track.elevation_gain_m).toBeGreaterThan(1000);
    expect(prepareTrack({ name: null, segments: [segment] }, 'Tarnica.gpx').name).toBe('Tarnica');
    expect(prepareTrack({ name: null, segments: [segment] }, '  .gpx').name).toBe('GPX');
  });
});
