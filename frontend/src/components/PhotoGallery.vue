<script setup lang="ts">
import { ChevronLeft, ChevronRight, X } from '@lucide/vue';
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

import IconButton from './ui/IconButton.vue';
import { useI18n } from 'vue-i18n';

interface Photo {
  src: string;
  alt: string;
  width: number;
  height: number;
}

/**
 * Photo grid that opens a full-screen viewer (modern-web-guidance `carousel`, in a modal
 * <dialog>). The track is native scrolling with mandatory snap, so swipe, trackpad and arrow
 * keys work without script; buttons scroll one photo, the counter follows the scroll, and the
 * settled photo is announced. Finite: the buttons stop at the ends (photos are a sequence,
 * not a loop) and a counter replaces per-slide dots, which mean nothing at 40 photos.
 */
const { title, photos } = defineProps<{ title: string; photos: Photo[] }>();
const { t } = useI18n();

const viewer = useTemplateRef<HTMLDialogElement>('viewer');
const track = useTemplateRef<HTMLElement>('track');
const prev = useTemplateRef<InstanceType<typeof IconButton>>('prev');
const next = useTemplateRef<InstanceType<typeof IconButton>>('next');
const current = ref(0);
const announcement = ref('');
let settled = -1;
let requested: number | null = null; // where the buttons sent the track, until it settles there

const nearest = () => {
  const el = track.value;
  if (!el) return current.value;
  return Math.round(el.scrollLeft / Math.max(el.clientWidth, 1));
};

async function open(index: number) {
  current.value = index;
  settled = index;
  requested = null;
  announcement.value = '';
  viewer.value!.showModal();
  await nextTick();
  const el = track.value!;
  el.scrollTo({ left: index * el.clientWidth, behavior: 'instant' });
}

function go(step: -1 | 1) {
  // Repeated taps build on the photo already on its way, not on the one still in view.
  const target = Math.min(Math.max((requested ?? current.value) + step, 0), photos.length - 1);
  requested = target;
  current.value = target; // the counter moves when the user decides, not when the photo arrives
  // The button that just reached an end disables and would drop focus: hand it to the other one.
  const prevEl = prev.value?.$el as HTMLButtonElement | undefined;
  const nextEl = next.value?.$el as HTMLButtonElement | undefined;
  if (target === 0 && document.activeElement === prevEl) nextEl?.focus();
  if (target === photos.length - 1 && document.activeElement === nextEl) prevEl?.focus();
  const el = track.value!;
  el.scrollTo({ left: target * el.clientWidth, behavior: 'auto' }); // smooth unless reduced motion
}

let frame = 0;
function onScroll() {
  cancelAnimationFrame(frame);
  // While a button scroll is in flight the counter already shows its destination.
  frame = requestAnimationFrame(() => {
    if (requested === null) current.value = nearest();
  });
}

/** After scrolling settles: announce a photo the user moved to. */
function onSettled() {
  const index = nearest();
  requested = null;
  current.value = index;
  if (index !== settled)
    announcement.value = t('gallery.announce', { n: index + 1, total: photos.length });
  settled = index;
}

let settleTimer: ReturnType<typeof setTimeout> | undefined;
onMounted(() => {
  const el = track.value!;
  if ('onscrollend' in window) el.addEventListener('scrollend', onSettled);
  else {
    el.addEventListener('scroll', () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(onSettled, 150);
    });
  }
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  clearTimeout(settleTimer);
});
</script>

