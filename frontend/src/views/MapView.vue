<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import EmptyState from '@/components/EmptyState.vue';
import PlacesMap from '@/components/map/PlacesMap.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import FormField from '@/components/ui/FormField.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import { usePlaces } from '@/stores/places';

/**
 * Every placed entry of every trip on one map, with a trip filter (kept in the address, so
 * a filtered map can be shared or reloaded). The same places are listed beside the map: the
 * way in for keyboards and screen readers, and when the map cannot load.
 */
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const places = usePlaces();
const { dateTime } = useTripFormat();
void places.open();

const trip = computed({
  get: () => (typeof route.query.trip === 'string' ? route.query.trip : ''),
  set: (value) => void router.replace({ query: value ? { trip: value } : {} }),
});
const trips = computed(() => {
  const titles = new Map(places.places.map((p) => [p.tripId, p.tripTitle]));
  return [...titles].map(([id, title]) => ({ id, title }));
});
const shown = computed(() =>
  trip.value ? places.places.filter((p) => p.tripId === trip.value) : places.places,
);

const selected = ref<string | null>(null);
watch(trip, () => (selected.value = null));
const map = useTemplateRef<{ show: (id: string) => void }>('map');
function pick(id: string) {
  selected.value = id;
  map.value?.show(id);
}
</script>

<template>
  <div class="map-view">
    <header class="map-view__header">
      <h1>{{ t('nav.map') }}</h1>
      <p class="map-view__intro">{{ t('map.intro') }}</p>
      <FormField v-if="trips.length > 1" v-slot="field" :label="t('map.filter')">
        <BaseSelect v-bind="field" v-model="trip" name="trip">
          <option value="">{{ t('map.allTrips') }}</option>
          <option v-for="item in trips" :key="item.id" :value="item.id">{{ item.title }}</option>
        </BaseSelect>
      </FormField>
    </header>

    <EmptyState v-if="places.loaded && !places.places.length" :title="t('map.emptyTitle')">
      {{ t('map.emptyText') }}
    </EmptyState>

    <div v-else class="map-view__body">
      <PlacesMap ref="map" v-model:selected="selected" :places="shown" :label="t('map.label')" />
      <section class="map-view__list" aria-labelledby="places-list">
        <h2 id="places-list" class="map-view__list-title">{{ t('map.list') }}</h2>
        <ol class="map-view__places">
          <li v-for="place in shown" :key="place.id">
            <button
              type="button"
              class="map-view__place"
              :aria-current="place.id === selected || undefined"
              @click="pick(place.id)"
            >
              <span class="map-view__place-title">{{ place.label }}</span>
              <span class="visually-hidden">, </span>
              <span class="map-view__place-meta">
                {{ place.tripTitle }} · {{ dateTime(place.takenAt) }}
              </span>
            </button>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>

<style scoped>
.map-view {
  display: grid;
  gap: var(--space-6);
}

.map-view__header {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.map-view__intro {
  max-inline-size: var(--measure);
  color: var(--color-muted);
}

.map-view__body {
  display: grid;
  gap: var(--space-6);

  @media (width >= 64rem) {
    grid-template-columns: minmax(0, 1fr) var(--panel-width);
    align-items: start;
  }
}

.map-view__list {
  display: grid;
  gap: var(--space-2);

  @media (width >= 64rem) {
    max-block-size: var(--map-height);
    overflow-y: auto;
  }
}

.map-view__list-title {
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}

.map-view__places {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-1); /* room for focus rings inside the scrolling list */
}

.map-view__place {
  display: grid;
  inline-size: 100%;
  min-block-size: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  color: inherit;
  text-align: start;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: var(--radius-md);

  &:hover,
  &[aria-current] {
    background: var(--color-surface-2);
  }

  &[aria-current] .map-view__place-title {
    color: var(--color-secondary);
  }
}

.map-view__place-title {
  font-weight: 600;
}

.map-view__place-meta {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}
</style>
