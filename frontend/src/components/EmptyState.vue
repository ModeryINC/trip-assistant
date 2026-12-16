<script setup lang="ts">
/** Nothing here yet: says why and what to do next. The compass sketch is a [PLACEHOLDER]. */
const { title, headingLevel = 2 } = defineProps<{ title: string; headingLevel?: 1 | 2 | 3 }>();
defineSlots<{ default?(): unknown; actions?(): unknown }>();
</script>

<template>
  <section class="state">
    <!-- [PLACEHOLDER] compass sketch until the illustrated set exists -->
    <svg class="state__art" viewBox="0 0 96 96" aria-hidden="true" fill="none">
      <circle
        cx="48"
        cy="48"
        r="40"
        stroke="currentColor"
        stroke-width="2"
        stroke-dasharray="2 4"
      />
      <circle cx="48" cy="48" r="30" stroke="currentColor" stroke-width="1.5" />
      <path d="M48 22 L54 48 L48 74 L42 48 Z" stroke="currentColor" stroke-width="1.5" />
      <path d="M48 22 L54 48 L42 48 Z" fill="var(--color-secondary)" />
      <path
        d="M48 12 V18 M48 78 V84 M12 48 H18 M78 48 H84"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>
    <component :is="`h${headingLevel}`" class="state__title">{{ title }}</component>
    <p v-if="$slots.default" class="state__text"><slot /></p>
    <div v-if="$slots.actions" class="state__actions"><slot name="actions" /></div>
  </section>
</template>

<style scoped>
.state {
  display: grid;
  gap: var(--space-3);
  justify-items: center;
  padding: var(--space-8) var(--space-4);
  text-align: center;
}

.state__art {
  inline-size: var(--space-24);
  block-size: var(--space-24);
  color: var(--color-muted);
}

.state__text {
  max-inline-size: 36ch;
  color: var(--color-muted);
}

.state__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: center;
  margin-block-start: var(--space-2);
}
</style>
