<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { metres, type TrackPoint } from '@/services/gpx/measure';

/**
 * A track's elevation over distance, drawn as SVG (no chart library). A native range input
 * lies over the chart: drag or click it, or use the arrow keys, Home and End; mouse hover
 * moves it too. `index` (v-model) is the point it marks, which the map shows. The figure's
 * caption reads the profile out in words.
 */
const { points, name } = defineProps<{ points: TrackPoint[]; name: string }>();
const index = defineModel<number | null>('index', { default: null });
const { t, locale } = useI18n();

const W = 600;
const H = 160;

/** Distance from the start of each point, in metres. */
const along = computed(() => {
  const out = [0];
  for (let i = 1; i < points.length; i++)
    out.push(out[i - 1]! + metres(points[i - 1]!, points[i]!));
  return out;
});
const total = computed(() => along.value.at(-1) ?? 0);
const elevations = computed(() => points.map((p) => p[2]).filter((e): e is number => e !== null));
const low = computed(() => Math.min(...elevations.value));
const high = computed(() => Math.max(...elevations.value));

const x = (i: number) => (total.value ? (along.value[i]! / total.value) * W : 0);
const y = (e: number) => H - ((e - low.value) / (high.value - low.value || 1)) * (H - 8) - 4;

/** The line over the points with an elevation; the area under it, closed to the bottom. */
const line = computed(() =>
  points
    .flatMap((p, i) => (p[2] === null ? [] : [`${x(i).toFixed(1)},${y(p[2]).toFixed(1)}`]))
    .join(' '),
);
const area = computed(() => `M0,${H} L${line.value.replaceAll(' ', ' L')} L${W},${H} Z`);

const km = (m: number) =>
  new Intl.NumberFormat(locale.value, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(m / 1000);
const whole = (m: number) => new Intl.NumberFormat(locale.value).format(Math.round(m));

/** The nearest point with an elevation (a file may lack some). */
function elevationAt(i: number) {
  for (let d = 0; d < points.length; d++) {
    const e = points[i + d]?.[2] ?? points[i - d]?.[2];
    if (e !== null && e !== undefined) return e;
  }
  return null;
}

const valueText = computed(() => {
  const i = index.value ?? 0;
  const e = elevationAt(i);
  return e === null
    ? t('gpx.at', { km: km(along.value[i]!) })
    : t('gpx.atElevation', { km: km(along.value[i]!), m: whole(e) });
});

const marker = computed(() => {
  if (index.value === null) return null;
  const e = elevationAt(index.value);
  return { x: x(index.value), y: e === null ? H : y(e) };
});

/** Hover with a mouse: the nearest point under the pointer. */
function hover(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !total.value) return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const at = ((event.clientX - box.left) / box.width) * total.value;
  let best = 0;
  for (let i = 1; i < along.value.length; i++) {
    if (Math.abs(along.value[i]! - at) < Math.abs(along.value[best]! - at)) best = i;
  }
  index.value = best;
}
</script>

<template>
  <figure class="profile" aria-labelledby="profile-caption">
    <figcaption id="profile-caption" class="profile__caption">
      <span class="profile__title">{{ t('gpx.profile', { name }) }}</span>
      <span v-if="elevations.length" class="profile__summary">
        {{ t('gpx.summary', { high: whole(high), low: whole(low), km: km(total) }) }}
      </span>
      <span v-else class="profile__summary">{{ t('gpx.noElevation') }}</span>
    </figcaption>
    <div v-if="elevations.length > 1" class="profile__chart" @pointermove="hover">
      <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" aria-hidden="true">
        <path class="profile__area" :d="area" />
        <polyline class="profile__line" :points="line" />
        <line v-if="marker" class="profile__cursor" :x1="marker.x" :x2="marker.x" :y1="0" :y2="H" />
      </svg>
      <!-- outside the stretched SVG, so the dot stays round -->
      <span
        v-if="marker"
        class="profile__dot"
        :style="{
          insetInlineStart: `${(marker.x / W) * 100}%`,
          insetBlockStart: `${(marker.y / H) * 100}%`,
        }"
      />
      <input
        v-model.number="index"
        class="profile__range"
        type="range"
        min="0"
        :max="points.length - 1"
        step="1"
        :aria-label="t('gpx.position')"
        :aria-valuetext="valueText"
      />
    </div>
  </figure>
</template>

<style scoped>
.profile {
  display: grid;
  gap: var(--space-2);
}

.profile__caption {
  display: grid;
}

.profile__title {
  font-weight: 600;
}

.profile__summary {
  color: var(--color-muted);
}

/* The range input covers the chart: its own thumb is hidden, the SVG marker shows the place. */
.profile__chart {
  position: relative;
  block-size: var(--profile-height);
  border-radius: var(--radius-md);

  &:has(.profile__range:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-width);
  }

  svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }
}

.profile__area {
  fill: color-mix(in oklch, var(--color-route) 20%, transparent);
}

.profile__line {
  fill: none;
  stroke: var(--color-route);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.profile__cursor {
  stroke: var(--color-text);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.profile__dot {
  position: absolute;
  inline-size: var(--space-3);
  block-size: var(--space-3);
  pointer-events: none;
  background: var(--color-accent);
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  translate: -50% -50%;
}

.profile__range {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  cursor: crosshair;
  opacity: 0;
}
</style>
