<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';

import { useElementWidth } from '@/composables/useElementWidth';
import { ticks } from '@/services/analytics/summarize';

/**
 * Counts over time as columns (dataviz skill): one series, so no legend; columns at most
 * 24px with a 4px rounded top, square at the baseline; hairline grid; only the highest
 * column labelled. Hover or the arrow keys show one column's value (a slider over the
 * months for assistive technology); the table beside it has them all. Drawn at the real width, so the text never scales down on a phone.
 */
const { items, label, valueText } = defineProps<{
  items: { key: string; label: string; long: string; value: number }[];
  /** The chart's accessible name, also read before the tooltip's value. */
  label: string;
  /** "Wpisy: {n}" - how one value is said in the tooltip. */
  valueText: (value: number) => string;
}>();

const box = useTemplateRef<HTMLElement>('box');
const width = useElementWidth(box);
const HEIGHT = 200;
const AXIS = 32; // room for the y labels
const BOTTOM = 24; // room for the month labels
const TOP = 20; // room for the label over the highest column

const scale = computed(() => ticks(Math.max(...items.map((item) => item.value), 0)));
const top = computed(() => scale.value.at(-1)!);
const plot = computed(() => Math.max(0, width.value - AXIS));
const band = computed(() => plot.value / Math.max(1, items.length));
const barWidth = computed(() => Math.min(24, band.value * 0.6));
const y = (value: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - value / top.value);
const highest = computed(() => {
  const max = Math.max(...items.map((item) => item.value));
  return max > 0 ? items.findIndex((item) => item.value === max) : -1;
});
/** Every month label when there is room, else every other one. */
const every = computed(() => (band.value < 36 ? 2 : 1));

const columns = computed(() =>
  items.map((item, i) => {
    const x = AXIS + band.value * i + (band.value - barWidth.value) / 2;
    const h = HEIGHT - BOTTOM - y(item.value);
    const r = Math.min(4, h, barWidth.value / 2);
    const w = barWidth.value;
    const base = HEIGHT - BOTTOM;
    // 4px rounded top, square at the baseline
    const d =
      h <= 0
        ? ''
        : `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + w - r} Q${x + w},${base - h} ${x + w},${base - h + r} V${base} Z`;
    return { ...item, x, d, centre: x + w / 2, top: base - h };
  }),
);

const active = ref<number | null>(null);
/** What a screen reader hears for one column: "lipiec 2026: Wpisy: 5". */
const valueTextAt = (i: number) => {
  const item = items[i];
  return item ? `${item.long}: ${valueText(item.value)}` : '';
};
const shown = computed(() => (active.value === null ? null : columns.value[active.value]!));

function hover(event: PointerEvent) {
  const x = event.offsetX - AXIS;
  const i = Math.floor(x / band.value);
  active.value = x >= 0 && i < items.length ? i : null;
}
function key(event: KeyboardEvent) {
  const last = items.length - 1;
  const at = active.value ?? last;
  const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  active.value = Math.min(last, Math.max(0, next));
}
</script>

<template>
  <div
    ref="box"
    class="columns"
    tabindex="0"
    role="slider"
    :aria-label="label"
    aria-orientation="horizontal"
    :aria-valuemin="0"
    :aria-valuemax="items.length - 1"
    :aria-valuenow="active ?? items.length - 1"
    :aria-valuetext="valueTextAt(active ?? items.length - 1)"
    @pointermove="hover"
    @pointerleave="active = null"
    @focus="active = active ?? items.length - 1"
    @blur="active = null"
    @keydown="key"
  >
    <svg v-if="width" :width="width" :height="HEIGHT" aria-hidden="true">
      <g class="columns__grid">
        <template v-for="tick in scale" :key="tick">
          <line :x1="AXIS" :x2="width" :y1="y(tick)" :y2="y(tick)" />
          <text :x="AXIS - 8" :y="y(tick)" dy="0.32em" text-anchor="end">{{ tick }}</text>
        </template>
      </g>
      <g>
        <path
          v-for="(column, i) in columns"
          :key="column.key"
          class="columns__bar"
          :class="{ 'columns__bar--active': i === active }"
          :d="column.d"
        />
      </g>
      <text
        v-if="highest >= 0 && active !== highest"
        class="columns__value"
        :x="columns[highest]!.centre"
        :y="columns[highest]!.top - 6"
        text-anchor="middle"
      >
        {{ columns[highest]!.value }}
      </text>
      <g class="columns__labels">
        <text
          v-for="(column, i) in columns"
          v-show="(items.length - 1 - i) % every === 0"
          :key="column.key"
          :x="column.centre"
          :y="HEIGHT - 6"
          text-anchor="middle"
        >
          {{ column.label }}
        </text>
      </g>
    </svg>
    <p
      class="columns__tip"
      :class="{ 'columns__tip--shown': shown }"
      :style="
        shown
          ? {
              insetInlineStart: `${Math.min(Math.max(shown.centre, 72), width - 72)}px`,
              insetBlockStart: `${shown.top - 8}px`,
            }
          : undefined
      "
      aria-hidden="true"
    >
      <template v-if="shown">
        <strong>{{ valueText(shown.value) }}</strong>
        <span>{{ shown.long }}</span>
      </template>
    </p>
  </div>
</template>

<style scoped>
.columns {
  position: relative;
  min-block-size: 200px;
  border-radius: var(--radius-sm);

  &:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 4px;
  }
}

svg {
  display: block;
  overflow: visible;
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
}

.columns__grid line {
  stroke: var(--color-hairline);
  stroke-width: 1;
}

.columns__grid text,
.columns__labels text {
  fill: var(--color-muted);
}

.columns__value {
  font-weight: 600;
  fill: var(--color-text);
}

.columns__bar {
  fill: var(--color-chart);
  transition: opacity var(--duration-fade);
}

/* the hovered column stays, the others step back */
.columns:has(.columns__bar--active) .columns__bar:not(.columns__bar--active) {
  opacity: 0.55;
}

.columns__tip {
  position: absolute;
  display: grid;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3);
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  white-space: nowrap;
  pointer-events: none;
  background: var(--color-surface-2);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-paper);
  opacity: 0;
  translate: -50% -100%;

  span {
    color: var(--color-muted);
  }
}

.columns__tip--shown {
  opacity: 1;
}
</style>
