<script setup lang="ts">
import { ArrowRight } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

import { useUnits } from '@/composables/useUnits';
import BaseButton from '@/components/ui/BaseButton.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import type { Place } from '@/stores/places';

/** One place's details: its photo, trip, time, accuracy and a way into the entry. */
const { place } = defineProps<{ place: Place }>();
const { t } = useI18n();
const units = useUnits();
const { dateTime } = useTripFormat();
</script>

<template>
  <div class="point">
    <img
      v-if="place.photo"
      class="point__photo"
      :src="place.photo.url"
      alt=""
      :width="place.photo.width"
      :height="place.photo.height"
      decoding="async"
    />
    <slot />
    <p class="point__meta">
      {{ place.tripTitle }} ·
      <time :datetime="place.takenAt">{{ dateTime(place.takenAt) }}</time>
    </p>
    <p v-if="place.accuracy !== null || place.altitude !== null" class="point__meta">
      <template v-if="place.accuracy !== null">{{
        t('map.accuracy', { m: units.height(place.accuracy) })
      }}</template>
      <template v-if="place.accuracy !== null && place.altitude !== null"> · </template>
      <template v-if="place.altitude !== null">{{
        t('map.altitude', { m: units.height(place.altitude) })
      }}</template>
    </p>
    <BaseButton
      class="point__open"
      variant="secondary"
      :icon="ArrowRight"
      :to="place.to ?? `/trips/${place.tripId}/entries/${place.id}`"
    >
      {{ t('map.openEntry') }}
    </BaseButton>
  </div>
</template>

<style scoped>
.point {
  --point-radius: var(--radius-md);

  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.point__photo {
  inline-size: 100%;
  block-size: auto;
  max-block-size: var(--map-photo-height);
  object-fit: cover;
  border-radius: var(--point-radius);
}

.point__meta {
  color: var(--color-muted);
}

.point__open {
  margin-block-start: var(--space-2);
}
</style>
