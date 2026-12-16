<script setup lang="ts">
import type { Component } from 'vue';
import type { RouteLocationRaw } from 'vue-router';

import BaseIcon from './BaseIcon.vue';
import BaseSpinner from './BaseSpinner.vue';

export type ButtonVariant = 'primary' | 'secondary' | 'neutral' | 'ghost' | 'danger';

/**
 * primary = the one copper action per view (Von Restorff); secondary = forest;
 * neutral = paper; ghost = text-like; danger = destructive.
 */
const {
  variant = 'neutral',
  size = 'md',
  type = 'button',
  icon,
  loading = false,
  disabled = false,
  to,
} = defineProps<{
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  type?: 'button' | 'submit' | 'reset';
  icon?: Component;
  loading?: boolean;
  disabled?: boolean;
  /** Navigates instead: rendered as a link that looks like this button. */
  to?: RouteLocationRaw;
}>();

const emit = defineEmits<{ click: [event: MouseEvent] }>();

function onClick(event: MouseEvent) {
  // Loading keeps focus and name (aria-disabled) but must not submit twice.
  if (loading) {
    event.preventDefault();
    return;
  }
  emit('click', event);
}
</script>

<template>
  <RouterLink v-if="to" class="button" :to="to" :data-variant="variant" :data-size="size">
    <BaseIcon v-if="icon" :icon="icon" :size="size === 'sm' ? 16 : 20" />
    <slot />
  </RouterLink>
  <button
    v-else
    class="button"
    :type="type"
    :data-variant="variant"
    :data-size="size"
    :disabled="disabled"
    :aria-busy="loading ? 'true' : undefined"
    :aria-disabled="loading ? 'true' : undefined"
    @click="onClick"
  >
    <BaseSpinner v-if="loading" :size="size === 'sm' ? 16 : 20" />
    <BaseIcon v-else-if="icon" :icon="icon" :size="size === 'sm' ? 16 : 20" />
    <slot />
  </button>
</template>

<style scoped>
.button {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: center;
  min-inline-size: var(--touch-target);
  min-block-size: var(--touch-target);
  padding: var(--space-3) var(--space-5);
  font: inherit;
  font-weight: 600;
  color: var(--color-text);
  text-decoration: none;
  cursor: pointer;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  transition:
    scale var(--duration-spring-subtle) var(--ease-spring-subtle),
    background-color var(--duration-fade) var(--ease-exit),
    border-color var(--duration-fade) var(--ease-exit);

  &[data-size='sm'] {
    gap: var(--space-1);
    min-inline-size: var(--touch-target-min);
    min-block-size: var(--touch-target-min);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
    line-height: var(--text-sm--line-height);
  }

  &:hover {
    background: var(--color-surface-2);
  }

  &:active:not(:disabled, [aria-disabled='true']) {
    scale: var(--press-scale);
    transition-duration: var(--duration-press);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.48;
  }

  &[aria-busy='true'] {
    cursor: progress;
  }

  &[data-variant='primary'] {
    color: var(--color-on-accent);
    background: var(--color-accent);
    border-color: transparent;

    &:hover:not(:disabled) {
      background: color-mix(in oklch, var(--color-accent) 88%, var(--color-text));
    }
  }

  &[data-variant='secondary'] {
    color: var(--color-on-secondary);
    background: var(--color-secondary);
    border-color: transparent;

    &:hover:not(:disabled) {
      background: color-mix(in oklch, var(--color-secondary) 88%, var(--color-text));
    }
  }

  &[data-variant='ghost'] {
    color: var(--color-link);
    background: transparent;
    border-color: transparent;

    &:hover:not(:disabled) {
      background: color-mix(in oklch, var(--color-secondary) 12%, transparent);
    }
  }

  &[data-variant='danger'] {
    color: var(--color-danger);
    border-color: var(--color-danger);

    &:hover:not(:disabled) {
      background: color-mix(in oklch, var(--color-danger) 10%, var(--color-surface));
    }
  }
}
</style>
