<script setup lang="ts">
import { Pencil, Trash2 } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { useUnits } from '@/composables/useUnits';
import BaseDialog from '@/components/BaseDialog.vue';
import EmptyState from '@/components/EmptyState.vue';
import PhotoGallery from '@/components/PhotoGallery.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSpinner from '@/components/ui/BaseSpinner.vue';
import { useTripFormat } from '@/composables/useTripFormat';
import { useEntries } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import { useToasts } from '@/stores/toasts';

/**
 * One entry: its photos, note and what the field recorded (time, place, height, weather).
 * Weather comes from Open-Meteo (CC BY 4.0), credited next to it as their terms ask.
 */
const { id, entryId } = defineProps<{ id: string; entryId: string }>();
const { t } = useI18n();
const units = useUnits();
const entries = useEntries();
const sheet = useEntrySheet();
const toasts = useToasts();
const router = useRouter();
const { dateTime, weather } = useTripFormat();

watch(
  () => id,
  (tripId) => void entries.open(tripId),
  { immediate: true },
);

const entry = computed(() => entries.byId(entryId));
const missing = computed(() => entries.loaded && !entry.value);
const photos = computed(() =>
  (entry.value?.photos ?? []).map((photo, i) => ({
    src: photo.url,
    alt: t('entryView.photoAlt', { n: i + 1, title: entry.value!.title }),
    width: photo.width,
    height: photo.height,
  })),
);
const place = computed(() => {
  const e = entry.value;
  if (!e || e.lat === null || e.lng === null) return null;
  const coords = `${e.lat.toFixed(5)}, ${e.lng.toFixed(5)}`;
  return e.accuracy === null
    ? coords
    : t('entry.position', { place: coords, accuracy: units.height(e.accuracy) });
});

const confirmOpen = ref(false);

async function onConfirm(answer: string) {
  if (answer !== 'delete') return;
  try {
    await entries.remove(entryId);
    toasts.show(t('entryView.deleted'), { tone: 'success' });
    await router.push(`/trips/${id}`);
  } catch {
    toasts.show(t('trips.actionFailed'), { tone: 'error' });
  }
}
</script>

<template>
  <EmptyState v-if="missing" :title="t('entryView.notFound')" :heading-level="1">
    {{ t('trips.notFoundText') }}
    <template #actions>
      <RouterLink :to="`/trips/${id}`">{{ t('entryView.back') }}</RouterLink>
    </template>
  </EmptyState>

  <BaseSpinner v-else-if="!entry" :label="t('timeline.loading')" />

  <article v-else class="entry">
    <header class="entry__header">
      <RouterLink :to="`/trips/${id}`" class="entry__back">{{ t('entryView.back') }}</RouterLink>
      <h1>{{ entry.title }}</h1>
      <p class="entry__when">
        <time :datetime="entry.taken_at">{{ dateTime(entry.taken_at) }}</time>
      </p>
    </header>

    <PhotoGallery v-if="photos.length" :title="entry.title" :photos="photos" />

    <p v-if="entry.body" class="entry__body">{{ entry.body }}</p>

    <dl class="entry__facts">
      <div>
        <dt>{{ t('entryView.place') }}</dt>
        <dd>{{ place ?? t('entry.noPosition') }}</dd>
      </div>
      <div v-if="entry.altitude !== null">
        <dt>{{ t('entryView.altitude') }}</dt>
        <dd>{{ t('entryView.metres', { n: units.height(entry.altitude) }) }}</dd>
      </div>
      <div v-if="entry.weather">
        <dt>{{ t('entryView.weather') }}</dt>
        <dd>
          {{ weather(entry.weather) }}
          <small class="entry__credit">
            <a href="https://open-meteo.com/" rel="noopener" target="_blank">
              {{ t('weather.credit') }}
            </a>
          </small>
        </dd>
      </div>
      <div v-else-if="place">
        <dt>{{ t('entryView.weather') }}</dt>
        <dd>{{ t('entryView.weatherLater') }}</dd>
      </div>
      <div v-if="entry.tags.length">
        <dt>{{ t('entry.tagsLabel') }}</dt>
        <dd>{{ entry.tags.join(', ') }}</dd>
      </div>
    </dl>

    <div class="entry__actions">
      <BaseButton :icon="Pencil" @click="sheet.start({ tripId: id, entryId })">
        {{ t('entryView.edit') }}
      </BaseButton>
      <BaseButton :icon="Trash2" variant="danger" @click="confirmOpen = true">
        {{ t('trips.delete') }}
      </BaseButton>
    </div>

    <BaseDialog
      v-model:open="confirmOpen"
      :title="t('entryView.confirmDelete', { title: entry.title })"
      :dismissible="false"
      @close="onConfirm"
    >
      <p>{{ t('entryView.confirmDeleteText') }}</p>
      <template #actions>
        <!-- the safe answer takes focus in a destructive confirmation -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
        <BaseButton type="submit" value="cancel" autofocus>{{ t('trips.cancel') }}</BaseButton>
        <BaseButton type="submit" value="delete" variant="danger">
          {{ t('entryView.deleteConfirm') }}
        </BaseButton>
      </template>
    </BaseDialog>
  </article>
</template>

<style scoped>
.entry {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--form-width);
}

.entry__header {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.entry__back {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--touch-target);
}

.entry__when,
.entry__credit {
  color: var(--color-muted);
}

.entry__body {
  white-space: pre-wrap;
}

.entry__facts {
  display: grid;
  gap: var(--space-3);
  margin: 0;

  div {
    display: grid;
    gap: var(--space-1);
  }

  dt {
    font-size: var(--text-sm);
    line-height: var(--text-sm--line-height);
    color: var(--color-muted);
  }

  dd {
    margin: 0;
  }
}

.entry__credit {
  display: block;
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
}

.entry__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
