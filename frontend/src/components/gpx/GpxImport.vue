<script setup lang="ts">
import { Route } from '@lucide/vue';
import { ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseIcon from '@/components/ui/BaseIcon.vue';
import { useToasts } from '@/stores/toasts';
import { useTracks } from '@/stores/tracks';

/**
 * "Importuj GPX": a native file input in a label that looks like a ghost button (keyboard
 * and screen readers get the real control). The parser loads with the first file.
 */
const { tripId } = defineProps<{ tripId: string }>();
const { t } = useI18n();
const tracks = useTracks();
const toasts = useToasts();
const error = ref<string | null>(null);
const busy = ref(false);
const inputId = useId();

const MAX_BYTES = 20 * 1024 * 1024;

async function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = ''; // the same file can be picked again
  if (!file) return;
  error.value = null;
  if (file.size > MAX_BYTES) return void (error.value = t('gpx.tooBig'));
  busy.value = true;
  try {
    const { GpxError, parseGpx } = await import('@/services/gpx/parse');
    let parsed;
    try {
      parsed = parseGpx(await file.text());
    } catch (cause) {
      error.value =
        cause instanceof GpxError && cause.reason === 'empty' ? t('gpx.empty') : t('gpx.invalid');
      return;
    }
    const added = await tracks.importGpx(tripId, parsed, file.name);
    toasts.show(t('gpx.imported', added), { tone: 'success' });
  } catch {
    error.value = t('gpx.failed');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="gpx-import">
    <label :for="inputId" class="gpx-import__button" :data-busy="busy || undefined">
      <BaseIcon :icon="Route" :size="20" />
      {{ t('gpx.import') }}
      <input
        :id="inputId"
        class="visually-hidden"
        type="file"
        accept=".gpx,application/gpx+xml,application/xml,text/xml"
        :disabled="busy"
        @change="pick"
      />
    </label>
    <p v-if="error" class="gpx-import__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.gpx-import {
  display: grid;
  gap: var(--space-1);
  justify-items: start;
}

/* BaseButton's ghost look, on a label (the input inside is the control). */
.gpx-import__button {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  min-block-size: var(--touch-target);
  padding: var(--space-3) var(--space-5);
  font-weight: 600;
  color: var(--color-link);
  cursor: pointer;
  border-radius: var(--radius-md);

  &:hover {
    background: color-mix(in oklch, var(--color-secondary) 12%, transparent);
  }

  &:has(input:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-width);
  }

  &[data-busy] {
    cursor: progress;
    opacity: 0.6;
  }
}

.gpx-import__error {
  color: var(--color-danger);
}
</style>
