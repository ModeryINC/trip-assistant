<script setup lang="ts">
import type { Component } from 'vue';

import BaseIcon from './BaseIcon.vue';

/**
 * Two-state icon (plus → check, sun → moon, cloud-off → cloud): the outgoing shape
 * turns away and shrinks while the new one springs in. The owner carries the state
 * (aria-pressed / aria-expanded / its label); the icon itself is decorative.
 */
const {
  from,
  to,
  active,
  size = 24,
} = defineProps<{
  from: Component;
  to: Component;
  active: boolean;
  size?: 16 | 20 | 24;
}>();
</script>

<template>
  <span class="morph" :data-state="active ? 'to' : 'from'" aria-hidden="true">
    <BaseIcon class="morph__from" :icon="from" :size="size" />
    <BaseIcon class="morph__to" :icon="to" :size="size" />
  </span>
</template>

<style scoped>
.morph {
  display: inline-grid;
  flex: none;

  & > * {
    grid-area: 1 / 1;
    transition:
      rotate var(--duration-spring-subtle) var(--ease-spring-subtle),
      scale var(--duration-spring-subtle) var(--ease-spring-subtle),
      opacity var(--duration-fade) var(--ease-exit);
  }

  &[data-state='from'] .morph__to,
  &[data-state='to'] .morph__from {
    opacity: 0;
    scale: 0.5;
  }

  &[data-state='from'] .morph__to {
    rotate: -90deg;
  }

  &[data-state='to'] .morph__from {
    rotate: 90deg;
  }
}
</style>
