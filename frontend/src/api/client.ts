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
  /** A signed link that expires: shown, never stored. */
  avatar_url?: string | null;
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
  /** The session ended here or in another tab. */
  onSignedOut?: () => void;
  /** A request that gets no answer within this time fails with code 'timeout'. */
  timeoutMs?: number;
  /** BroadcastChannel that tells other tabs about a sign-out; null turns it off. */
  channel?: string | null;
}

/** 401/403 from the refresh endpoint: the cookie is gone or revoked. Anything else may pass. */
const isRejection = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.status === 403);

/**
 * Refresh-token rotation must not run in two tabs at once: the second would send the cookie
 * the first one just used, and the backend would revoke the whole login as a replay.
 * The Web Locks API serialises it across tabs; the second tab then sends the new cookie.
 */
const acrossTabs = <T>(task: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('trip-assistant-refresh', task)
    : task();

export function createApiClient({
  baseUrl,
  fetch = globalThis.fetch.bind(globalThis),
  onSignedOut,
  timeoutMs = 15_000,
  channel = 'trip-assistant-session',
}: Options) {
  let accessToken: string | null = null;
  /** The running refresh and the session it began in (a newer session does not join it). */
  let refreshing: { session: number; promise: Promise<User | null> } | null = null;
  /**
   * Bumped whenever the signed-in person may change (sign-in, sign-up, sign-out). A refresh or
   * a retry that started under an older session never installs or uses the new one's token.
   */
  let session = 0;

  const tabs =
    channel && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(channel) : null;
  tabs?.addEventListener('message', (event: MessageEvent) => {
    if (event.data !== 'signed-out') return;
    endSession();
    onSignedOut?.();
  });

  function endSession() {
    session++;
    accessToken = null;
  }

  async function send(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
    const headers = new Headers(init.headers);
    if (init.body !== undefined && !(init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (auth && accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await fetch(`${baseUrl}${path}`, { ...init, headers, signal });
    } catch (error) {
      if (timeout.aborted) throw new ApiError(0, 'timeout');
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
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

  /** Installs the token only if no sign-in or sign-out happened since `started`. */
  async function signIn(response: Promise<Response>, started: number): Promise<User | null> {
    const { access_token, user } = await read<TokenOut>(await response);
    if (started !== session) return null;
    accessToken = access_token;
    return user;
  }

  async function startSession(response: Promise<Response>): Promise<User> {
    const started = ++session;
    accessToken = null;
    return (await signIn(response, started))!;
  }

  /**
   * One refresh at a time (all 401s in this tab wait for the same one; other tabs wait for
   * the lock). null: the cookie holds no session. Throws on a network or server failure,
   * which says nothing about the session, so nothing is cleared then.
   */
  function refresh(): Promise<User | null> {
    if (refreshing?.session === session) return refreshing.promise;
    const started = session;
    const promise: Promise<User | null> = acrossTabs(() =>
      signIn(cookieCall('/auth/refresh'), started),
    )
      .catch((error: unknown) => {
        if (!isRejection(error)) throw error;
        if (started === session) accessToken = null;
        return null;
      })
      .finally(() => {
        if (refreshing?.promise === promise) refreshing = null;
      });
    refreshing = { session: started, promise };
    return promise;
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const started = session;
    const sentWith = accessToken;
    let response = await send(path, init);
    if (response.status === 401) {
      // Someone else signed in or out meanwhile: this request belongs to a session that is over.
      if (started !== session) throw new ApiError(401, 'session_changed');
      // Another request may have refreshed already while this one was in flight.
      const renewed = accessToken !== sentWith || (await refresh()) !== null;
      if (started !== session) throw new ApiError(401, 'session_changed');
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
    delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'PUT',
        ...(body === undefined
          ? {}
          : { body: body instanceof FormData ? body : JSON.stringify(body) }),
      }),
    patch: <T>(path: string, body: unknown) =>
      request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'POST',
        body: body instanceof FormData ? body : JSON.stringify(body),
      }),

    login: (credentials: { email: string; password: string }) =>
      startSession(cookieCall('/auth/login', credentials)),
    register: (data: { email: string; password: string; display_name: string }) =>
      startSession(cookieCall('/auth/register', data)),
    /**
     * Start-up: is there a session in the cookie? null: no (401/403). Throws ApiError when
     * the server could not answer (offline, asleep, 5xx): that says nothing about the
     * session, so the cookie is left alone and the app may carry on offline.
     */
    restore: () => refresh(),
    /**
     * Ends the session on the server first: if that cannot be reached, it throws and nothing
     * changes, because the refresh cookie would otherwise sign the user back in on reload.
     */
    async logout(): Promise<void> {
      await read<void>(await cookieCall('/auth/logout'));
      endSession();
      tabs?.postMessage('signed-out');
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
