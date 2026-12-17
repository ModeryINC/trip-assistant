<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { ApiError } from '@/api/client';
import GuestBar from '@/components/community/GuestBar.vue';
import TripCardItem from '@/components/community/TripCardItem.vue';
import EmptyState from '@/components/EmptyState.vue';
import ErrorState from '@/components/ErrorState.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import UserAvatar from '@/components/ui/UserAvatar.vue';
import { useCommunity, type Profile } from '@/stores/community';

/** Someone's public profile: name, about, avatar and public trips. Guests too. */
const { id } = defineProps<{ id: string }>();
const { t } = useI18n();
const community = useCommunity();
const profile = ref<Profile | null>(null);
const failure = ref<'missing' | 'offline' | null>(null);

async function load() {
  failure.value = null;
  try {
    profile.value = await community.profile(id);
    document.title = `${profile.value.display_name} · Trip Assistant`;
  } catch (error) {
    failure.value = error instanceof ApiError && error.status === 404 ? 'missing' : 'offline';
  }
}
watch(() => id, load, { immediate: true });
</script>

<template>
  <div class="user">
    <GuestBar />
    <EmptyState v-if="failure === 'missing'" :title="t('profile.missing')" :heading-level="1" />
    <ErrorState v-else-if="failure" :title="t('shared.offlineTitle')" @retry="load">
      {{ t('shared.offlineText') }}
    </ErrorState>
    <div v-else-if="!profile" role="status">
      <span class="visually-hidden">{{ t('profile.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>
    <template v-else>
      <header class="user__header">
        <UserAvatar
          :name="profile.display_name"
          :src="profile.avatar_url ?? undefined"
          :size="48"
          decorative
        />
        <div>
          <h1>{{ profile.display_name }}</h1>
          <p v-if="profile.bio" class="user__bio">{{ profile.bio }}</p>
        </div>
      </header>
      <section class="user__trips" aria-labelledby="user-trips">
        <h2 id="user-trips">{{ t('profile.publicTrips') }}</h2>
        <p v-if="!profile.trips.length">{{ t('profile.noPublicTrips') }}</p>
        <ul v-else class="user__list">
          <li v-for="trip in profile.trips" :key="trip.share_token">
            <TripCardItem :trip="trip" :author="false" />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.user,
.user__trips {
  display: grid;
  gap: var(--space-8);
}

.user__trips {
  gap: var(--space-4);
}

.user__header {
  display: flex;
  gap: var(--space-4);
  align-items: center;
}

.user__bio {
  max-inline-size: 65ch;
  color: var(--color-muted);
  white-space: pre-line;
}

.user__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
  gap: var(--space-6);
  padding: 0;
  list-style: none;
}
</style>
