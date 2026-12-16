<script setup lang="ts">
import type { Component } from 'vue';

/** Lucide icon in the house style (outline 1.75). Decorative unless it gets a label. */
const {
  icon,
  size = 20,
  label,
} = defineProps<{
  icon: Component;
  size?: 16 | 20 | 24;
  label?: string;
}>();
</script>

<template>
  <component
    :is="icon"
    class="base-icon"
    :size="size"
    :stroke-width="1.75"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    focusable="false"
  />
</template>

<style scoped>
.base-icon {
  flex: none;
}
</style>
