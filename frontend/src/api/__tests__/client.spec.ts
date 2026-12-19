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

function setup(handler: Handler, extra: { channel?: string | null; timeoutMs?: number } = {}) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async (url, init) =>
    handler(url, init),
  );
  const onSignedOut = vi.fn<() => void>();
  const api = createApiClient({
    baseUrl: 'https://api.test/api',
    fetch,
    onSignedOut,
    channel: null,
    ...extra,
  });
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

  it('says when it could not ask, instead of reporting no session', async () => {
    const offline = setup(() => Promise.reject(new TypeError('offline')));
    await expect(offline.api.restore()).rejects.toMatchObject({ status: 0, code: 'network' });
    const down = setup(() => json(503, {}));
    await expect(down.api.restore()).rejects.toMatchObject({ status: 503 });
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

  it('logs out on the server and forgets the token', async () => {
    const { api, fetch } = setup((url) =>
      url.endsWith('/auth/login') ? json(200, token('A')) : json(204, undefined),
    );
    await api.login({ email: 'a@b.pl', password: 'x' });
    await api.logout();
    fetch.mockClear();
    await api.get('/trips');
    expect(header(fetch.mock.calls[0]![1], 'Authorization')).toBeNull();
  });

  it('keeps the session when sign-out cannot reach the server (the cookie would sign back in)', async () => {
    let online = true;
    const { api, fetch } = setup((url) => {
      if (!online) return Promise.reject(new TypeError('offline'));
      return url.endsWith('/auth/login') ? json(200, token('A')) : json(200, {});
    });
    await api.login({ email: 'a@b.pl', password: 'x' });
    online = false;
    await expect(api.logout()).rejects.toMatchObject({ code: 'network' });
    online = true;
    fetch.mockClear();
    await api.get('/trips');
    expect(header(fetch.mock.calls[0]![1], 'Authorization')).toBe('Bearer A');
  });

  it('never retries a request under someone who signed in after it started', async () => {
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    const { api, fetch } = setup(async (url, init) => {
      const body = init.body ? (JSON.parse(String(init.body)) as { email: string }) : null;
      if (url.endsWith('/auth/login')) return json(200, token(body!.email));
      if (url.endsWith('/auth/logout')) return json(204, undefined);
      if (url.endsWith('/private')) {
        await slow;
        return json(401, { detail: 'invalid_token' });
      }
      return json(200, {});
    });
    await api.login({ email: 'ala', password: 'x' });
    const pending = api.get('/private');
    await api.logout();
    await api.login({ email: 'olek', password: 'x' });
    release();
    await expect(pending).rejects.toMatchObject({ status: 401, code: 'session_changed' });
    const retried = fetch.mock.calls.filter(([url]) => url.endsWith('/private'));
    expect(retried).toHaveLength(1);
  });

  it('drops a refresh that finishes after sign-out', async () => {
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    const { api, fetch } = setup(async (url) => {
      if (url.endsWith('/auth/refresh')) {
        await slow;
        return json(200, token('LATE'));
      }
      return json(204, undefined);
    });
    const restoring = api.restore();
    await api.logout();
    release();
    expect(await restoring).toBeNull();
    fetch.mockClear();
    await api.get('/trips');
    expect(header(fetch.mock.calls[0]![1], 'Authorization')).toBeNull();
  });

  it('a refresh begun before signing in never signs the new session out', async () => {
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    let refreshes = 0;
    let rejected = false;
    const { api, onSignedOut } = setup(async (url, init) => {
      const body = init.body ? (JSON.parse(String(init.body)) as { email: string }) : null;
      if (url.endsWith('/auth/login')) return json(200, token(body!.email));
      if (url.endsWith('/auth/refresh')) {
        if (++refreshes === 1) {
          await slow; // start-up, on a sleepy server
          return json(401, { detail: 'invalid_token' });
        }
        return json(200, token('NEW'));
      }
      if (!rejected) {
        rejected = true; // the new token was refused once (expired on a skewed clock)
        return json(401, { detail: 'invalid_token' });
      }
      return json(200, { ok: true });
    });
    const restoring = api.restore();
    await api.login({ email: 'ala', password: 'x' });

    expect(await api.get('/trips')).toEqual({ ok: true });
    expect(onSignedOut).not.toHaveBeenCalled();
    release();
    expect(await restoring).toBeNull();
  });

  it('keeps the session when the refresh only failed to reach the server', async () => {
    let refreshUp = true;
    const { api, fetch, onSignedOut } = setup((url, init) => {
      if (url.endsWith('/auth/login')) return json(200, token('A'));
      if (url.endsWith('/auth/refresh')) {
        return refreshUp ? json(200, token('B')) : Promise.reject(new TypeError('offline'));
      }
      return header(init, 'Authorization') === 'Bearer B' ? json(200, {}) : json(401, {});
    });
    await api.login({ email: 'a@b.pl', password: 'x' });
    refreshUp = false;
    await expect(api.get('/trips')).rejects.toMatchObject({ code: 'network' });
    expect(onSignedOut).not.toHaveBeenCalled();
    refreshUp = true;
    await expect(api.get('/trips')).resolves.toEqual({});
    expect(fetch.mock.calls.filter(([u]) => u.endsWith('/auth/refresh'))).toHaveLength(2);
  });

  it('gives up on a server that does not answer', async () => {
    const { api } = setup(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
        ),
      { timeoutMs: 20 },
    );
    await expect(api.get('/trips')).rejects.toMatchObject({ status: 0, code: 'timeout' });
  });

  it('signs out the other tabs too', async () => {
    const channel = `test-` + Math.random();
    const handler: Handler = (url) =>
      url.endsWith('/auth/login') ? json(200, token('A')) : json(204, undefined);
    const first = setup(handler, { channel });
    const second = setup(handler, { channel });
    await first.api.login({ email: 'a@b.pl', password: 'x' });
    await second.api.login({ email: 'a@b.pl', password: 'x' });
    await first.api.logout();
    await vi.waitFor(() => expect(second.onSignedOut).toHaveBeenCalledTimes(1));
    second.fetch.mockClear();
    await second.api.get('/trips');
    expect(header(second.fetch.mock.calls[0]![1], 'Authorization')).toBeNull();
  });
});
