<script setup lang="ts">
import { CircleCheck, Pencil, Plus, RotateCcw, Trash2 } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { useTripFormat } from '@/composables/useTripFormat';

import ActionMenu from '@/components/ActionMenu.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import ContentCard from '@/components/ContentCard.vue';
import EmptyState from '@/components/EmptyState.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import BaseTag from '@/components/ui/BaseTag.vue';
import cover from '@/assets/trip-cover.svg';
import type { LocalTrip } from '@/services/db';
import { useToasts } from '@/stores/toasts';
import { localDate, tripDays, useTrips } from '@/stores/trips';

/**
 * Trips dashboard: the trip in progress first (Zeigarnik: unfinished work is resumable),
 * then the quick stats and the list with a status filter. "New trip" is the view's one
 * copper action. A card opens the trip; its cover is the trip's first photo, else a sketch.
 */
const { t } = useI18n();
const { tripDates: dates } = useTripFormat();
const trips = useTrips();
const toasts = useToasts();
const router = useRouter();

type Filter = 'all' | LocalTrip['status'];
const filter = ref<Filter>('all');
const shown = computed(() =>
  filter.value === 'all' ? trips.trips : trips.trips.filter((trip) => trip.status === filter.value),
);
const today = localDate(new Date());

const STATS = ['trips', 'entries', 'days', 'photos'] as const;
// Decorative (alt=""): the card title names the trip.
function image(trip: LocalTrip) {
  const photo = trips.covers[trip.client_id];
  return photo
    ? { src: photo.url, alt: '', width: photo.width, height: photo.height }
    : { src: cover, alt: '', width: 400, height: 300 };
}

const menu = (trip: LocalTrip) => [
  { id: 'edit', label: t('trips.edit'), icon: Pencil },
  trip.status === 'active'
    ? { id: 'finish', label: t('trips.finish'), icon: CircleCheck }
    : { id: 'reopen', label: t('trips.reopen'), icon: RotateCcw },
  { id: 'delete', label: t('trips.delete'), icon: Trash2, danger: true },
];

const deleting = ref<LocalTrip | null>(null);
const confirmOpen = ref(false);

async function act(trip: LocalTrip, action: string) {
  if (action === 'edit') {
    await router.push(`/trips/${trip.client_id}/edit`);
    return;
  }
  if (action === 'delete') {
    deleting.value = trip;
    confirmOpen.value = true;
    return;
  }
  try {
    if (action === 'finish') {
      await trips.finish(trip.client_id);
      // peak-end: the trip's close gets its own moment, and the way to its story
      await router.push(`/trips/${trip.client_id}/finished`);
      return;
    }
    await trips.reopen(trip.client_id);
    toasts.show(t(`trips.${action}ed`, { title: trip.title }), { tone: 'success' });
  } catch {
    toasts.show(t('trips.actionFailed'), { tone: 'error' });
  }
}

async function onConfirm(answer: string) {
  const trip = deleting.value;
  if (answer !== 'delete' || !trip) return;
  try {
    await trips.remove(trip.client_id);
    toasts.show(t('trips.deleted', { title: trip.title }), { tone: 'success' });
  } catch {
    toasts.show(t('trips.actionFailed'), { tone: 'error' });
  }
}
</script>

