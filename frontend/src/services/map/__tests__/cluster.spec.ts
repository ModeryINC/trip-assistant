import { describe, expect, it } from 'vitest';

import { cluster, type MapPoint } from '../cluster';

const point = (id: string, lat: number, lng: number): MapPoint => ({ id, lat, lng, label: id });
// 1 degree = 100 px, so the tests read in pixels
const project = (p: MapPoint) => ({ x: p.lng * 100, y: p.lat * 100 });

describe('cluster', () => {
  it('keeps points apart when they do not overlap', () => {
    const groups = cluster([point('a', 0, 0), point('b', 0, 1), point('c', 1, 0)], project);
    expect(groups.map((g) => g.points.map((p) => p.id))).toEqual([['a'], ['b'], ['c']]);
    expect(groups[1]).toMatchObject({ key: 'b', lat: 0, lng: 1 });
  });

  it('joins points that share a cell, at their average position', () => {
    const groups = cluster([point('a', 0.1, 0.1), point('b', 0.3, 0.3), point('c', 2, 2)], project);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ key: 'a', lat: 0.2, lng: 0.2 });
    expect(groups[0]!.points.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('uses the given cell size', () => {
    const near = [point('a', 0, 0), point('b', 0, 0.3)]; // 30 px apart
    expect(cluster(near, project, 56)).toHaveLength(1);
    expect(cluster(near, project, 20)).toHaveLength(2);
  });

  it('gives nothing for no points', () => {
    expect(cluster([], project)).toEqual([]);
  });
});
