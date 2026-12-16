<script setup lang="ts">
import AppNav from '@/components/AppNav.vue';
import ToastRegion from '@/components/ui/ToastRegion.vue';
</script>

<template>
  <a class="skip-link visually-hidden" href="#main">{{ $t('app.skipToContent') }}</a>
  <div class="app">
    <AppNav />
    <main id="main" class="app__main" tabindex="-1">
      <RouterView />
    </main>
  </div>
  <ToastRegion />
</template>

<style scoped>
/* Phone: content above the fixed bottom bar. Desktop: sidebar column + content. */
.app__main {
  display: grid;
  gap: var(--space-6);
  align-content: start;
  inline-size: 100%;
  max-inline-size: var(--content-max);
  padding: var(--space-8) var(--space-4)
    calc(var(--bottom-bar-height) + env(safe-area-inset-bottom) + var(--space-8));
  margin-inline: auto;

  &:focus {
    outline: none; /* focused programmatically after navigation, never by the user */
  }
}

@media (width >= 64rem) {
  .app {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  }

  .app__main {
    padding: var(--space-12) var(--space-8);
  }
}
</style>
