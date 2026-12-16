<script setup lang="ts">
import { ChevronDown } from '@lucide/vue';

import BaseIcon from './BaseIcon.vue';

/** Native select (keeps the platform picker on phones) with the house border and a chevron. */
defineOptions({ inheritAttrs: false });
const model = defineModel<string>({ default: '' });
</script>

<template>
  <span class="select">
    <select v-model="model" class="control control--select" v-bind="$attrs">
      <slot />
    </select>
    <BaseIcon class="select__chevron" :icon="ChevronDown" :size="20" />
  </span>
</template>

<style scoped>
.select {
  position: relative;
  display: grid;
}

.select__chevron {
  position: absolute;
  inset-block-start: 50%;
  inset-inline-end: var(--space-3);
  pointer-events: none;
  translate: 0 -50%;
}
</style>
