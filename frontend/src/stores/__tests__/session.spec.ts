import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { ApiClient, User } from '@/api/client';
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

beforeEach(() => setActivePinia(createPinia()));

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
