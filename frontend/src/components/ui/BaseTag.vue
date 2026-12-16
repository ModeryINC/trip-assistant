<script setup lang="ts">
import { X } from '@lucide/vue';
import { useSlots } from 'vue';

import BaseIcon from './BaseIcon.vue';

/**
 * Plain tag (span), filter chip (button with aria-pressed, when `pressed` is bound)
 * or a tag with a remove button. Tags are small (32px); buttons inside reach 44px
 * through an invisible hit area.
 */
// `pressed = undefined`: Vue would cast an absent boolean prop to false (= a toggle).
const { pressed = undefined, removable = false } = defineProps<{
  pressed?: boolean;
  removable?: boolean;
}>();
const emit = defineEmits<{ 'update:pressed': [value: boolean]; remove: [] }>();
const slots = useSlots();

function textOf(): string {
  const nodes = slots.default?.() ?? [];
  return nodes.map((node) => (typeof node.children === 'string' ? node.children : '')).join('');
}
</script>

<template>
  <button
    v-if="pressed !== undefined"
    type="button"
    class="tag tag--toggle"
    :aria-pressed="pressed"
    @click="emit('update:pressed', !pressed)"
  >
    <slot />
  </button>
  <span v-else class="tag">
    <slot />
    <button
      v-if="removable"
      type="button"
      class="tag__remove"
      :aria-label="$t('tag.remove', { name: textOf() })"
      @click="emit('remove')"
    >
      <BaseIcon :icon="X" :size="16" />
    </button>
  </span>
</template>

<style scoped>
.tag {
  position: relative;
  display: inline-flex;
  gap: var(--space-1);
  align-items: center;
  min-block-size: var(--space-8);
  padding: var(--space-1) var(--space-3);
  font: inherit;
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-link); /* forest-700: ≥ 6:1 on the tinted chip on both paper shades */
  background: color-mix(in oklch, var(--color-secondary) 12%, transparent);
  border: 1px solid transparent;
  border-radius: var(--radius-full);
}

.tag--toggle {
  justify-content: center;
  min-inline-size: var(--touch-target-min);
  cursor: pointer;
  transition:
    scale var(--duration-spring-subtle) var(--ease-spring-subtle),
    background-color var(--duration-fade) var(--ease-exit);

  &::after {
    position: absolute;
    inset: calc((var(--space-8) - var(--touch-target-min)) / 2) 0;
    content: '';
  }

  &:active {
    scale: var(--press-scale);
    transition-duration: var(--duration-press);
  }

  /* Off: outlined, so a filter does not look like a plain tag; on: filled forest. */
  &[aria-pressed='false'] {
    background: transparent;
    border-color: var(--color-secondary);
  }

  &[aria-pressed='true'] {
    color: var(--color-on-secondary);
    background: var(--color-secondary);
  }
}

.tag__remove {
  position: relative;
  display: inline-grid;
  place-items: center;
  padding: 0;
  margin-inline-end: calc(-1 * var(--space-2));
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 0; /* the icon fills the button: rounding would clip its box (nested-radius rule) */

  &::after {
    position: absolute;
    inset: calc((var(--space-4) - var(--touch-target-min)) / 2);
    content: '';
  }
}
</style>
