<script setup lang="ts">
import { BookOpen, Download, Pencil, Plus } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import EmptyState from '@/components/EmptyState.vue';
import GpxImport from '@/components/gpx/GpxImport.vue';
import TripShare from '@/components/community/TripShare.vue';
import TripTracks from '@/components/gpx/TripTracks.vue';
import PlacesMap from '@/components/map/PlacesMap.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import { download } from '@/services/download';
import { useEntries, type EntryView } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import type { Place } from '@/stores/places';
import { useTracks } from '@/stores/tracks';
import { localDate, tripDays, useTrips } from '@/stores/trips';

/**
 * One trip: its header, the timeline of entries grouped by day (oldest first, the way the
 * trip went) and its map: beside the timeline on wide screens, above it (lower) on phones. “Add entry” is the view's main action: copper here on wide screens, and
 * the bar's “+” takes the accent on phones (meta.entryAccent).
 */
const { id } = defineProps<{ id: string }>();
const { t } = useI18n();
const trips = useTrips();
const entries = useEntries();
const tracks = useTracks();
const sheet = useEntrySheet();
const { tripDates, dayName, time, weather } = useTripFormat();

const trip = computed(() => trips.byId(id));
const missing = computed(() => trips.loaded && !trip.value);

// A shared trip's link: asked for once the trip is on the server and the link is missing.
watch(
  () => [trip.value?.id, trip.value?.visibility, trip.value?.share_token] as const,
  ([serverId, visibility, token]) =>
    serverId && visibility !== 'private' && !token && void trips.fetchShareLink(id),
  { immediate: true },
);

watch(
  () => id,
  (tripId) => void Promise.all([entries.open(tripId), tracks.open(tripId)]),
  { immediate: true },
);

