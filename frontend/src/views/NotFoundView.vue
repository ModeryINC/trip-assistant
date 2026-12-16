<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue';
</script>

<template>
  <h1>{{ $t('notFound.title') }}</h1>
  <EmptyState :title="$t('notFound.text')">
    <template #actions>
      <RouterLink to="/trips">{{ $t('notFound.back') }}</RouterLink>
    </template>
  </EmptyState>
</template>
