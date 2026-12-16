<script setup lang="ts">
/** Loading placeholder; hidden from assistive tech (the loading container carries aria-busy). */
const { shape = 'text' } = defineProps<{ shape?: 'text' | 'block' | 'circle' }>();
</script>

<template>
  <span class="skeleton" :data-shape="shape" aria-hidden="true" />
</template>

<style scoped>
.skeleton {
  display: block;
  background:
    linear-gradient(
        90deg,
        transparent,
        color-mix(in oklch, var(--color-surface) 60%, transparent),
        transparent
      )
      0 0 / 200% 100% no-repeat,
    var(--color-surface-2);
  border-radius: var(--radius-md); /* same as the controls it stands in for */
  animation: shimmer var(--duration-shimmer) var(--ease-constant) infinite;

  &[data-shape='text'] {
    block-size: var(--text-md--line-height);
  }

  &[data-shape='block'] {
    aspect-ratio: 4 / 3;
  }

  &[data-shape='circle'] {
    inline-size: var(--space-10);
    block-size: var(--space-10);
    border-radius: var(--radius-full);
  }
}

@keyframes shimmer {
  from {
    background-position:
      100% 0,
      0 0;
  }

  to {
    background-position:
      -100% 0,
      0 0;
  }
}
</style>
