<script setup lang="ts">
import { computed } from 'vue';

import type { TrackPoint } from '@/services/gpx/measure';
import { projectRoute, ROUTE_HEIGHT, ROUTE_WIDTH } from '@/services/report/html';

/**
 * The trip's route as a sketch on paper: GPX lines drawn in with a spring (peak-end: the
 * high point of "trip finished"), then the places popping in. No map tiles: it works offline.
 */
const { routes, places, label } = defineProps<{
  routes: TrackPoint[][];
  places: { lat: number; lng: number }[];
  label: string;
}>();

const picture = computed(() => projectRoute(routes, places));
</script>

<template>
  <svg
    v-if="picture"
    class="sketch"
    :viewBox="`0 0 ${ROUTE_WIDTH} ${ROUTE_HEIGHT}`"
    role="img"
    :aria-label="label"
  >
    <polyline
      v-for="(points, i) in picture.lines"
      :key="i"
      class="sketch__line"
      :points="points"
      pathLength="1"
    />
    <circle
      v-for="(dot, i) in picture.dots"
      :key="i"
      class="sketch__dot"
      :cx="dot.cx"
      :cy="dot.cy"
      r="8"
      :style="{ '--i': i }"
    />
  </svg>
</template>

<style scoped>
.sketch {
  display: block;
  inline-size: 100%;
  block-size: auto;
  background: var(--color-surface);
  border-radius: var(--radius-lg);
}

.sketch__line {
  fill: none;
  stroke: var(--color-route);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.sketch__dot {
  fill: var(--color-accent);
  stroke: var(--color-surface);
  stroke-width: 2;
  transform-box: fill-box;
  transform-origin: center;
}

@media (prefers-reduced-motion: no-preference) {
  .sketch__line {
    stroke-dasharray: 1;
    animation: draw calc(var(--duration-spring) * 3) var(--ease-spring) both;
  }

  .sketch__dot {
    animation: pop var(--duration-spring) var(--ease-spring) both;
    animation-delay: calc(var(--duration-spring) * 2 + var(--i) * var(--duration-press));
  }
}

@keyframes draw {
  from {
    stroke-dashoffset: 1;
  }

  to {
    stroke-dashoffset: 0;
  }
}

@keyframes pop {
  from {
    scale: 0;
  }

  to {
    scale: 1;
  }
}
</style>
