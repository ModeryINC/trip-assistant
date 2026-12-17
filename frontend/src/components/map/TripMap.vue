<script setup lang="ts">
import 'leaflet/dist/leaflet.css';

import { Camera, NotebookPen } from '@lucide/vue';
import L from 'leaflet';
import { h, onBeforeUnmount, onMounted, render, useTemplateRef, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';

import type { TrackPoint } from '@/services/gpx/measure';
import { cluster, type Cluster, type MapPoint } from '@/services/map/cluster';

/**
 * Points on an OpenStreetMap map (Leaflet comes with this component, which views load
 * lazily). Pins are copper; points that would overlap on screen join into a numbered circle
 * that zooms in when pressed (a simple grid, no plugin). Pins are buttons for the keyboard
 * (Tab, Enter); views list the same points next to the map.
 *
 * GPX routes are forest lines under the pins; `cursor` marks a place on one of them (the
 * elevation profile's position).
 *
 * With `pick`, the map is a position picker instead: a fixed crosshair in the middle and the
 * map moved under it (precise on a phone: no finger over the point); `center` is v-model.
 */
const {
  points = [],
  routes = [],
  cursor = null,
  label,
  pick = false,
} = defineProps<{
  points?: MapPoint[];
  routes?: { id: string; points: TrackPoint[] }[];
  cursor?: { lat: number; lng: number } | null;
  /** The map region's accessible name. */
  label: string;
  pick?: boolean;
}>();
const selected = defineModel<string | null>('selected', { default: null });
const center = defineModel<{ lat: number; lng: number } | null>('center', { default: null });
const { t } = useI18n();

const container = useTemplateRef<HTMLElement>('container');
let map: L.Map | undefined;
let layer: L.LayerGroup | undefined;
let lines: L.LayerGroup | undefined;
let marker: L.CircleMarker | undefined;
let resizes: ResizeObserver | undefined;
/** Whether the person moved the map: until then it keeps every point in view, resized too. */
let moved = false;
/** Pins already shown: only new ones drop in, not every pin again on each zoom. */
const seen = new Set<string>();

/** Poland, until there is something to show. */
const HOME: L.LatLngTuple = [52.1, 19.4];
const MAX_ZOOM = 18;

/** Lucide's SVG as markup, for Leaflet's HTML pins (drawn once). */
function svg(icon: Component) {
  const box = document.createElement('div');
  render(h(icon, { size: 16, strokeWidth: 2.5, 'aria-hidden': 'true' }), box);
  return box.innerHTML;
}
const GLYPHS = { photo: svg(Camera), note: svg(NotebookPen) };

function icon(group: Cluster) {
  const many = group.points.length > 1;
  const kind = group.points[0]!.photo ? 'photo' : 'note';
  const fresh = seen.has(group.key) ? '' : ' data-new';
  seen.add(group.key);
  return L.divIcon({
    className: 'map-pin-anchor',
    html: many
      ? `<span class="map-cluster"${fresh}>${group.points.length}</span>`
      : `<span class="map-pin" data-kind="${kind}"${fresh}>${GLYPHS[kind]}</span>`,
    iconSize: many ? [48, 48] : [32, 40],
    iconAnchor: many ? [24, 24] : [16, 40],
  });
}

/** Marks the selected pin without drawing again, so keyboard focus stays where it is. */
function mark() {
  for (const el of container.value?.querySelectorAll<HTMLElement>('[data-place]') ?? []) {
    el.toggleAttribute('data-selected', el.dataset.place === selected.value);
  }
}

function draw() {
  if (!map || !layer) return;
  layer.clearLayers();
  const zoom = map.getZoom();
  for (const group of cluster(points, (p) => map!.project([p.lat, p.lng], zoom))) {
    const many = group.points.length > 1;
    const name = many ? t('map.cluster', { n: group.points.length }) : group.points[0]!.label;
    const marker = L.marker([group.lat, group.lng], {
      icon: icon(group),
      title: name,
      alt: name,
      keyboard: true,
      riseOnHover: true,
    });
    marker.on('click', () => {
      // one point, or several on the very same spot (nothing left to zoom): the first
      if (!many || zoom >= MAX_ZOOM) return (selected.value = group.points[0]!.id);
      moved = true;
      map!.fitBounds(L.latLngBounds(group.points.map((p) => [p.lat, p.lng])), {
        ...ROOM,
        maxZoom: MAX_ZOOM,
      });
    });
    marker.addTo(layer);
    const el = marker.getElement();
    if (!el) continue;
    el.setAttribute('role', 'button');
    // a button answers Enter and Space (default prevented: no keypress, so no second click)
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      marker.fire('click');
    });
    el.setAttribute('aria-label', name);
    if (!many) el.dataset.place = group.points[0]!.id;
  }
  mark();
}

