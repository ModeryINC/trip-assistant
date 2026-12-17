import { afterEach, describe, expect, it, vi } from 'vitest';

import { bytes, permissions, storage } from '..';

afterEach(() => vi.unstubAllGlobals());

describe('diagnostics', () => {
  it('reads each permission, saying "unsupported" for names the browser does not know', async () => {
    vi.stubGlobal('navigator', {
      permissions: {
        query: vi.fn<(d: PermissionDescriptor) => Promise<{ state: PermissionState }>>(
          async ({ name }) => {
            if (name === 'camera') throw new TypeError('not a permission name');
            return { state: name === 'geolocation' ? 'granted' : 'prompt' };
          },
        ),
      },
    });
    expect(await permissions()).toEqual({
      geolocation: 'granted',
      camera: 'unsupported',
      'persistent-storage': 'prompt',
    });
  });

  it('reads the storage estimate, and copes without the API', async () => {
    vi.stubGlobal('navigator', {
      storage: {
        estimate: async () => ({ usage: 5_000_000, quota: 1_000_000_000 }),
        persisted: async () => true,
      },
    });
    expect(await storage()).toEqual({ usage: 5_000_000, quota: 1_000_000_000, persisted: true });
    vi.stubGlobal('navigator', {});
    expect(await storage()).toEqual({ usage: null, quota: null, persisted: null });
  });

  it('scales bytes to a unit Intl can name', () => {
    expect(bytes(512)).toEqual({ value: 512, unit: 'byte' });
    expect(bytes(4_200_000)).toEqual({ value: 4.2, unit: 'megabyte' });
    expect(bytes(2_500_000_000)).toEqual({ value: 2.5, unit: 'gigabyte' });
  });
});
