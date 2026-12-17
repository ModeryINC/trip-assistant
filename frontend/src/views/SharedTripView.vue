<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import GuestBar from '@/components/community/GuestBar.vue';
import LikeButton from '@/components/community/LikeButton.vue';
import SharedStory from '@/components/community/SharedStory.vue';
import EmptyState from '@/components/EmptyState.vue';
import ErrorState from '@/components/ErrorState.vue';
import PlacesMap from '@/components/map/PlacesMap.vue';
import PhotoGallery from '@/components/PhotoGallery.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import { ApiError } from '@/api/client';
import { useCommunity, type SharedTrip } from '@/stores/community';
import type { Place } from '@/stores/places';
import { useSession } from '@/stores/session';
import { localDate } from '@/stores/trips';

/**
 * A trip someone shared (link or public), read-only and open to guests. Places come
 * rounded to about 1 km and without GPX tracks: the owner's choice for what others see.
 */
const { token } = defineProps<{ token: string }>();
const { t } = useI18n();
const { tripDates, dayName, time } = useTripFormat();
const community = useCommunity();
const session = useSession();

const trip = ref<SharedTrip | null>(null);
const failure = ref<'missing' | 'offline' | null>(null);
const selected = ref<string | null>(null);

async function load() {
  failure.value = null;
  try {
    trip.value = await community.shared(token);
    document.title = `${trip.value.title} · Trip Assistant`;
  } catch (error) {
    failure.value = error instanceof ApiError && error.status === 404 ? 'missing' : 'offline';
  }
}
watch(() => [token, session.user?.id], load, { immediate: true });

const days = computed(() => {
  const groups = new Map<string, SharedTrip['entries']>();
  for (const entry of trip.value?.entries ?? []) {
    const key = localDate(new Date(entry.taken_at));
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].map(([date, entries]) => {
    const [y, m, d] = date.split('-').map(Number);
    return { date, label: dayName(new Date(y!, m! - 1, d)), entries };
  });
});

const places = computed<Place[]>(() =>
  (trip.value?.entries ?? []).flatMap((entry) =>
    entry.lat === null || entry.lng === null
      ? []
      : [
          {
            id: entry.id,
            tripId: token,
            tripTitle: trip.value!.title,
            lat: entry.lat,
            lng: entry.lng,
            label: entry.title,
            takenAt: entry.taken_at,
            accuracy: null,
            altitude: null,
            photo: entry.photos[0]
              ? {
                  ...entry.photos[0],
                  width: entry.photos[0].width ?? 400,
                  height: entry.photos[0].height ?? 300,
                }
              : null,
            to: `#entry-${entry.id}`,
          },
        ],
  ),
);

const gallery = (entry: SharedTrip['entries'][number]) =>
  entry.photos.map((photo) => ({
    src: photo.url,
    alt: '',
    width: photo.width ?? 400,
    height: photo.height ?? 300,
  }));
</script>

<template>
  <div class="shared">
    <GuestBar />

    <EmptyState v-if="failure === 'missing'" :title="t('shared.missingTitle')" :heading-level="1">
      {{ t('shared.missingText') }}
    </EmptyState>
    <ErrorState v-else-if="failure" :title="t('shared.offlineTitle')" @retry="load">
      {{ t('shared.offlineText') }}
    </ErrorState>
    <div v-else-if="!trip" class="shared__loading" role="status">
      <span class="visually-hidden">{{ t('shared.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>

    <template v-else>
      <header class="shared__header">
        <h1>{{ trip.title }}</h1>
        <p class="shared__meta">
          <RouterLink :to="`/u/${trip.author.id}`" class="shared__author">
            <UserAvatar
              :name="trip.author.display_name"
              :src="trip.author.avatar_url ?? undefined"
              :size="32"
              decorative
            />
            {{ trip.author.display_name }}
          </RouterLink>
          <span v-if="trip.start_date">· {{ tripDates(trip) }}</span>
        </p>
        <p v-if="trip.description" class="shared__description">{{ trip.description }}</p>
        <LikeButton :token="token" :likes="trip.likes" :liked="trip.liked" />
      </header>

      <SharedStory v-if="trip.report" :story="trip.report" />

      <div class="shared__body" :class="{ 'shared__body--map': places.length }">
        <div v-if="places.length" class="shared__map">
          <PlacesMap
            v-model:selected="selected"
            :places="places"
            :label="t('shared.mapLabel')"
            compact
          />
          <p class="shared__hint">{{ t('shared.rounded') }}</p>
        </div>
        <div class="shared__timeline">
          <p v-if="!days.length">{{ t('shared.noEntries') }}</p>
          <section
            v-for="day in days"
            :key="day.date"
            class="shared__day"
            :aria-labelledby="`day-${day.date}`"
          >
            <h2 :id="`day-${day.date}`" class="shared__day-title">{{ day.label }}</h2>
            <article
              v-for="entry in day.entries"
              :id="`entry-${entry.id}`"
              :key="entry.id"
              class="shared__entry"
              tabindex="-1"
            >
              <h3 class="shared__entry-title">{{ entry.title }}</h3>
              <time :datetime="entry.taken_at" class="shared__time">{{
                time(entry.taken_at)
              }}</time>
              <p v-if="entry.body" class="shared__text">{{ entry.body }}</p>
              <PhotoGallery
                v-if="entry.photos.length"
                :title="entry.title"
                :photos="gallery(entry)"
              />
            </article>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.shared {
  display: grid;
  gap: var(--space-8);
}

.shared__loading {
  display: grid;
}

.shared__header {
  display: grid;
  gap: var(--space-3);
  justify-items: start;
}

.shared__meta,
.shared__author {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
  color: var(--color-muted);
}

.shared__description,
.shared__text {
  max-inline-size: 65ch;
  white-space: pre-line;
}

.shared__body,
.shared__timeline,
.shared__map {
  display: grid;
  gap: var(--space-8);
}

.shared__map {
  gap: var(--space-2);
}

.shared__hint,
.shared__time {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}

@media (width >= 64rem) {
  .shared__body--map {
    grid-template-columns: minmax(0, 1fr) minmax(0, var(--map-aside-width));
    align-items: start;
  }

  .shared__map {
    position: sticky;
    inset-block-start: var(--space-8);
    order: 1;
  }
}

.shared__day {
  display: grid;
  gap: var(--space-4);
}

.shared__day-title {
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}

.shared__entry {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  scroll-margin-block-start: var(--space-8);
}

.shared__entry-title {
  font-size: var(--text-md);
  line-height: var(--text-md--line-height);
}
</style>
