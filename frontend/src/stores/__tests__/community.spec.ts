import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCommunity } from '../community';

function fakeApi() {
  return {
    get: vi.fn<(path: string) => Promise<never>>(async () => ({}) as never),
    put: vi.fn<(path: string, body?: unknown) => Promise<never>>(async () => ({}) as never),
    patch: vi.fn<(path: string, body?: unknown) => Promise<never>>(async () => ({}) as never),
    delete: vi.fn<(path: string) => Promise<never>>(async () => ({}) as never),
  };
}

beforeEach(() => setActivePinia(createPinia()));

describe('community store', () => {
  it('needs an api first', () => {
    expect(() => useCommunity().shared('t')).toThrow(/use\(api\)/);
  });

  it('asks for shared trips, Discover pages and profiles with safe paths', async () => {
    const api = fakeApi();
    const community = useCommunity();
    community.use(api);

    await community.shared('a/b c');
    await community.discover();
    await community.discover(24, 6);
    await community.profile('u/1');

    expect(api.get.mock.calls.map(([path]) => path)).toEqual([
      '/shared/a%2Fb%20c',
      '/discover?limit=12&offset=0',
      '/discover?limit=6&offset=24',
      '/users/u%2F1',
    ]);
  });

  it('likes with PUT and takes a like back with DELETE', async () => {
    const api = fakeApi();
    const community = useCommunity();
    community.use(api);

    await community.like('tok', true);
    await community.like('tok', false);

    expect(api.put).toHaveBeenCalledWith('/shared/tok/like');
    expect(api.delete).toHaveBeenCalledWith('/shared/tok/like');
  });

  it('changes the profile and the avatar, named by its type', async () => {
    const api = fakeApi();
    const community = useCommunity();
    community.use(api);

    await community.updateMe({ bio: null });
    await community.setAvatar(new Blob(['x'], { type: 'image/jpeg' }));
    await community.setAvatar(new Blob(['x'], { type: 'image/webp' }));
    await community.removeAvatar();

    expect(api.patch).toHaveBeenCalledWith('/me', { bio: null });
    const names = api.put.mock.calls.map(
      ([, form]) => ((form as FormData).get('file') as File).name,
    );
    expect(names).toEqual(['avatar.jpg', 'avatar.webp']);
    expect(api.delete).toHaveBeenCalledWith('/me/avatar');
  });
});
