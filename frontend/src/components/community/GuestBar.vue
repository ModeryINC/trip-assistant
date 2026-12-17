<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { useSession } from '@/stores/session';

/** Guests on a public page (no navigation for them): where they are, and a way in. */
const { t } = useI18n();
const route = useRoute();
const session = useSession();
</script>

<template>
  <p v-if="!session.user" class="guest">
    <span>{{ t('shared.guest') }}</span>
    <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">{{
      t('shared.signIn')
    }}</RouterLink>
    <RouterLink to="/register">{{ t('shared.join') }}</RouterLink>
  </p>
</template>

<style scoped>
.guest {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border-radius: var(--radius-md);
}
</style>
