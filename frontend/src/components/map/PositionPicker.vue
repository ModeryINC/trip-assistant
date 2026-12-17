<script setup lang="ts">
import { onMounted, ref, shallowRef, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';

import BaseDialog from '@/components/BaseDialog.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseInput from '@/components/ui/BaseInput.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import FormField from '@/components/ui/FormField.vue';

type Point = { lat: number; lng: number };

/**
 * Corrects an entry's position: the map moves under a fixed crosshair (the user's choice:
 * precise on a phone, no finger over the point), and the same position can be typed as
 * coordinates, the way in for the keyboard and screen readers.
 */
const open = defineModel<boolean>('open', { default: false });
const { start } = defineProps<{ start: Point | null }>();
const emit = defineEmits<{ pick: [point: Point] }>();
const { t } = useI18n();

const TripMap = shallowRef<Component | null>(null);
const failed = ref(false);
onMounted(async () => {
  try {
    TripMap.value = (await import('./TripMap.vue')).default;
  } catch {
    failed.value = true; // the coordinates still work
  }
});

const center = ref<Point | null>(null);
const lat = ref('');
const lng = ref('');
const show = (point: Point | null) => {
  center.value = point;
  lat.value = point ? String(point.lat) : '';
  lng.value = point ? String(point.lng) : '';
};
watch(open, (isOpen) => isOpen && show(start), { immediate: true });

/** A typed coordinate, or null when it is not one (a comma works as the decimal mark). */
const parse = (text: string, limit: number) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
};
const latError = ref('');
const lngError = ref('');
function typed() {
  const a = parse(lat.value, 90);
  const b = parse(lng.value, 180);
  latError.value = lat.value && a === null ? t('pick.latInvalid') : '';
  lngError.value = lng.value && b === null ? t('pick.lngInvalid') : '';
  if (a !== null && b !== null) center.value = { lat: a, lng: b };
}
// the map moved: the fields follow
watch(center, (point) => {
  if (!point) return;
  if (parse(lat.value, 90) !== point.lat) lat.value = String(point.lat);
  if (parse(lng.value, 180) !== point.lng) lng.value = String(point.lng);
  latError.value = lngError.value = '';
});

function close(value: string) {
  if (value === 'use' && center.value) emit('pick', center.value);
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('pick.title')" :dismissible="false" @close="close">
    <div class="picker">
      <p class="picker__hint">{{ t('pick.hint') }}</p>
      <component
        :is="TripMap"
        v-if="TripMap && open"
        v-model:center="center"
        :label="t('pick.title')"
        pick
      />
      <div v-else-if="!failed" class="picker__loading" role="status">
        <span class="visually-hidden">{{ t('map.loading') }}</span>
        <BaseSkeleton shape="block" />
      </div>
      <div class="picker__fields">
        <FormField v-slot="field" :label="t('pick.lat')" :error="latError">
          <BaseInput v-bind="field" v-model="lat" inputmode="decimal" name="lat" @input="typed" />
        </FormField>
        <FormField v-slot="field" :label="t('pick.lng')" :error="lngError">
          <BaseInput v-bind="field" v-model="lng" inputmode="decimal" name="lng" @input="typed" />
        </FormField>
      </div>
    </div>
    <template #actions>
      <BaseButton type="submit" value="cancel">{{ t('pick.cancel') }}</BaseButton>
      <BaseButton type="submit" value="use" variant="primary" :disabled="!center">
        {{ t('pick.use') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>

<style scoped>
.picker {
  display: grid;
  gap: var(--space-4);

  :deep(.map__canvas),
  .picker__loading {
    block-size: var(--map-height-compact);
  }
}

.picker__hint {
  color: var(--color-muted);
}

.picker__loading {
  display: grid;
}

.picker__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
}
</style>
