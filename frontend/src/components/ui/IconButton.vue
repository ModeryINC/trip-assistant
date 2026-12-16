<script setup lang="ts">
import type { Component } from 'vue';

import BaseButton, { type ButtonVariant } from './BaseButton.vue';
import BaseIcon from './BaseIcon.vue';

/** Square icon-only button; `label` is its accessible name, `pressed` makes it a toggle. */
const {
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  pressed = undefined, // absent boolean props would otherwise become false
} = defineProps<{
  label: string;
  icon?: Component;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  pressed?: boolean;
}>();

const emit = defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <BaseButton
    class="icon-button"
    :variant="variant"
    :size="size"
    :aria-label="label"
    :aria-pressed="pressed === undefined ? undefined : String(pressed)"
    @click="emit('click', $event)"
  >
    <slot>
      <BaseIcon v-if="icon" :icon="icon" :size="24" />
    </slot>
  </BaseButton>
</template>

<style scoped>
.icon-button {
  padding: 0;
  color: var(--color-text);
}
</style>
