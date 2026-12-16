<script setup lang="ts">
import { computed } from 'vue';

/** Profile photo or initials; decorative when the name is already printed beside it. */
const {
  name,
  src,
  size = 40,
  decorative = false,
} = defineProps<{
  name: string;
  src?: string;
  size?: 32 | 40 | 48;
  decorative?: boolean;
}>();

const initials = computed(() =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase('pl'))
    .join(''),
);
</script>

<template>
  <img
    v-if="src"
    class="avatar"
    :class="`avatar--${size}`"
    :src="src"
    :alt="decorative ? '' : name"
    :width="size"
    :height="size"
    loading="lazy"
    decoding="async"
  />
  <span
    v-else
    class="avatar avatar--initials"
    :class="`avatar--${size}`"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : name"
    :aria-hidden="decorative ? 'true' : undefined"
    >{{ initials }}</span
  >
</template>

<style scoped>
.avatar {
  flex: none;
  object-fit: cover;
  border-radius: var(--radius-full);

  &.avatar--32 {
    inline-size: var(--space-8);
    block-size: var(--space-8);
    font-size: var(--text-xs);
  }

  &.avatar--40 {
    inline-size: var(--space-10);
    block-size: var(--space-10);
    font-size: var(--text-sm);
  }

  &.avatar--48 {
    inline-size: var(--space-12);
    block-size: var(--space-12);
    font-size: var(--text-md);
  }
}

.avatar--initials {
  display: inline-grid;
  place-items: center;
  font-weight: 600;
  color: var(--color-on-secondary);
  background: var(--color-secondary);
}
</style>
