/** Where an entry was written: rounded to what GPS can honestly tell. */
export interface Fix {
  lat: number;
  lng: number;
  /** Radius in metres within which the true position lies (68% confidence). */
  accuracy: number;
  /** Metres above sea level, when the device reports it (often not indoors or on desktop). */
  altitude: number | null;
}

export type LocateReason = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export class LocateError extends Error {
  constructor(readonly reason: LocateReason) {
    super(`locate: ${reason}`);
  }
}

const REASONS: Record<number, LocateReason> = { 1: 'denied', 2: 'unavailable', 3: 'timeout' };

/**
 * One position for a new entry. Call it only from a user action (opening the entry form):
 * the browser asks for permission the first time. GPS outdoors may need a while to fix,
 * hence the long timeout; a fix up to a minute old is good enough for a journal entry.
 */
export function locate(): Promise<Fix> {
  const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
  if (!geolocation) return Promise.reject(new LocateError('unsupported'));
  return new Promise((resolve, reject) =>
    geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: Math.round(coords.accuracy),
          altitude: coords.altitude === null ? null : Math.round(coords.altitude),
        }),
      (error) => reject(new LocateError(REASONS[error.code] ?? 'unavailable')),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    ),
  );
}
