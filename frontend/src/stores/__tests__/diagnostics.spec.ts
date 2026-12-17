import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/api/client';
import { useDiagnostics } from '../diagnostics';

beforeEach(() => setActivePinia(createPinia()));

function setup(answer: () => Promise<unknown>) {
  const diagnostics = useDiagnostics();
  diagnostics.use({
    get: vi.fn<(path: string) => Promise<unknown>>(answer) as <T>(path: string) => Promise<T>,
  });
  return diagnostics;
}

describe('diagnostics', () => {
  it('times the health check and reads what the server says', async () => {
    const diagnostics = setup(async () => ({
      status: 'ok',
      version: '0.1.0',
      commit: '5f47694abcdef',
      checks: { database: 'ok', storage: 'not_configured' },
    }));
    await diagnostics.check();
    expect(diagnostics.health).toMatchObject({
      state: 'ok',
      version: '0.1.0',
      commit: '5f47694',
      database: 'ok',
      storage: 'not_configured',
    });
    expect(diagnostics.health?.ms).toBeGreaterThanOrEqual(0);
    expect(diagnostics.checking).toBe(false);
  });

  it('tells a server without its database from one that does not answer', async () => {
    const degraded = setup(async () => Promise.reject(new ApiError(503, 'http')));
    await degraded.check();
    expect(degraded.health).toMatchObject({ state: 'degraded', database: 'error' });

    setActivePinia(createPinia());
    const down = setup(async () => Promise.reject(new ApiError(0, 'network')));
    await down.check();
    expect(down.health).toMatchObject({ state: 'down', ms: null, version: null });
  });
});