/** Entries by the device's local day; days numbered from the trip's start when it has one. */
const days = computed(() => {
  const groups = new Map<string, EntryView[]>();
  for (const entry of entries.entries) {
    const key = localDate(new Date(entry.taken_at));
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const start = trip.value?.start_date;
  return [...groups].map(([date, list]) => {
    const [y, m, d] = date.split('-').map(Number);
    const n = start ? tripDays({ start_date: start, end_date: date, status: 'finished' }, date) : 0;
    return { date, label: dayName(new Date(y!, m! - 1, d)), n, entries: list };
  });
});

/** The placed entries, for the map. */
const places = computed<Place[]>(() =>
  entries.entries
    .filter((entry) => entry.lat !== null && entry.lng !== null)
    .map((entry) => ({
      id: entry.client_id,
      tripId: id,
      tripTitle: trip.value?.title ?? '',
      lat: entry.lat!,
      lng: entry.lng!,
      label: entry.title,
      takenAt: entry.taken_at,
      accuracy: entry.accuracy,
      altitude: entry.altitude,
      photo: entry.photos[0] ?? null,
    })),
);
const selected = ref<string | null>(null);

/** GPX routes for the map, and the elevation profile's place on one. */
const routes = computed(() =>
  tracks.tracks.map((track) => ({ id: track.client_id, points: track.points })),
);
const cursor = ref<{ lat: number; lng: number } | null>(null);
const side = computed(() => places.value.length > 0 || routes.value.length > 0);

/** The trip as a GPX file: its tracks and placed entries (built here, works offline). */
async function exportGpx() {
  const { writeGpx } = await import('@/services/gpx/write');
  const name = trip.value?.title ?? 'trip';
  const text = writeGpx({ name, tracks: tracks.tracks, waypoints: entries.entries });
  download(text, 'application/gpx+xml', name, 'gpx');
}

const add = () => sheet.start({ tripId: id });
const thumbs = (entry: EntryView) => entry.photos.slice(0, 3);
</script>

<template>
  <EmptyState v-if="missing" :title="t('trips.notFound')" :heading-level="1">
    {{ t('trips.notFoundText') }}
    <template #actions>
      <RouterLink to="/trips">{{ t('trips.backToTrips') }}</RouterLink>
    </template>
  </EmptyState>

  <div v-else-if="trip" class="trip">
    <header class="trip__header">
      <RouterLink to="/trips" class="trip__back">{{ t('trips.backToTrips') }}</RouterLink>
      <h1>{{ trip.title }}</h1>
      <p class="trip__meta">
        {{ t(`trips.status.${trip.status}`) }}
        <template v-if="trip.status === 'active' && trip.start_date">
          · {{ t('trips.day', { n: tripDays(trip, localDate(new Date())) || 1 }) }}
        </template>
        · {{ tripDates(trip) }}
      </p>
      <p v-if="trip.description" class="trip__description">{{ trip.description }}</p>
      <div class="trip__actions">
        <BaseButton class="trip__add" variant="primary" :icon="Plus" @click="add">
          {{ t('timeline.add') }}
        </BaseButton>
        <BaseButton :to="`/trips/${trip.client_id}/edit`" variant="ghost" :icon="Pencil">
          {{ t('timeline.editTrip') }}
        </BaseButton>
        <TripShare
          v-if="trip.visibility !== 'private' && trip.share_token"
          :token="trip.share_token"
          :title="trip.title"
        />
        <BaseButton
          v-if="trip.status === 'finished'"
          :to="`/trips/${trip.client_id}/report`"
          variant="ghost"
          :icon="BookOpen"
        >
          {{ t('report.open') }}
        </BaseButton>
        <GpxImport :trip-id="trip.client_id" />
        <BaseButton v-if="side" variant="ghost" :icon="Download" @click="exportGpx">
          {{ t('gpx.export') }}
        </BaseButton>
      </div>
    </header>

    <div v-if="!entries.loaded" class="trip__loading" role="status">
      <span class="visually-hidden">{{ t('timeline.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>

    <EmptyState
      v-else-if="!entries.entries.length && !tracks.tracks.length"
      :title="t('timeline.emptyTitle')"
    >
      {{ t('timeline.emptyText') }}
      <template #actions>
        <BaseButton variant="secondary" :icon="Plus" @click="add">{{
          t('timeline.add')
        }}</BaseButton>
      </template>
    </EmptyState>

    <div v-else class="trip__body" :class="{ 'trip__body--map': side }">
      <PlacesMap
        v-if="side"
        v-model:selected="selected"
        class="trip__map"
        :places="places"
        :routes="routes"
        :cursor="cursor"
        :label="t('map.tripLabel')"
        compact
      />
      <div class="trip__timeline">
        <TripTracks v-model:cursor="cursor" />
        <section
          v-for="day in days"
          :key="day.date"
          class="trip__day"
          :aria-labelledby="`day-${day.date}`"
        >
          <h2 :id="`day-${day.date}`" class="trip__day-title">
            <template v-if="day.n">{{ t('trips.day', { n: day.n }) }} · </template>{{ day.label }}
          </h2>
          <ol class="trip__entries">
            <li v-for="entry in day.entries" :key="entry.client_id">
              <article class="trip__entry">
                <time :datetime="entry.taken_at" class="trip__time">{{
                  time(entry.taken_at)
                }}</time>
                <div class="trip__entry-body">
                  <h3 class="trip__entry-title">
                    <RouterLink
                      :to="`/trips/${trip.client_id}/entries/${entry.client_id}`"
                      class="card-link"
                    >
                      {{ entry.title }}
                    </RouterLink>
                  </h3>
                  <p v-if="entry.body" class="trip__excerpt">{{ entry.body }}</p>
                  <ul v-if="entry.photos.length" class="trip__thumbs">
                    <li v-for="photo in thumbs(entry)" :key="photo.id">
                      <img
                        :src="photo.url"
                        alt=""
                        :width="photo.width"
                        :height="photo.height"
                        loading="lazy"
                        decoding="async"
                      />
                    </li>
                    <li v-if="entry.photos.length > 3" class="trip__more-photos">
                      {{ t('timeline.morePhotos', { n: entry.photos.length - 3 }) }}
                    </li>
                  </ul>
                  <p v-if="entry.weather" class="trip__weather">{{ weather(entry.weather) }}</p>
                </div>
              </article>
            </li>
          </ol>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trip {
  display: grid;
  gap: var(--space-8);
}

.trip__header {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.trip__back {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--touch-target);
}

.trip__meta,
.trip__weather {
  color: var(--color-muted);
}

.trip__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-block-start: var(--space-2);
}

/* Phones add entries with the bar's “+” (copper there): one accent per view. */
@media (width < 64rem) {
  .trip__add {
    display: none;
  }
}

.trip__loading {
  display: grid;
}

.trip__body,
.trip__timeline {
  display: grid;
  gap: var(--space-8);
}

/* Wide screens: the timeline reads on the left, the map stays in view on the right. */
@media (width >= 64rem) {
  .trip__body--map {
    grid-template-columns: minmax(0, 1fr) minmax(0, var(--map-aside-width));
    align-items: start;
  }

  .trip__map {
    position: sticky;
    inset-block-start: var(--space-8);
    order: 1;
  }
}

.trip__day {
  display: grid;
  gap: var(--space-4);
}

.trip__day-title {
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}

/* A notebook line on the left joins the entries of one day. */
.trip__entries {
  display: grid;
  gap: var(--space-4);
  padding: 0 0 0 var(--space-4);
  margin: 0;
  list-style: none;
  border-inline-start: 2px solid var(--color-hairline);
}

/* Nested radius: thumbs 8 + padding 16 = 24. */
.trip__entry {
  --entry-pad: var(--space-4);

  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--space-4);
  padding: var(--entry-pad);
  background: var(--color-surface);
  border-radius: calc(var(--radius-md) + var(--entry-pad));
  box-shadow: var(--shadow-paper);

  &:has(.card-link:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-offset);
  }
}

.trip__time {
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.trip__entry-body {
  display: grid;
  gap: var(--space-2);
}

.trip__entry-title {
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}

/* Stretched link: the whole entry is the hit area. */
.card-link {
  color: inherit;
  text-decoration: none;

  &::after {
    position: absolute;
    inset: 0;
    content: '';
    border-radius: inherit;
  }

  &:focus-visible {
    outline: none;
  }

  @media (hover: hover) {
    &:hover {
      color: var(--color-link);
    }
  }
}

.trip__excerpt {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
}

.trip__thumbs {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  padding: 0;
  margin: 0;
  list-style: none;

  img {
    inline-size: var(--space-20);
    block-size: var(--space-20);
    object-fit: cover;
    border-radius: var(--radius-md);
  }
}

.trip__more-photos {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}
</style>
