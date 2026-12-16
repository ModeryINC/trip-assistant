<script setup lang="ts">
import ToastRegion from '@/components/ui/ToastRegion.vue';
</script>

<template>
  <a class="skip-link visually-hidden" href="#main">{{ $t('app.skipToContent') }}</a>
  <main id="main" class="mx-auto grid max-w-(--content-max) gap-6 px-4 py-12" tabindex="-1">
    <RouterView />
  </main>
  <ToastRegion />
</template>
