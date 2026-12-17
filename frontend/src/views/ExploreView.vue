<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

import GuestBar from '@/components/community/GuestBar.vue';
import TripCardItem from '@/components/community/TripCardItem.vue';
import EmptyState from '@/components/EmptyState.vue';
import ErrorState from '@/components/ErrorState.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import { useCommunity, type TripCard } from '@/stores/community';

/** "Odkrywaj": public trips of everyone, newest first, a page at a time. Guests too. */
const { t } = useI18n();
const community = useCommunity();
const trips = ref<TripCard[]>([]);
const total = ref<number | null>(null);
const loading = ref(false);
const failed = ref(false);

async function more() {
  loading.value = true;
  failed.value = false;
  try {
    const page = await community.discover(trips.value.length);
    trips.value = [...trips.value, ...page.items];
    total.value = page.total;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
void more();
</script>

<template>
  <div class="explore">
    <GuestBar />
    <header>
      <h1>{{ t('nav.explore') }}</h1>
      <p class="explore__lead">{{ t('explore.lead') }}</p>
    </header>

    <ErrorState v-if="failed && !trips.length" :title="t('explore.failed')" @retry="more">
      {{ t('shared.offlineText') }}
    </ErrorState>
    <div v-else-if="total === null" class="explore__loading" role="status">
      <span class="visually-hidden">{{ t('explore.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>
    <EmptyState v-else-if="!trips.length" :title="t('explore.emptyTitle')">
      {{ t('explore.emptyText') }}
    </EmptyState>

    <template v-else>
      <ul class="explore__list" :aria-label="t('explore.listLabel')">
        <li v-for="(trip, i) in trips" :key="trip.share_token">
          <TripCardItem :trip="trip" :priority="i === 0" />
        </li>
      </ul>
      <BaseButton
        v-if="trips.length < total"
        variant="secondary"
        class="explore__more"
        :loading="loading"
        @click="more"
      >
        {{ t('explore.more') }}
      </BaseButton>
      <p v-if="failed" role="alert">{{ t('explore.failed') }}</p>
    </template>
  </div>
</template>

<style scoped>
.explore {
  display: grid;
  gap: var(--space-8);
}

.explore__lead {
  color: var(--color-muted);
}

.explore__loading {
  display: grid;
}

.explore__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: var(--space-6);
  padding: 0;
  list-style: none;
}

.explore__more {
  justify-self: center;
}
</style>
