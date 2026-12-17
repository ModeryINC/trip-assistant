<script setup lang="ts">
import { X } from '@lucide/vue';
import {
  computed,
  nextTick,
  onMounted,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
  type Component,
} from 'vue';
import { useI18n } from 'vue-i18n';

import BottomSheet from '@/components/BottomSheet.vue';
import IconButton from '@/components/ui/IconButton.vue';
import BaseButton from '@/components/ui/BaseButton.vue';
import BaseSkeleton from '@/components/ui/BaseSkeleton.vue';
import { useMediaQuery } from '@/composables/useMediaQuery';
import type { Place } from '@/stores/places';
import PointCard from './PointCard.vue';

/**
 * A map of places with their details: a bottom sheet on phones, a panel over the map on
 * wide screens. Leaflet loads with the map (a dynamic import), with a loading and an error
 * state; views list the same places, so nothing is lost when the map cannot load.
 * `selected` is a v-model, so a list next to the map can open a place too.
 */
const {
  places,
  label,
  compact = false,
} = defineProps<{
  places: Place[];
  label: string;
  /** Lower on phones, for a map above other content. */
  compact?: boolean;
}>();
const selected = defineModel<string | null>('selected', { default: null });
const { t } = useI18n();
const wide = useMediaQuery('(width >= 64rem)');

const TripMap = shallowRef<Component | null>(null);
const failed = ref(false);
async function load() {
  failed.value = false;
  try {
    TripMap.value = (await import('./TripMap.vue')).default;
  } catch {
    failed.value = true;
  }
}
onMounted(load);

const map = useTemplateRef<{ focusPlace: (id: string) => void }>('map');
const panel = useTemplateRef<HTMLElement>('panel');
const place = computed(() => places.find((p) => p.id === selected.value) ?? null);
const sheetOpen = computed({
  get: () => !wide.value && !!place.value,
  set: (open) => !open && close(),
});

/** Opening on a wide screen moves focus into the panel; closing gives it back to the pin. */
async function show(id: string | null) {
  if (!id || !wide.value) return;
  await nextTick();
  panel.value?.focus();
}
async function close() {
  const id = selected.value;
  selected.value = null;
  await nextTick();
  if (id) map.value?.focusPlace(id);
}
// Escape anywhere in the panel closes it, like a dialog
watch(panel, (el, _, onCleanup) => {
  if (!el) return;
  const esc = (event: KeyboardEvent) => event.key === 'Escape' && void close();
  el.addEventListener('keydown', esc);
  onCleanup(() => el.removeEventListener('keydown', esc));
});
defineExpose({ show });
</script>

<template>
  <div class="places-map" :class="{ 'places-map--compact': compact }">
    <div v-if="failed" class="places-map__state" role="alert">
      <p>{{ t('map.failed') }}</p>
      <BaseButton variant="secondary" @click="load">{{ t('map.retry') }}</BaseButton>
    </div>
    <div v-else-if="!TripMap" class="places-map__state" role="status">
      <span class="visually-hidden">{{ t('map.loading') }}</span>
      <BaseSkeleton shape="block" />
    </div>
    <component
      :is="TripMap"
      v-else
      ref="map"
      v-model:selected="selected"
      :points="places"
      :label="label"
      @update:selected="show"
    />

    <section
      v-if="wide && place"
      ref="panel"
      class="places-map__panel"
      tabindex="-1"
      aria-labelledby="place-title"
    >
      <header class="places-map__panel-head">
        <h2 id="place-title" class="places-map__title">{{ place.label }}</h2>
        <IconButton :label="t('map.close')" :icon="X" variant="ghost" @click="close" />
      </header>
      <PointCard :place="place" />
    </section>

    <BottomSheet v-model:open="sheetOpen" :title="place?.label ?? ''">
      <PointCard v-if="place" :place="place" />
    </BottomSheet>
  </div>
</template>

<style scoped>
.places-map {
  position: relative;
}

/* Phones: lower, so what is next to the map (a timeline) still shows. */
@media (width < 64rem) {
  .places-map--compact :deep(.map__canvas),
  .places-map--compact .places-map__state {
    block-size: var(--map-height-compact);
  }
}

.places-map__state {
  display: grid;
  gap: var(--space-2);
  place-content: center;
  justify-items: center;
  block-size: var(--map-height);
  padding: var(--space-4);
  text-align: center;
  background: var(--color-surface-2);
  border-radius: var(--radius-lg);

  &[role='status'] {
    place-content: stretch;
    padding: 0;
  }
}

/* Wide screens: the details float over the map's corner, like a page clipped onto it. */
.places-map__panel {
  --panel-pad: var(--space-4);

  position: absolute;
  inset-block-start: var(--space-3);
  inset-inline-end: var(--space-3);
  z-index: 1;
  display: grid;
  gap: var(--space-2);
  inline-size: min(var(--panel-width), calc(100% - var(--space-6)));
  max-block-size: calc(100% - var(--space-6));
  padding: var(--panel-pad);
  overflow-y: auto;
  background: var(--color-surface);
  border-radius: calc(var(--radius-md) + var(--panel-pad));
  box-shadow: var(--shadow-paper);

  &:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-width);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .places-map__panel {
    animation: places-map-panel-in var(--duration-spring-subtle) var(--ease-spring-subtle) both;
  }
}

@keyframes places-map-panel-in {
  from {
    opacity: 0;
    translate: var(--space-4) 0;
  }
}

.places-map__panel-head {
  display: flex;
  gap: var(--space-2);
  align-items: start;
  justify-content: space-between;
}

.places-map__title {
  padding-block-start: var(--space-2);
  font-size: var(--text-lg);
  line-height: var(--text-lg--line-height);
}
</style>
