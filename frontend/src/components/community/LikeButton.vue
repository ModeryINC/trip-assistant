<script setup lang="ts">
import { Heart } from '@lucide/vue';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import BaseButton from '@/components/ui/BaseButton.vue';
import BaseIcon from '@/components/ui/BaseIcon.vue';
import { useCommunity } from '@/stores/community';
import { useSession } from '@/stores/session';
import { useToasts } from '@/stores/toasts';

/**
 * A like: shown at once (optimistic), taken back if the server says no. Guests see the
 * count and a way to sign in. The API is idempotent, so a double tap does no harm.
 */
const props = defineProps<{ token: string; likes: number; liked: boolean }>();
const { t } = useI18n();
const route = useRoute();
const session = useSession();
const community = useCommunity();
const toasts = useToasts();

const state = ref({ likes: props.likes, liked: props.liked });
watch(
  () => [props.likes, props.liked] as const,
  ([likes, liked]) => (state.value = { likes, liked }),
);

async function toggle() {
  const before = state.value;
  const liked = !before.liked;
  state.value = { liked, likes: Math.max(0, before.likes + (liked ? 1 : -1)) };
  try {
    state.value = await community.like(props.token, liked);
  } catch {
    state.value = before;
    toasts.show(t('likes.failed'), { tone: 'error' });
  }
}
</script>

<template>
  <BaseButton
    v-if="session.user"
    class="like"
    :aria-pressed="state.liked"
    :data-liked="state.liked || undefined"
    @click="toggle"
  >
    <BaseIcon :icon="Heart" :size="20" />
    {{ t('likes.button') }}
    <span class="like__count">{{ state.likes }}</span>
  </BaseButton>
  <p v-else class="like like--guest">
    <BaseIcon :icon="Heart" :size="20" />
    {{ t('likes.count', { n: state.likes }) }} ·
    <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">{{
      t('likes.signIn')
    }}</RouterLink>
  </p>
</template>

<style scoped>
.like[data-liked] :deep(svg) {
  fill: currentcolor;
}

.like__count {
  font-variant-numeric: tabular-nums;
}

.like--guest {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  color: var(--color-muted);
}
</style>
