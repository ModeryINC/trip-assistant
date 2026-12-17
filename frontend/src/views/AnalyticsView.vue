<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

import BarList from '@/components/analytics/BarList.vue';
import ColumnChart from '@/components/analytics/ColumnChart.vue';
import EmptyState from '@/components/EmptyState.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import { useUnits } from '@/composables/useUnits';
import { TOP_TRIPS } from '@/services/analytics/summarize';
import { useAnalytics } from '@/stores/analytics';

/**
 * Analytics (14.1): the account's trips in numbers, entries month by month, and distance
 * by trip. Own SVG and HTML charts (dataviz skill), each with a table holding every value.
 */
const { t, n, locale } = useI18n();
const analytics = useAnalytics();
const units = useUnits();
onMounted(() => void analytics.open());

const summary = computed(() => analytics.summary);

const tiles = computed(() => {
  const totals = summary.value?.totals;
  if (!totals) return [];
  return [
    { key: 'trips', value: n(totals.trips) },
    { key: 'entries', value: n(totals.entries) },
    { key: 'days', value: n(totals.days) },
    { key: 'photos', value: n(totals.photos) },
    { key: 'distance', value: units.distance(totals.distance_m) },
    { key: 'climb', value: units.height(totals.climb_m) },
  ];
});

const monthDate = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y!, m! - 1, 1);
};
const months = computed(() => {
  const short = new Intl.DateTimeFormat(locale.value, { month: 'short' });
  const long = new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' });
  return (summary.value?.months ?? []).map(({ month, entries }) => ({
    key: month,
    label: short.format(monthDate(month)),
    long: long.format(monthDate(month)),
    value: entries,
  }));
});
const entriesText = (value: number) => t('analytics.entriesValue', { n: n(value) });

const trips = computed(() =>
  (summary.value?.trips ?? []).map((trip) => ({
    key: trip.client_id,
    name: trip.title,
    value: trip.distance_m,
    text: units.distance(trip.distance_m),
    climb: units.height(trip.climb_m),
    to: `/trips/${trip.client_id}`,
  })),
);
const topTrips = computed(() => trips.value.slice(0, TOP_TRIPS));
</script>

<template>
  <div class="analytics">
    <header class="analytics__header">
      <h1>{{ t('analytics.title') }}</h1>
      <p class="analytics__lead">{{ t('analytics.lead') }}</p>
    </header>

    <div v-if="!analytics.loaded" class="analytics__loading" role="status">
      <span class="visually-hidden">{{ t('analytics.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>

    <EmptyState v-else-if="!summary?.totals.trips" :title="t('analytics.emptyTitle')">
      {{ t('analytics.emptyText') }}
      <template #actions>
        <BaseButton variant="secondary" to="/trips/new">{{ t('trips.newTitle') }}</BaseButton>
      </template>
    </EmptyState>

    <template v-else>
      <dl class="analytics__tiles">
        <div v-for="tile in tiles" :key="tile.key" class="analytics__tile">
          <dt>{{ t(`analytics.tiles.${tile.key}`) }}</dt>
          <dd>{{ tile.value }}</dd>
        </div>
      </dl>

      <section class="analytics__card" aria-labelledby="activity">
        <h2 id="activity">{{ t('analytics.activity') }}</h2>
        <p class="analytics__sub">{{ t('analytics.activitySub') }}</p>
        <ColumnChart
          :items="months"
          :label="t('analytics.activityChart')"
          :value-text="entriesText"
        />
        <details class="analytics__table">
          <summary>{{ t('analytics.showTable') }}</summary>
          <table>
            <caption class="visually-hidden">
              {{
                t('analytics.activitySub')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ t('analytics.month') }}</th>
                <th scope="col">{{ t('analytics.tiles.entries') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="month in months" :key="month.key">
                <th scope="row">{{ month.long }}</th>
                <td>{{ n(month.value) }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </section>

      <section class="analytics__card" aria-labelledby="distance">
        <h2 id="distance">{{ t('analytics.distance') }}</h2>
        <template v-if="trips.length">
          <p class="analytics__sub">
            {{
              trips.length > TOP_TRIPS
                ? t('analytics.distanceTop', { n: TOP_TRIPS })
                : t('analytics.distanceSub')
            }}
          </p>
          <BarList :items="topTrips" :label="t('analytics.distance')" />
          <details class="analytics__table">
            <summary>{{ t('analytics.showTable') }}</summary>
            <table>
              <caption class="visually-hidden">
                {{
                  t('analytics.distance')
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ t('analytics.trip') }}</th>
                  <th scope="col">{{ t('analytics.tiles.distance') }}</th>
                  <th scope="col">{{ t('analytics.tiles.climb') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="trip in trips" :key="trip.key">
                  <th scope="row">{{ trip.name }}</th>
                  <td>{{ trip.text }}</td>
                  <td>{{ trip.climb }}</td>
                </tr>
              </tbody>
            </table>
          </details>
        </template>
        <p v-else class="analytics__sub">{{ t('analytics.noDistance') }}</p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.analytics {
  display: grid;
  gap: var(--space-6);
  max-inline-size: 60rem;
  container-type: inline-size;
}

.analytics__header {
  display: grid;
  gap: var(--space-2);
}

.analytics__lead,
.analytics__sub {
  color: var(--color-muted);
}

.analytics__tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin: 0;

  @container (width >= 40rem) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @container (width >= 56rem) {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}

.analytics__tile {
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
    font-size: var(--text-2xl);
    font-weight: 600;
    line-height: var(--text-2xl--line-height);
  }
}

.analytics__card {
  display: grid;
  gap: var(--space-4);
  padding: var(--space-6);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);

  > h2 + .analytics__sub {
    margin-block-start: calc(-1 * var(--space-3));
  }
}

.analytics__table {
  summary {
    font-weight: 600;
    color: var(--color-link);
    cursor: pointer;
  }

  table {
    inline-size: 100%;
    margin-block-start: var(--space-3);
    font-variant-numeric: tabular-nums;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-2) var(--space-3);
    text-align: start;
    border-block-end: 1px solid var(--color-hairline);
  }

  td {
    text-align: end;
  }

  thead th:not(:first-child) {
    text-align: end;
  }
}
</style>
