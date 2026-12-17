import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

import type { ApiClient, User } from '@/api/client';

type AuthApi = Pick<ApiClient, 'restore' | 'login' | 'register' | 'logout'>;

// The last person signed in on this device (profile only, never a token), so the app opens
// with their local data when it starts without a connection (offline-first, DESIGN.md §5).
const LAST_USER_KEY = 'ta-last-user';

function remember(user: User | null) {
  try {
    // Profile data only (no token, no signed avatar link): enough to open offline.
    if (user) {
      const { id, email, display_name } = user;
      localStorage.setItem(LAST_USER_KEY, JSON.stringify({ id, email, display_name }));
    } else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* storage blocked: no offline start */
  }
}

function recall(): User | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? 'null') as Pick<
      User,
      'id' | 'email' | 'display_name'
    > | null;
    return saved && { ...saved, bio: null, created_at: '' };
  } catch {
    return null;
  }
}

/** Who is signed in. The API client is plugged in at start-up (`use`), fakes in tests. */
export const useSession = defineStore('session', () => {
  const user = ref<User | null>(null);
  let changes = 0; // bumped by every sign-in and sign-out: a late restore answer is dropped
  const setUser = (next: User | null) => {
    changes++;
    user.value = next;
    remember(next);
  };

  /** Asks the cookie who is signed in; an answer that arrives after a sign-in/out is dropped. */
  function restore() {
    const started = changes;
    return client()
      .restore()
      .then(
        (restored) => void (started === changes && setUser(restored)),
        () => void (started === changes && (user.value = recall())), // unreachable: carry on
      );
  }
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
     * Resolves once the app may open (asked only once). The last person signed in on this
     * device opens at once with their local data, while the cookie is checked in the
     * background (a sleeping server can take a minute); if the session is gone they are
     * signed out then. With nobody remembered, it waits for the answer. When the server
     * cannot be reached, the remembered person carries on offline.
     */
    ready() {
      if (restoring) return restoring;
      const remembered = recall();
      if (!remembered) return (restoring = restore());
      user.value = remembered;
      void restore();
      return (restoring = Promise.resolve());
    },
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
    /** The profile was edited (name, bio, avatar): same person, new details. */
    updated: (next: User) => {
      user.value = next;
      remember(next);
    },
    /** The API could not refresh the session. */
    signedOut: () => setUser(null),
  };
});

export type Session = ReturnType<typeof useSession>;
