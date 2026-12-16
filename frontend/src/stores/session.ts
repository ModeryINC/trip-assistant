import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';

import type { ApiClient, User } from '@/api/client';

type AuthApi = Pick<ApiClient, 'restore' | 'login' | 'register' | 'logout'>;

/** Who is signed in. The API client is plugged in at start-up (`use`), fakes in tests. */
export const useSession = defineStore('session', () => {
  const user = ref<User | null>(null);
  const api = shallowRef<AuthApi | null>(null);
  let restoring: Promise<void> | null = null;

  const client = () => {
    if (!api.value) throw new Error('useSession: call use(api) first');
    return api.value;
  };

  return {
    user,
    use: (client: AuthApi) => void (api.value = client),
    /** Resolves once we know whether the refresh cookie holds a session (asked only once). */
    ready: () =>
      (restoring ??= client()
        .restore()
        .then((restored) => void (user.value = restored))),
    async login(credentials: Parameters<AuthApi['login']>[0]) {
      user.value = await client().login(credentials);
    },
    async register(data: Parameters<AuthApi['register']>[0]) {
      user.value = await client().register(data);
    },
    /** Throws (and stays signed in) when the server cannot be told; see ApiClient.logout. */
    async logout() {
      await client().logout();
      user.value = null;
    },
    /** The API could not refresh the session. */
    signedOut: () => void (user.value = null),
  };
});

export type Session = ReturnType<typeof useSession>;
