<script setup lang="ts">
import { Heart } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

import cover from '@/assets/trip-cover.svg';
import ContentCard from '@/components/ContentCard.vue';
import BaseIcon from '@/components/ui/BaseIcon.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import type { TripCard } from '@/stores/community';

/** A public trip in Discover or on a profile: cover, author, dates, entries and likes. */
const {
  trip,
  priority = false,
  author = true,
} = defineProps<{
  trip: TripCard;
  priority?: boolean;
  /** Off on the author's own profile, where it says nothing new. */
  author?: boolean;
}>();
const { t } = useI18n();
const { tripDates } = useTripFormat();
</script>

<template>
  <ContentCard
    :title="trip.title"
    :to="`/t/${trip.share_token}`"
    :image="
      trip.cover_url
        ? { src: trip.cover_url, alt: '', width: 400, height: 300 }
        : { src: cover, alt: '', width: 400, height: 300 }
    "
    :priority="priority"
    :heading-level="3"
  >
    <template #meta>
      <p v-if="author" class="card__author">
        <UserAvatar
          :name="trip.author.display_name"
          :src="trip.author.avatar_url ?? undefined"
          :size="32"
          decorative
        />
        {{ trip.author.display_name }}
      </p>
      <p v-if="trip.start_date">{{ tripDates(trip) }}</p>
    </template>
    <p v-if="trip.description" class="card__description">{{ trip.description }}</p>
    <template #footer>
      <p class="card__stats">
        <span>{{ t('explore.entries', { n: trip.entry_count }) }}</span>
        <span class="card__likes">
          <BaseIcon :icon="Heart" :size="16" />
          <span class="visually-hidden">{{ t('likes.count', { n: trip.likes }) }}</span>
          <span aria-hidden="true">{{ trip.likes }}</span>
        </span>
      </p>
    </template>
  </ContentCard>
</template>

<style scoped>
.card__author,
.card__likes {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
}

.card__description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
}

.card__stats {
  display: flex;
  gap: var(--space-4);
  justify-content: space-between;
  color: var(--color-muted);
}
</style>
