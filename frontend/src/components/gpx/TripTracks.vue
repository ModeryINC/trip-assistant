<script setup lang="ts">
import { Trash2 } from '@lucide/vue';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseDialog from '@/components/BaseDialog.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSelect from '@/components/ui/BaseSelect.vue';
import FormField from '@/components/ui/FormField.vue';
import IconButton from '@/components/ui/IconButton.vue';
import type { LocalTrack } from '@/services/db';
import { useToasts } from '@/stores/toasts';
import { useTracks } from '@/stores/tracks';

/**
 * A trip's GPX tracks: each with its distance and climb, a way to delete it, and the
 * elevation profile of one (chosen when there are several). The profile's place goes out
 * as `cursor`, for the map.
 */
const cursor = defineModel<{ lat: number; lng: number } | null>('cursor', { default: null });
const { t, locale } = useI18n();
const tracks = useTracks();
const toasts = useToasts();
const ElevationProfile = defineAsyncComponent(() => import('./ElevationProfile.vue'));

const chosen = ref('');
const shown = computed<LocalTrack | undefined>(
  () => tracks.tracks.find((track) => track.client_id === chosen.value) ?? tracks.tracks[0],
);
const index = ref<number | null>(null);
watch(
  () => shown.value?.client_id,
  () => (index.value = null),
);
watch([index, shown], ([i, track]) => {
  const point = i === null ? undefined : track?.points[i];
  cursor.value = point ? { lat: point[0], lng: point[1] } : null;
});

const km = (m: number) =>
  new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(m / 1000);
const meta = (track: LocalTrack) =>
  [
    `${km(track.distance_m)} km`,
    track.elevation_gain_m === null ? null : `↑ ${Math.round(track.elevation_gain_m)} m`,
    track.elevation_loss_m === null ? null : `↓ ${Math.round(track.elevation_loss_m)} m`,
  ].filter((part): part is string => part !== null);

const removing = ref<LocalTrack | null>(null);
const confirmOpen = computed({
  get: () => removing.value !== null,
  set: (open) => !open && (removing.value = null),
});
async function onConfirm(answer: string) {
  const track = removing.value;
  removing.value = null;
  if (answer !== 'delete' || !track) return;
  try {
    await tracks.remove(track.client_id);
    toasts.show(t('gpx.deleted'), { tone: 'success' });
  } catch {
    toasts.show(t('trips.actionFailed'), { tone: 'error' });
  }
}
</script>

<template>
  <section v-if="tracks.tracks.length" class="tracks" aria-labelledby="tracks-title">
    <h2 id="tracks-title" class="tracks__title">{{ t('gpx.title') }}</h2>
    <ul class="tracks__list">
      <li v-for="track in tracks.tracks" :key="track.client_id" class="tracks__item">
        <div>
          <h3 class="tracks__name">{{ track.name }}</h3>
          <p class="tracks__meta">
            <span v-for="part in meta(track)" :key="part">{{ part }}</span>
          </p>
        </div>
        <IconButton
          :label="t('gpx.delete', { name: track.name })"
          :icon="Trash2"
          variant="ghost"
          @click="removing = track"
        />
      </li>
    </ul>

    <FormField v-if="tracks.tracks.length > 1" v-slot="field" :label="t('gpx.profileOf')">
      <BaseSelect v-bind="field" v-model="chosen" name="track">
        <option v-for="track in tracks.tracks" :key="track.client_id" :value="track.client_id">
          {{ track.name }}
        </option>
      </BaseSelect>
    </FormField>
    <ElevationProfile
      v-if="shown"
      :key="shown.client_id"
      v-model:index="index"
      :points="shown.points"
      :name="shown.name"
    />

    <BaseDialog
      v-model:open="confirmOpen"
      :title="t('gpx.confirmDelete', { name: removing?.name ?? '' })"
      :dismissible="false"
      @close="onConfirm"
    >
      <p>{{ t('gpx.confirmDeleteText') }}</p>
      <template #actions>
        <!-- the safe answer takes focus in a destructive confirmation -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-autofocus -->
        <BaseButton type="submit" value="cancel" autofocus>{{ t('trips.cancel') }}</BaseButton>
        <BaseButton type="submit" value="delete" variant="danger">
          {{ t('gpx.deleteConfirm') }}
        </BaseButton>
      </template>
    </BaseDialog>
  </section>
</template>

<style scoped>
.tracks {
  display: grid;
  gap: var(--space-4);
}

.tracks__title {
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}

.tracks__list {
  display: grid;
  gap: var(--space-2);
  padding: 0;
  list-style: none;
}

.tracks__item {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: space-between;
}

.tracks__name {
  font-size: var(--text-md);
  line-height: var(--text-md--line-height);
}

.tracks__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  color: var(--color-muted);
}
</style>
