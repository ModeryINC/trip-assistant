<script setup lang="ts">
import { useRoute } from 'vue-router';

import EmptyState from '@/components/EmptyState.vue';

/** Stand-in for destinations whose section is not built yet. */
const route = useRoute();
</script>

<template>
  <h1>{{ $t(route.meta.titleKey ?? 'app.name') }}</h1>
  <EmptyState :title="$t('soon.text')" :heading-level="2" />
</template>