/** Room around the points: pins stand 40px tall, the zoom buttons take the top left. */
const ROOM = {
  paddingTopLeft: [72, 64] as L.PointTuple,
  paddingBottomRight: [32, 32] as L.PointTuple,
};

/** Shows every point and route (or home when there are none). */
function fit() {
  if (!map) return;
  const all: L.LatLngTuple[] = [
    ...points.map((p): L.LatLngTuple => [p.lat, p.lng]),
    ...routes.flatMap((r) => r.points.map((p): L.LatLngTuple => [p[0], p[1]])),
  ];
  if (!all.length) return void map.setView(HOME, 6);
  map.fitBounds(L.latLngBounds(all), { ...ROOM, maxZoom: 14 });
}

function drawRoutes() {
  if (!map || !lines) return;
  lines.clearLayers();
  for (const route of routes) {
    L.polyline(
      route.points.map((p) => [p[0], p[1]]),
      { className: 'map-route', interactive: false, weight: 4 },
    ).addTo(lines);
  }
}

function moveCursor() {
  if (!map) return;
  if (!cursor) return void marker?.remove();
  marker ??= L.circleMarker([cursor.lat, cursor.lng], {
    className: 'map-cursor',
    radius: 8,
    interactive: false,
  });
  marker.setLatLng([cursor.lat, cursor.lng]).addTo(map);
}

/** Moves to a point and gives its pin the keyboard focus (when it has its own pin). */
function focusPlace(id: string) {
  container.value?.querySelector<HTMLElement>(`[data-place="${CSS.escape(id)}"]`)?.focus();
}

onMounted(() => {
  map = L.map(container.value!, {
    maxZoom: MAX_ZOOM,
    worldCopyJump: true,
    // the picker stops where the finger lets go: no glide past the spot, nor over typed numbers
    inertia: !pick,
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  map.attributionControl.setPrefix(false);
  map.zoomControl
    .getContainer()
    ?.querySelectorAll('a')
    .forEach((a) => {
      a.setAttribute(
        'aria-label',
        a.classList.contains('leaflet-control-zoom-in') ? t('map.zoomIn') : t('map.zoomOut'),
      );
      a.title = a.getAttribute('aria-label')!;
    });
  if (pick) {
    map.setView(center.value ? [center.value.lat, center.value.lng] : HOME, center.value ? 16 : 6);
    map.on('moveend', () => {
      const { lat, lng } = map!.getCenter().wrap();
      center.value = { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
    });
  } else {
    lines = L.layerGroup().addTo(map); // under the pins: they live in the marker pane
    layer = L.layerGroup().addTo(map);
    map.on('zoomend', draw);
    fit();
    drawRoutes();
    draw();
    moveCursor();
  }
  for (const type of ['pointerdown', 'wheel', 'keydown']) {
    container.value!.addEventListener(type, () => (moved = true), { passive: true });
  }
  // the container changes size (rotation, layout switch): Leaflet has to know
  resizes = new ResizeObserver(() => {
    map?.invalidateSize();
    if (!moved && !pick) fit();
  });
  resizes.observe(container.value!);
});

// by content: views rebuild their lists on every reload, the map moves only for real changes
watch(
  () => points.map((p) => `${p.id} ${p.lat} ${p.lng} ${p.label}`).join('|'),
  () => {
    moved = false; // other points (a filter): show them all
    fit();
    draw();
  },
);
watch(
  () => routes.map((r) => `${r.id} ${r.points.length}`).join('|'),
  () => {
    moved = false;
    fit();
    drawRoutes();
  },
);
watch(() => cursor, moveCursor);
watch(selected, mark);
// typed coordinates move the picker
watch(center, (to) => {
  if (!pick || !map || !to) return;
  const now = map.getCenter();
  if (Math.abs(now.lat - to.lat) > 1e-6 || Math.abs(now.lng - to.lng) > 1e-6) {
    map.setView([to.lat, to.lng], Math.max(map.getZoom(), 14));
  }
});

onBeforeUnmount(() => {
  resizes?.disconnect();
  map?.remove();
});

defineExpose({ focusPlace });
</script>

<template>
  <div class="map" :class="{ 'map--pick': pick }" role="region" :aria-label="label">
    <div ref="container" class="map__canvas" />
    <span v-if="pick" class="map__crosshair map-pin" aria-hidden="true" />
  </div>
</template>

<!-- Not scoped: Leaflet builds its own DOM inside the canvas. -->
<style>
.map {
  position: relative;
  z-index: var(--z-map); /* Leaflet's panes stack inside, never over the navigation */
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-paper);
}

.map__canvas {
  block-size: var(--map-height);
  font: inherit;
  background: var(--color-surface-2);

  .leaflet-control-zoom a {
    inline-size: var(--touch-target);
    block-size: var(--touch-target);
    font: inherit;
    font-size: var(--text-xl);
    line-height: var(--touch-target);
    color: var(--color-text);
    background: var(--color-surface);
  }

  .leaflet-control-attribution {
    font-size: var(--text-xs);
    line-height: var(--text-xs--line-height);
    color: var(--color-text);
    background: color-mix(in oklch, var(--color-surface) 85%, transparent);

    a {
      color: var(--color-link);
    }
  }

  .leaflet-marker-icon:focus-visible,
  .leaflet-control-zoom a:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-width);
  }

  .leaflet-marker-icon:focus-visible {
    border-radius: var(--radius-full);
  }
}

