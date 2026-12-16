/**
 * Fetch wrapper for the FastAPI backend.
 * - The access token lives only in memory (never in storage, so XSS cannot lift a lasting one).
 * - The refresh token is an httpOnly cookie on /api/auth that this code never sees.
 * - On a 401, one refresh runs for all waiting requests, which then retry once.
 *   If the refresh fails, the session is over: onSignedOut tells the app.
 */
export interface User {
  id: string;
  email: string;
  display_name: string;
  bio: string | null;
  created_at: string;
}

interface TokenOut {
  access_token: string;
  user: User;
}

export class ApiError extends Error {
  /** HTTP status; 0 when the server could not be reached. */
  readonly status: number;
  /** The backend's error code (`detail`), e.g. `email_taken`; `network`, `validation`, or `http`. */
  readonly code: string;

  constructor(status: number, code: string) {
    super(`${status} ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface Options {
  baseUrl: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  onSignedOut?: () => void;
}

export function createApiClient({
  baseUrl,
  fetch = globalThis.fetch.bind(globalThis),
  onSignedOut,
}: Options) {
  let accessToken: string | null = null;
  let refreshing: Promise<User | null> | null = null;

  async function send(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (auth && accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    try {
      return await fetch(`${baseUrl}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(0, 'network');
    }
  }

  async function read<T>(response: Response): Promise<T> {
    if (response.ok) {
      return (response.status === 204 ? undefined : await response.json()) as T;
    }
    const body: unknown = await response.json().catch(() => null);
    const detail = (body as { detail?: unknown } | null)?.detail;
    throw new ApiError(
      response.status,
      typeof detail === 'string' ? detail : Array.isArray(detail) ? 'validation' : 'http',
    );
  }

  /** Cookie endpoints: credentials included, plus the header the backend's CSRF check wants. */
  const cookieCall = (path: string, body?: unknown) =>
    send(
      path,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'fetch' },
        body: body === undefined ? undefined : JSON.stringify(body),
      },
      false,
    );

  async function signIn(response: Promise<Response>): Promise<User> {
    const { access_token, user } = await read<TokenOut>(await response);
    accessToken = access_token;
    return user;
  }

  /** One refresh at a time; everyone who hit a 401 meanwhile waits for the same one. */
  function refresh(): Promise<User | null> {
    refreshing ??= signIn(cookieCall('/auth/refresh'))
      .catch(() => {
        accessToken = null;
        return null;
      })
      .finally(() => (refreshing = null));
    return refreshing;
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const sentWith = accessToken;
    let response = await send(path, init);
    if (response.status === 401) {
      // Another request may have refreshed already while this one was in flight.
      const renewed = accessToken !== sentWith || (await refresh()) !== null;
      if (!renewed) {
        onSignedOut?.();
        return read<T>(response);
      }
      response = await send(path, init);
    }
    return read<T>(response);
  }

  return {
    get: <T>(path: string) => request<T>(path),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'POST',
        body: body instanceof FormData ? body : JSON.stringify(body),
      }),

    login: (credentials: { email: string; password: string }) =>
      signIn(cookieCall('/auth/login', credentials)),
    register: (data: { email: string; password: string; display_name: string }) =>
      signIn(cookieCall('/auth/register', data)),
    /** Start-up: is there a session in the cookie? */
    restore: refresh,
    async logout(): Promise<void> {
      accessToken = null;
      await cookieCall('/auth/logout').catch(() => {}); // offline: the cookie expires on its own
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
