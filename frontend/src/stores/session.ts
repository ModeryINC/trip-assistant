import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

import type { ApiClient, User } from '@/api/client';

type AuthApi = Pick<ApiClient, 'restore' | 'login' | 'register' | 'logout'>;

// The last person signed in on this device (profile only, never a token), so the app opens
// with their local data when it starts without a connection (offline-first, DESIGN.md §5).
const LAST_USER_KEY = 'ta-last-user';

function remember(user: User | null) {
  try {
    if (user) localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* storage blocked: no offline start */
  }
}

function recall(): User | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? 'null') as User | null;
  } catch {
    return null;
  }
}

/** Who is signed in. The API client is plugged in at start-up (`use`), fakes in tests. */
export const useSession = defineStore('session', () => {
  const user = ref<User | null>(null);
  const setUser = (next: User | null) => {
    user.value = next;
    remember(next);
  };
  const api = shallowRef<AuthApi | null>(null);
  let restoring: Promise<void> | null = null;

  const client = () => {
    if (!api.value) throw new Error('useSession: call use(api) first');
    return api.value;
  };

  return {
    user,
    use: (client: AuthApi) => void (api.value = client),
    /**
     * Resolves once we know who is signed in (asked only once). When the server cannot be
     * reached, the last person signed in here carries on with their local data; the next
     * request online refreshes the token, or signs them out if the session is gone.
     */
    ready: () =>
      (restoring ??= client()
        .restore()
        .then(
          (restored) => setUser(restored),
          () => void (user.value = recall()),
        )),
    async login(credentials: Parameters<AuthApi['login']>[0]) {
      setUser(await client().login(credentials));
    },
    async register(data: Parameters<AuthApi['register']>[0]) {
      setUser(await client().register(data));
    },
    /** Throws (and stays signed in) when the server cannot be told; see ApiClient.logout. */
    async logout() {
      await client().logout();
      setUser(null);
    },
    /** The API could not refresh the session. */
    signedOut: () => setUser(null),
  };
});

export type Session = ReturnType<typeof useSession>;
