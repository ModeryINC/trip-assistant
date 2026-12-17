import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { ApiError, type ApiClient, type User } from '@/api/client';
import { installAuthGuard } from '@/router/guard';
import { useSession } from '../session';

const ala: User = { id: 'u1', email: 'a@b.pl', display_name: 'Ala', bio: null, created_at: '' };

function fakeApi(restored: User | null) {
  return {
    restore: vi.fn<ApiClient['restore']>(async () => restored),
    login: vi.fn<ApiClient['login']>(async () => ala),
    register: vi.fn<ApiClient['register']>(async () => ala),
    logout: vi.fn<ApiClient['logout']>(async () => {}),
  };
}

const view = defineComponent({ template: '<p/>' });
function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/trips', component: view },
      { path: '/settings', component: view },
      { path: '/login', name: 'login', component: view, meta: { public: true, guestOnly: true } },
      { path: '/privacy', component: view, meta: { public: true } },
    ],
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
  localStorage.clear();
});

describe('session', () => {
  it('restores once, however many ask', async () => {
    const api = fakeApi(ala);
    const session = useSession();
    session.use(api);
    await Promise.all([session.ready(), session.ready()]);
    expect(api.restore).toHaveBeenCalledTimes(1);
    expect(session.user).toEqual(ala);
  });

  it('logs in and out', async () => {
    const api = fakeApi(null);
    const session = useSession();
    session.use(api);
    await session.login({ email: 'a@b.pl', password: 'x' });
    expect(session.user).toEqual(ala);
    await session.logout();
    expect(session.user).toBeNull();
    expect(api.logout).toHaveBeenCalled();
  });
});

describe('session – offline start', () => {
  const unreachable = () => {
    const api = fakeApi(null);
    api.restore.mockRejectedValue(new ApiError(0, 'network'));
    return api;
  };

  it('opens as the last signed-in person when the server cannot be reached', async () => {
    const first = useSession();
    first.use(fakeApi(null));
    await first.login({ email: 'a@b.pl', password: 'x' });

    setActivePinia(createPinia()); // the app opened again, in the field
    const session = useSession();
    session.use(unreachable());
    await session.ready();
    expect(session.user).toEqual(ala);
  });

  it('stays signed out offline when nobody signed in on this device', async () => {
    const session = useSession();
    session.use(unreachable());
    await session.ready();
    expect(session.user).toBeNull();
  });

  it('forgets the person on sign-out, or when the server ends the session', async () => {
    const session = useSession();
    session.use(fakeApi(null));
    await session.login({ email: 'a@b.pl', password: 'x' });
    await session.logout();
    setActivePinia(createPinia());
    const after = useSession();
    after.use(unreachable());
    await after.ready();
    expect(after.user).toBeNull();

    await after.login({ email: 'a@b.pl', password: 'x' });
    after.signedOut();
    setActivePinia(createPinia());
    const later = useSession();
    later.use(unreachable());
    await later.ready();
    expect(later.user).toBeNull();
  });

  it('forgets the person when the cookie holds no session any more', async () => {
    const first = useSession();
    first.use(fakeApi(null));
    await first.login({ email: 'a@b.pl', password: 'x' });
    setActivePinia(createPinia());
    const online = useSession();
    online.use(fakeApi(null)); // restore: 401 -> null
    await online.ready();
    setActivePinia(createPinia());
    const offline = useSession();
    offline.use(unreachable());
    await offline.ready();
    expect(offline.user).toBeNull();
  });
});

describe('session – quick start', () => {
  it('opens at once as the remembered person and checks the session in the background', async () => {
    const first = useSession();
    first.use(fakeApi(null));
    await first.login({ email: 'a@b.pl', password: 'x' });

    setActivePinia(createPinia());
    let answer!: (user: User | null) => void;
    const api = fakeApi(null);
    api.restore.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const session = useSession();
    session.use(api);
    await session.ready(); // does not wait for a sleeping server
    expect(session.user).toMatchObject({
      id: ala.id,
      email: ala.email,
      display_name: ala.display_name,
    });
    // profile data only on the device: no bio, no avatar link, never a token
    expect(Object.keys(JSON.parse(localStorage.getItem('ta-last-user')!))).toEqual([
      'id',
      'email',
      'display_name',
    ]);

    answer(null); // the server says the session is gone
    await vi.waitFor(() => expect(session.user).toBeNull());
  });
});

describe('session – late background answer', () => {
  it('does not sign back in someone who signed out meanwhile', async () => {
    const first = useSession();
    first.use(fakeApi(null));
    await first.login({ email: 'a@b.pl', password: 'x' });

    setActivePinia(createPinia());
    let answer!: (user: User | null) => void;
    const api = fakeApi(null);
    api.restore.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const session = useSession();
    session.use(api);
    await session.ready();
    await session.logout();
    answer(ala);
    await new Promise((r) => setTimeout(r, 0));
    expect(session.user).toBeNull();
  });
});

describe('session – failed sign-out', () => {
  it('stays signed in when the server could not be told', async () => {
    const api = fakeApi(null);
    api.logout.mockRejectedValueOnce(new Error('offline'));
    const session = useSession();
    session.use(api);
    await session.login({ email: 'a@b.pl', password: 'x' });
    await expect(session.logout()).rejects.toThrow('offline');
    expect(session.user).toEqual(ala);
  });
});

describe('auth guard', () => {
  it('sends a guest to the login page and back where they were going', async () => {
    const session = useSession();
    session.use(fakeApi(null));
    const router = makeRouter();
    installAuthGuard(router, session);

    await router.push('/settings?tab=1');
    expect(router.currentRoute.value.fullPath).toBe('/login?redirect=/settings?tab=1');

    await session.login({ email: 'a@b.pl', password: 'x' });
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/settings?tab=1'));
  });

  it('lets a guest see public pages', async () => {
    const session = useSession();
    session.use(fakeApi(null));
    const router = makeRouter();
    installAuthGuard(router, session);
    await router.push('/privacy');
    expect(router.currentRoute.value.path).toBe('/privacy');
  });

  it('keeps a signed-in user off the login page', async () => {
    const session = useSession();
    session.use(fakeApi(ala));
    const router = makeRouter();
    installAuthGuard(router, session);
    await router.push('/login');
    expect(router.currentRoute.value.path).toBe('/trips');
  });

  it('goes to the login page when the session ends on a private page', async () => {
    const session = useSession();
    session.use(fakeApi(ala));
    const router = makeRouter();
    installAuthGuard(router, session);
    await router.push('/settings');
    session.signedOut();
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'));
    expect(router.currentRoute.value.query.redirect).toBe('/settings');
  });
});
