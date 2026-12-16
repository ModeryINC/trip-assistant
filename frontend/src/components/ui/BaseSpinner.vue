<script setup lang="ts">
/** Indeterminate progress ring; the owner carries the busy state (aria-busy or a label). */
const { size = 20, label } = defineProps<{ size?: 16 | 20 | 24; label?: string }>();
</script>

<template>
  <span
    class="spinner"
    :class="`spinner--${size}`"
    :role="label ? 'status' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>

<style scoped>
.spinner {
  display: inline-block;
  flex: none;
  border: 2px solid currentcolor;
  border-inline-end-color: transparent;
  border-radius: var(--radius-full);
  animation: spin var(--duration-spin) var(--ease-constant) infinite;

  &.spinner--16 {
    inline-size: var(--space-4);
    block-size: var(--space-4);
  }

  &.spinner--20 {
    inline-size: var(--space-5);
    block-size: var(--space-5);
  }

  &.spinner--24 {
    inline-size: var(--space-6);
    block-size: var(--space-6);
  }
}

@keyframes spin {
  to {
    rotate: 1turn;
  }
}
</style>
