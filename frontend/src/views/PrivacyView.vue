<script setup lang="ts">
import { useI18n } from 'vue-i18n';

/**
 * Privacy policy. The facts the app itself fixes are written out; everything that needs the
 * data controller's decision is a visible [PLACEHOLDER] (DESIGN.md: content to be supplied).
 */
const { t } = useI18n();
const sections = ['controller', 'data', 'storage', 'ai', 'rights'] as const;
</script>

<template>
  <article class="privacy">
    <h1>{{ t('privacy.title') }}</h1>
    <p class="privacy__draft">{{ t('privacy.draft') }}</p>
    <section v-for="key in sections" :key="key" :aria-labelledby="`privacy-${key}`">
      <h2 :id="`privacy-${key}`">{{ t(`privacy.${key}.title`) }}</h2>
      <p>{{ t(`privacy.${key}.text`) }}</p>
    </section>
  </article>
</template>

<style scoped>
.privacy {
  display: grid;
  gap: var(--space-6);
  max-inline-size: 65ch;

  & section {
    display: grid;
    gap: var(--space-2);
  }
}

.privacy__draft {
  padding: var(--space-3) var(--space-4);
  font-weight: 600;
  background: var(--color-surface);
  border-inline-start: var(--space-1) solid var(--color-secondary);
  border-radius: var(--radius-md);
}
</style>
