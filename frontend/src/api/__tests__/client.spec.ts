import { describe, expect, it, vi } from 'vitest';

import { ApiError, createApiClient } from '../client';

const user = {
  id: 'u1',
  email: 'a@b.pl',
  display_name: 'Ala',
  bio: null,
  created_at: '2026-01-01',
};
const token = (access: string) => ({
  access_token: access,
  token_type: 'bearer',
  expires_in: 900,
  user,
});
const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function setup(handler: Handler) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async (url, init) =>
    handler(url, init),
  );
  const onSignedOut = vi.fn<() => void>();
  const api = createApiClient({ baseUrl: 'https://api.test/api', fetch, onSignedOut });
  return { api, fetch, onSignedOut };
}

const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);

describe('api client', () => {
  it('logs in, keeps the access token in memory and sends it', async () => {
    const { api, fetch } = setup((url) =>
      url.endsWith('/auth/login') ? json(200, token('A1')) : json(200, { ok: true }),
    );
    expect(await api.login({ email: 'a@b.pl', password: 'x' })).toEqual(user);
    await api.get('/trips');

    const [loginUrl, loginInit] = fetch.mock.calls[0]!;
    expect(loginUrl).toBe('https://api.test/api/auth/login');
    expect(loginInit.credentials).toBe('include'); // the refresh cookie is set here
    expect(header(fetch.mock.calls[1]![1], 'Authorization')).toBe('Bearer A1');
  });

  it('refreshes once on 401, for any number of parallel requests, then retries them', async () => {
    let fresh = false;
    const { api, fetch } = setup(async (url, init) => {
      if (url.endsWith('/auth/login')) return json(200, token('OLD'));
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 10));
        fresh = true;
        return json(200, token('NEW'));
      }
      return header(init, 'Authorization') === 'Bearer NEW' && fresh
        ? json(200, { url })
        : json(401, { detail: 'invalid_token' });
    });
    await api.login({ email: 'a@b.pl', password: 'x' });

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(results).toEqual([
      { url: 'https://api.test/api/a' },
      { url: 'https://api.test/api/b' },
      { url: 'https://api.test/api/c' },
    ]);
    const refreshes = fetch.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'));
    expect(refreshes).toHaveLength(1);
    expect(header(refreshes[0]![1], 'X-Requested-With')).toBe('fetch'); // CSRF guard
    expect(refreshes[0]![1].credentials).toBe('include');
  });

  it('signs out when the refresh fails, and the request fails with 401', async () => {
    const { api, onSignedOut } = setup((url) =>
      url.endsWith('/auth/refresh')
        ? json(401, { detail: 'invalid_refresh_token' })
        : json(401, { detail: 'invalid_token' }),
    );
    await expect(api.get('/trips')).rejects.toMatchObject({ status: 401 });
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('restores a session from the cookie, or reports none', async () => {
    const ok = setup(() => json(200, token('A')));
    expect(await ok.api.restore()).toEqual(user);
    const none = setup(() => json(401, { detail: 'invalid_refresh_token' }));
    expect(await none.api.restore()).toBeNull();
    expect(none.onSignedOut).not.toHaveBeenCalled(); // never signed in: nothing to announce
  });

  it('reports server errors with their status and code', async () => {
    const { api } = setup(() => json(409, { detail: 'email_taken' }));
    const error = await api
      .register({ email: 'a@b.pl', password: 'x'.repeat(10), display_name: 'A' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'email_taken' });
  });

  it('tells a network failure apart from a server error', async () => {
    const { api } = setup(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(api.get('/trips')).rejects.toMatchObject({ status: 0, code: 'network' });
  });

  it('logs out on the server and forgets the token even if the server is unreachable', async () => {
    let online = true;
    const { api, fetch } = setup((url) => {
      if (!online) return Promise.reject(new TypeError('offline'));
      return url.endsWith('/auth/login') ? json(200, token('A')) : json(204, undefined);
    });
    await api.login({ email: 'a@b.pl', password: 'x' });
    online = false;
    await api.logout();
    online = true;
    fetch.mockClear();
    await api.get('/trips').catch(() => {});
    expect(header(fetch.mock.calls[0]![1], 'Authorization')).toBeNull();
  });
});
