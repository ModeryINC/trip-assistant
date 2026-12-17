/** A place on the map: an entry with a position. */
export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  /** Read out for the pin and shown in the list (the entry title). */
  label: string;
  /** A place with a photo shows a camera on its pin, one without a note. */
  photo?: unknown;
}

export interface Cluster {
  /** Stable for the same members: the first member's id, or the point's own. */
  key: string;
  lat: number;
  lng: number;
  points: MapPoint[];
}

/**
 * Groups points that would overlap on screen (the user's choice: a simple grid, no library).
 * `project` gives a point's pixel position at the current zoom; points in the same
 * `cell`-sized square become one cluster, placed at their average position.
 */
export function cluster(
  points: MapPoint[],
  project: (point: MapPoint) => { x: number; y: number },
  cell = 56,
): Cluster[] {
  const cells = new Map<string, MapPoint[]>();
  for (const point of points) {
    const { x, y } = project(point);
    const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    cells.set(key, [...(cells.get(key) ?? []), point]);
  }
  return [...cells.values()].map((members) => ({
    key: members[0]!.id,
    lat: members.reduce((sum, p) => sum + p.lat, 0) / members.length,
    lng: members.reduce((sum, p) => sum + p.lng, 0) / members.length,
    points: members,
  }));
}
