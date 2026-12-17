import { defineStore } from 'pinia';
import { shallowRef } from 'vue';

import type { ApiClient, User } from '@/api/client';

/** What others see of a trip (backend: routers/community.py). Places rounded to ~1 km. */
interface Author {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

export interface TripCard {
  share_token: string;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: 'active' | 'finished';
  author: Author;
  entry_count: number;
  cover_url: string | null;
  likes: number;
  updated_at: string;
}

interface SharedEntry {
  id: string;
  title: string;
  body: string | null;
  lat: number | null;
  lng: number | null;
  weather: Record<string, unknown> | null;
  tags: string[];
  taken_at: string;
  photos: { id: string; url: string; width: number | null; height: number | null }[];
}

export interface SharedTrip extends TripCard {
  liked: boolean;
  /** The AI story, once its author marked it ready (section 13). */
  report?: { title: string; sections: { heading: string; body: string }[] } | null;
  entries: SharedEntry[];
}

export interface Profile extends Author {
  bio: string | null;
  trips: TripCard[];
}

export interface Likes {
  likes: number;
  liked: boolean;
}

type CommunityApi = Pick<ApiClient, 'get' | 'put' | 'patch' | 'delete'>;

/** Shared trips, Discover, profiles and likes: always from the server (nothing offline). */
export const useCommunity = defineStore('community', () => {
  const api = shallowRef<CommunityApi | null>(null);
  const client = () => {
    if (!api.value) throw new Error('useCommunity: call use(api) first');
    return api.value;
  };
  const token = (value: string) => encodeURIComponent(value);

  return {
    use: (given: CommunityApi) => void (api.value = given),
    shared: (share: string) => client().get<SharedTrip>(`/shared/${token(share)}`),
    discover: (offset = 0, limit = 12) =>
      client().get<{ items: TripCard[]; total: number }>(
        `/discover?limit=${limit}&offset=${offset}`,
      ),
    profile: (id: string) => client().get<Profile>(`/users/${encodeURIComponent(id)}`),
    like: (share: string, liked: boolean) =>
      liked
        ? client().put<Likes>(`/shared/${token(share)}/like`)
        : client().delete<Likes>(`/shared/${token(share)}/like`),
    updateMe: (changes: { display_name?: string; bio?: string | null }) =>
      client().patch<User>('/me', changes),
    setAvatar(image: Blob) {
      const form = new FormData();
      form.append('file', image, `avatar.${image.type === 'image/jpeg' ? 'jpg' : 'webp'}`);
      return client().put<User>('/me/avatar', form);
    },
    removeAvatar: () => client().delete<void>('/me/avatar'),
  };
});
