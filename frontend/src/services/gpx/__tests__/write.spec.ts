import { describe, expect, it } from 'vitest';

import { parseGpx } from '../parse';
import { writeGpx } from '../write';

describe('writeGpx', () => {
  it('writes tracks and placed entries as waypoints, readable again', () => {
    const text = writeGpx({
      name: 'Bieszczady & Tatry <2026>',
      tracks: [
        {
          name: 'Dzień 1',
          points: [
            [49, 22.5, 600, Date.parse('2026-07-01T08:00:00Z') / 1000],
            [49.01, 22.51, null, null],
          ],
        },
      ],
      waypoints: [
        {
          title: 'Schronisko "Pod Rawką"',
          body: 'Herbata',
          lat: 49.005,
          lng: 22.5,
          altitude: 620,
          taken_at: '2026-07-01T09:00:00Z',
        },
        {
          title: 'Bez pozycji',
          body: null,
          lat: null,
          lng: null,
          altitude: null,
          taken_at: '2026-07-01T10:00:00Z',
        },
      ],
    });

    expect(text).toContain('creator="Trip Assistant"');
    const back = parseGpx(text);
    expect(back.name).toBe('Bieszczady & Tatry <2026>');
    expect(back.tracks).toEqual([
      {
        name: 'Dzień 1',
        segments: [
          [
            [49, 22.5, 600, Date.parse('2026-07-01T08:00:00Z') / 1000],
            [49.01, 22.51, null, null],
          ],
        ],
      },
    ]);
    expect(back.waypoints).toEqual([
      {
        name: 'Schronisko "Pod Rawką"',
        description: 'Herbata',
        lat: 49.005,
        lng: 22.5,
        elevation: 620,
        time: '2026-07-01T09:00:00.000Z',
      },
    ]);
  });
});