<template>
  <div class="trips">
    <header class="trips__header">
      <h1>{{ t('nav.trips') }}</h1>
      <BaseButton v-if="trips.trips.length" to="/trips/new" variant="primary" :icon="Plus">
        {{ t('trips.newTitle') }}
      </BaseButton>
    </header>

    <div v-if="!trips.loaded" class="trips__loading" role="status">
      <span class="visually-hidden">{{ t('trips.loadingList') }}</span>
      <BaseSkeleton shape="block" />
      <BaseSkeleton shape="block" />
    </div>

    <EmptyState v-else-if="!trips.trips.length" :title="t('trips.emptyTitle')">
      {{ t('trips.emptyText') }}
      <template #actions>
        <BaseButton to="/trips/new" variant="primary" :icon="Plus">
          {{ t('trips.newTitle') }}
        </BaseButton>
      </template>
    </EmptyState>

    <template v-else>
      <section v-if="trips.active" class="trips__section" aria-labelledby="trips-current">
        <h2 id="trips-current">{{ t('trips.current') }}</h2>
        <ContentCard
          :title="trips.active.title"
          :to="`/trips/${trips.active.client_id}`"
          :image="image(trips.active)"
          priority
          :heading-level="3"
        >
          <template #meta>
            <p>
              {{ t('trips.day', { n: tripDays(trips.active, today) || 1 }) }} ·
              {{ dates(trips.active) }}
            </p>
          </template>
          <p v-if="trips.active.description" class="trips__description">
            {{ trips.active.description }}
          </p>
        </ContentCard>
      </section>

      <section class="trips__section" aria-labelledby="trips-summary">
        <h2 id="trips-summary">{{ t('trips.summary') }}</h2>
        <dl class="trips__stats">
          <div v-for="stat in STATS" :key="stat" class="trips__stat">
            <dt>{{ t(`trips.stats.${stat}`) }}</dt>
            <dd>{{ trips.stats[stat] }}</dd>
          </div>
        </dl>
      </section>

      <section class="trips__section" aria-labelledby="trips-all">
        <h2 id="trips-all">{{ t('trips.all') }}</h2>
        <div class="trips__filters" role="group" :aria-label="t('trips.filter.label')">
          <BaseTag
            v-for="option in ['all', 'active', 'finished'] as const"
            :key="option"
            :pressed="filter === option"
            @update:pressed="filter = option"
          >
            {{ t(`trips.filter.${option}`) }}
          </BaseTag>
        </div>
        <ul class="trips__list" :aria-label="t('trips.listLabel')">
          <li v-for="trip in shown" :key="trip.client_id">
            <ContentCard :title="trip.title" :to="`/trips/${trip.client_id}`" :image="image(trip)">
              <template #meta>
                <p>{{ t(`trips.status.${trip.status}`) }} · {{ dates(trip) }}</p>
              </template>
              <template #footer>
                <ActionMenu
                  :label="t('trips.more', { title: trip.title })"
                  :items="menu(trip)"
                  @select="act(trip, $event)"
                />
              </template>
            </ContentCard>
          </li>
        </ul>
        <p v-if="!shown.length" class="trips__none">{{ t('trips.noneInFilter') }}</p>
      </section>
    </template>

    <BaseDialog
      v-model:open="confirmOpen"
      :title="t('trips.confirmDelete', { title: deleting?.title ?? '' })"
      :dismissible="false"
      @close="onConfirm"
    >
      <p>{{ t('trips.confirmDeleteText') }}</p>
      <template #actions>
        <!-- the safe answer takes focus in a destructive confirmation -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
        <BaseButton type="submit" value="cancel" autofocus>{{ t('trips.cancel') }}</BaseButton>
        <BaseButton type="submit" value="delete" variant="danger">
          {{ t('trips.deleteConfirm') }}
        </BaseButton>
      </template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.trips {
  display: grid;
  gap: var(--space-8);
}

.trips__header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
  justify-content: space-between;
}

.trips__section {
  display: grid;
  gap: var(--space-4);
}

.trips__loading {
  display: grid;
  gap: var(--space-4);
}

.trips__description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
}

/* Four tiles in a row or two by two, never three and one; one column only when very narrow.
   By the section's width (container query), not the screen's: the sidebar takes room. */
.trips__section:has(> .trips__stats) {
  container-type: inline-size;
}

.trips__stats {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin: 0;

  @container (width >= 17rem) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @container (width >= 36rem) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* Nested radius: none inside, so the tile takes the card radius. */
.trips__stat {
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

.trips__filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.trips__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  gap: var(--space-4);
  padding: 0;
  margin: 0;
  list-style: none;
}

.trips__none {
  color: var(--color-muted);
}
</style>
