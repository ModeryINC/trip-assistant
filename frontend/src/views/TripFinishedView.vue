<script setup lang="ts">
import { Sparkles } from '@lucide/vue';
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { useUnits } from '@/composables/useUnits';
import EmptyState from '@/components/EmptyState.vue';
import RouteSketch from '@/components/report/RouteSketch.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import { useEntries } from '@/stores/entries';
import { useTracks } from '@/stores/tracks';
import { localDate, tripDays, useTrips } from '@/stores/trips';

/**
 * "Trip finished" (peak-end, DESIGN.md): the trip in numbers and its route drawn in, then
 * the one copper action, writing the report.
 */
const { id } = defineProps<{ id: string }>();
const { t } = useI18n();
const units = useUnits();
const trips = useTrips();
const entries = useEntries();
const tracks = useTracks();
const { tripDates } = useTripFormat();

const trip = computed(() => trips.byId(id));
const missing = computed(() => trips.loaded && !trip.value);
watch(
  () => id,
  (tripId) => void Promise.all([entries.open(tripId), tracks.open(tripId)]),
  { immediate: true },
);

const places = computed(() =>
  entries.entries.flatMap(({ lat, lng }) => (lat !== null && lng !== null ? [{ lat, lng }] : [])),
);
const routes = computed(() => tracks.tracks.map((track) => track.points));

const stats = computed(() => {
  const metres = tracks.tracks.reduce((sum, track) => sum + track.distance_m, 0);
  const climb = tracks.tracks.reduce((sum, track) => sum + (track.elevation_gain_m ?? 0), 0);
  const days = trip.value ? tripDays(trip.value, localDate(new Date())) : 0;
  return [
    { key: 'days', value: days, show: days > 0 },
    { key: 'entries', value: entries.entries.length, show: true },
    {
      key: 'photos',
      value: entries.entries.reduce((sum, entry) => sum + entry.photos.length, 0),
      show: true,
    },
    { key: 'km', value: units.distance(metres), show: metres > 0 },
    { key: 'climb', value: units.height(climb), show: climb > 0 },
  ].filter((stat) => stat.show);
});
</script>

<template>
  <EmptyState v-if="missing" :title="t('trips.notFound')" :heading-level="1">
    {{ t('trips.notFoundText') }}
    <template #actions>
      <RouterLink to="/trips">{{ t('trips.backToTrips') }}</RouterLink>
    </template>
  </EmptyState>

  <div v-else-if="trip" class="finished">
    <header>
      <p class="finished__kicker">{{ t('finished.kicker') }}</p>
      <h1>{{ trip.title }}</h1>
      <p class="finished__dates">{{ tripDates(trip) }}</p>
    </header>

    <RouteSketch :routes="routes" :places="places" :label="t('finished.route')" />

    <dl class="finished__stats">
      <div v-for="stat in stats" :key="stat.key" class="finished__stat">
        <dt>{{ t(`finished.stats.${stat.key}`) }}</dt>
        <dd>{{ stat.value }}</dd>
      </div>
    </dl>

    <p class="finished__lead">{{ t('finished.lead') }}</p>
    <div class="finished__actions">
      <BaseButton variant="primary" :icon="Sparkles" :to="`/trips/${trip.client_id}/report`">
        {{ t('report.generate') }}
      </BaseButton>
      <BaseButton variant="ghost" :to="`/trips/${trip.client_id}`">
        {{ t('finished.back') }}
      </BaseButton>
    </div>
  </div>
</template>

<style scoped>
.finished {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--measure);
  container-type: inline-size;
}

.finished__kicker {
  font-weight: 600;
  color: var(--color-secondary);
}

.finished__dates {
  color: var(--color-muted);
}

.finished__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin: 0;

  @container (width >= 36rem) {
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  }
}

.finished__stat {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-4);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);

  dt {
    font-size: var(--text-sm);
    line-height: var(--text-sm--line-height);
    color: var(--color-muted);
  }

  dd {
    order: -1;
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    line-height: var(--text-2xl--line-height);
    font-variant-numeric: tabular-nums;
  }
}

.finished__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
</style>