/* The dark theme tones the bright tiles down (pins stay full strength). The theme is the
   system's unless Settings chose one (index.css), so both cases are spelled out. */
:root:has(meta[name='color-scheme'][content='dark']) .leaflet-tile-pane {
  filter: var(--map-tiles-dark);
}

@media (prefers-color-scheme: dark) {
  :root:not(:has(meta[name='color-scheme'][content='light'])) .leaflet-tile-pane {
    filter: var(--map-tiles-dark);
  }
}

/* A GPX route: forest, under the pins; the profile's place on it: a copper dot. */
.map-route {
  stroke: var(--color-route);
  stroke-linecap: round;
  stroke-linejoin: round;
}

.map-cursor {
  fill: var(--color-accent);
  fill-opacity: 1;
  stroke: var(--color-surface);
  stroke-width: 2;
}

/* The divIcon wrapper: no Leaflet square behind the pin. */
.map-pin-anchor {
  background: none;
  border: 0;
}

/* A copper drop with a light outline, its point on the place; inside, upright, a camera
   (a place with a photo) or a note. */
.map-pin {
  display: grid;
  place-items: center;
  color: var(--color-on-accent);
  inline-size: var(--space-8);
  block-size: var(--space-8);
  background: var(--color-accent);
  border: 2px solid var(--color-surface);
  border-radius: 50% 50% 50% 0;
  box-shadow: var(--shadow-paper);
  rotate: -45deg;
  translate: 0 var(--space-1);

  [data-selected] > & {
    background: var(--color-secondary);
    scale: 1.25;
  }

  & svg {
    rotate: 45deg;
  }
}

.map-cluster {
  display: grid;
  place-items: center;
  inline-size: var(--touch-target);
  block-size: var(--touch-target);
  font-weight: 700;
  color: var(--color-on-accent);
  background: var(--color-accent);
  border: 2px solid var(--color-surface);
  border-radius: var(--radius-full);
  box-shadow: var(--shadow-paper);
}

/* The picker's crosshair: a pin standing with its point on the map's centre. */
.map__crosshair {
  position: absolute;
  inset-block-start: calc(50% - var(--space-10));
  inset-inline-start: calc(50% - var(--space-4));
  z-index: var(--z-map-crosshair); /* over Leaflet's panes and controls */
  pointer-events: none;
}

/* Pins settle onto the map: a short drop with a spring (anticipation, overshoot, settle). */
@media (prefers-reduced-motion: no-preference) {
  .map-pin[data-new],
  .map-cluster[data-new] {
    animation: map-pin-drop var(--duration-spring) var(--ease-spring) both;
  }

  .map-pin {
    transition: scale var(--duration-spring-subtle) var(--ease-spring-subtle);
  }
}

@keyframes map-pin-drop {
  from {
    opacity: 0;
    translate: 0 calc(-1 * var(--space-4));
  }
}
</style>
