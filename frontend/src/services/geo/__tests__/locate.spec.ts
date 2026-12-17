import { afterEach, describe, expect, it, vi } from 'vitest';

import { locate, LocateError } from '../locate';

type Success = PositionCallback;
type Failure = PositionErrorCallback;

function fakeGeolocation(run: (ok: Success, fail: Failure, options?: PositionOptions) => void) {
  const getCurrentPosition = vi.fn<Geolocation['getCurrentPosition']>((ok, fail, options) =>
    run(ok, fail!, options),
  );
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
  return getCurrentPosition;
}

const position = (coords: Partial<GeolocationCoordinates>) =>
  ({
    coords: { latitude: 49.1, longitude: 22.6, accuracy: 12.4, altitude: null, ...coords },
    timestamp: 0,
  }) as GeolocationPosition;

const failure = (code: number) =>
  ({
    code,
    message: '',
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  }) as GeolocationPositionError;

afterEach(() => vi.unstubAllGlobals());

describe('locate', () => {
  it('asks for a precise, fresh-enough position and keeps what it needs', async () => {
    const get = fakeGeolocation((ok) => ok(position({ altitude: 1346.2 })));
    await expect(locate()).resolves.toEqual({
      lat: 49.1,
      lng: 22.6,
      accuracy: 12,
      altitude: 1346,
    });
    expect(get.mock.calls[0]![2]).toEqual({
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 60_000,
    });
  });

  it('leaves the altitude empty when the device does not give one', async () => {
    fakeGeolocation((ok) => ok(position({})));
    await expect(locate()).resolves.toMatchObject({ altitude: null });
  });

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ] as const)('turns error code %i into “%s”', async (code, reason) => {
    fakeGeolocation((_, fail) => fail(failure(code)));
    await expect(locate()).rejects.toEqual(new LocateError(reason));
  });

  it('says so when the browser has no geolocation', async () => {
    vi.stubGlobal('navigator', {});
    await expect(locate()).rejects.toEqual(new LocateError('unsupported'));
  });
});