<template>
  <ul class="photos" :aria-label="$t('gallery.label', { title })">
    <li v-for="(photo, index) in photos" :key="photo.src">
      <button type="button" class="photos__thumb" :aria-label="photo.alt" @click="open(index)">
        <img
          :src="photo.src"
          alt=""
          :width="photo.width"
          :height="photo.height"
          loading="lazy"
          decoding="async"
        />
      </button>
    </li>
  </ul>

  <dialog ref="viewer" class="viewer" :aria-label="$t('gallery.label', { title })">
    <div class="viewer__bar">
      <p class="viewer__count" aria-hidden="true">{{ current + 1 }} / {{ photos.length }}</p>
      <IconButton
        :label="$t('common.close')"
        :icon="X"
        class="viewer__button"
        @click="viewer?.close()"
      />
    </div>
    <!-- Previous/next come before the track in the DOM, as the carousel guide asks. -->
    <IconButton
      ref="prev"
      :label="$t('gallery.previous')"
      :icon="ChevronLeft"
      class="viewer__button viewer__prev"
      :disabled="current === 0"
      @click="go(-1)"
    />
    <IconButton
      ref="next"
      :label="$t('gallery.next')"
      :icon="ChevronRight"
      class="viewer__button viewer__next"
      :disabled="current === photos.length - 1"
      @click="go(1)"
    />
    <div
      ref="track"
      class="viewer__track"
      tabindex="0"
      role="group"
      :aria-label="$t('gallery.track')"
      @scroll.passive="onScroll"
    >
      <div
        v-for="(photo, index) in photos"
        :key="photo.src"
        class="viewer__slide"
        role="group"
        :aria-roledescription="$t('gallery.slide')"
        :aria-label="$t('gallery.position', { n: index + 1, total: photos.length })"
      >
        <img
          :src="photo.src"
          :alt="photo.alt"
          :width="photo.width"
          :height="photo.height"
          loading="lazy"
          decoding="async"
        />
        <p class="viewer__caption" aria-hidden="true">{{ photo.alt }}</p>
      </div>
    </div>
    <p class="visually-hidden" role="status">{{ announcement }}</p>
  </dialog>
</template>

<style scoped>
.photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(8rem, 30%), 1fr));
  gap: var(--space-2);
  padding: 0;
  list-style: none;
}

.photos__thumb {
  display: block;
  inline-size: 100%;
  padding: 0;
  cursor: zoom-in;
  background: none;
  border: 0;
  border-radius: var(--radius-md);

  img {
    inline-size: 100%;
    block-size: auto;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: inherit;
  }
}

/* Full screen, dark whatever the theme: photos read best on near-black. */
.viewer {
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  max-inline-size: none;
  max-block-size: none;
  padding: 0;
  margin: 0;
  color: var(--color-on-photo-viewer);
  background: var(--color-photo-viewer);
  border: 0;

  &:modal {
    overscroll-behavior: contain;
  }

  &[open] {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-columns: auto minmax(0, 1fr) auto;
  }

  &::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
    background: var(--color-photo-viewer);
  }
}

.viewer__bar {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-2) 0 var(--space-4);
}

.viewer__count {
  font-variant-numeric: tabular-nums;
}

/* Light on dark, on a scrim so the arrows stay visible over a bright photo. */
.viewer .viewer__button {
  color: var(--color-on-photo-viewer);
  background: color-mix(in oklch, var(--color-photo-viewer) 60%, transparent);
  border-radius: var(--radius-full);

  &:disabled {
    opacity: 0.4;
  }
}

.viewer__prev,
.viewer__next {
  z-index: 1;
  grid-row: 2;
  align-self: center;
}

.viewer__prev {
  grid-column: 1;
  margin-inline-start: var(--space-2);
}

.viewer__next {
  grid-column: 3;
  margin-inline-end: var(--space-2);
}

.viewer__track {
  display: flex;
  grid-area: 2 / 1 / 3 / -1;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  touch-action: manipulation;
  scroll-snap-type: x mandatory;

  &:focus-visible {
    outline-offset: calc(-1 * var(--focus-ring-width));
  }
}

@media (prefers-reduced-motion: no-preference) {
  .viewer__track {
    scroll-behavior: smooth;
  }
}

.viewer__slide {
  display: grid;
  flex: 0 0 100%;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: var(--space-2);
  place-items: center;
  padding: var(--space-4) var(--space-4) calc(var(--space-4) + env(safe-area-inset-bottom));
  margin: 0;
  scroll-snap-align: center;
  scroll-snap-stop: always;

  img {
    max-inline-size: 100%;
    max-block-size: 100%;
    inline-size: auto;
    block-size: auto;
    object-fit: contain;
  }

  .viewer__caption {
    font-size: var(--text-sm);
    line-height: var(--text-sm--line-height);
    text-align: center;
  }
}
</style>
