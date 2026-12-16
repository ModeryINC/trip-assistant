<script setup lang="ts">
import { CloudAlert, RotateCw } from '@lucide/vue';

import BaseButton from './ui/BaseButton.vue';
import BaseIcon from './ui/BaseIcon.vue';

/** Something failed to load: announced (role=alert), says what to do, offers a retry. */
const { title, retrying = false } = defineProps<{ title: string; retrying?: boolean }>();
const emit = defineEmits<{ retry: [] }>();
defineSlots<{ default?(): unknown }>();
</script>

<template>
  <div class="error-state" role="alert">
    <BaseIcon class="error-state__icon" :icon="CloudAlert" :size="24" />
    <p class="error-state__title">{{ title }}</p>
    <p v-if="$slots.default" class="error-state__text"><slot /></p>
    <BaseButton :icon="RotateCw" :loading="retrying" @click="emit('retry')">
      {{ $t('common.retry') }}
    </BaseButton>
  </div>
</template>

<style scoped>
.error-state {
  display: grid;
  gap: var(--space-2);
  justify-items: center;
  padding: var(--space-8) var(--space-4);
  text-align: center;
}

.error-state__icon {
  color: var(--color-danger);
}

.error-state__title {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  line-height: var(--text-xl--line-height);
}

.error-state__text {
  max-inline-size: 36ch;
  margin-block-end: var(--space-2);
  color: var(--color-muted);
}
</style>
