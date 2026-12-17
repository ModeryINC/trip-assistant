<script setup lang="ts">
import { useI18n } from 'vue-i18n';

import type { SharedTrip } from '@/stores/community';

/** The trip's story, once its author marked it ready: paragraphs split on blank lines. */
const { story } = defineProps<{ story: NonNullable<SharedTrip['report']> }>();
const { t } = useI18n();

const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
</script>

<template>
  <article class="story" :aria-label="t('report.title')">
    <h2 class="story__title">{{ story.title }}</h2>
    <section v-for="(section, i) in story.sections" :key="i" class="story__section">
      <h3>{{ section.heading }}</h3>
      <p v-for="(text, j) in paragraphs(section.body)" :key="j" class="story__text">{{ text }}</p>
    </section>
  </article>
</template>

<style scoped>
.story {
  display: grid;
  gap: var(--space-4);
  max-inline-size: var(--measure);
  padding: var(--space-6);
  background: var(--color-surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);
}

.story__section {
  display: grid;
  gap: var(--space-2);
}

.story__text {
  white-space: pre-line;
}
</style>
