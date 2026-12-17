<script setup lang="ts">
import { X } from '@lucide/vue';
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue';

import IconButton from './ui/IconButton.vue';

/**
 * Bottom sheet on phones, side panel from the right on wide screens (modern-web-guidance
 * `navigation-drawer`, turned vertical): a modal <dialog> holding a scroller with two snap
 * stops, an empty spacer (closed) and the sheet (open). The browser handles the swipe; an
 * IntersectionObserver closes the dialog once the sheet has left the screen, whichever way
 * it got there (swipe, close button, Esc, tap outside, v-model).
 * `center`: on wide screens the sheet rises to the middle of the screen instead (forms the
 * eye should not travel to the edge for, such as a new entry).
 */
const open = defineModel<boolean>('open', { default: false });
const { title, center = false } = defineProps<{ title: string; center?: boolean }>();
defineSlots<{ default?(): unknown; footer?(): unknown }>();

const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const scroller = useTemplateRef<HTMLElement>('scroller');
const sheet = useTemplateRef<HTMLElement>('sheet');
const titleId = useId();
let observer: IntersectionObserver | undefined;
let resizes: ResizeObserver | undefined;
let closing = false; // sliding out: growth or shrinkage must not pull it back in
let shown = false; // the sheet has been on screen since the dialog opened
let opening = 0; // bumped by every slide-out and unmount, so a slide-in in flight gives up

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function slideIn() {
  const el = dialog.value!;
  if (el.open) return;
  shown = false;
  closing = false;
  const attempt = ++opening;
  el.showModal(); // the scroller starts at 0: spacer in view, sheet off screen
  await nextFrame();
  await nextFrame(); // let the layout commit, or the scroll below is lost
  const s = scroller.value;
  if (attempt !== opening || !s) return; // closed or unmounted meanwhile
  // The exact end of each axis: Firefox drops the whole scroll when one axis is asked to go
  // past its range (the axis that does not scroll has a range of 0). Smooth unless reduced motion.
  const toEnd = (behavior: ScrollBehavior) =>
    s.scrollTo({
      top: s.scrollHeight - s.clientHeight,
      left: s.scrollWidth - s.clientWidth,
      behavior,
    });
  toEnd('auto');
  // The end is measured when the slide starts; content arriving meanwhile (a GPS fix) moves
  // it, and the slide would stop short. Close the gap once it is over.
  s.addEventListener('scrollend', () => attempt === opening && toEnd('instant'), { once: true });
}

/** Slide out; the observer closes the dialog when the sheet is gone. */
function slideOut() {
  opening++;
  closing = true;
  // Never on screen yet (closed while opening): there is nothing to slide, so close now.
  if (!shown) {
    dialog.value?.close();
    return;
  }
  scroller.value?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
}

function onCancel(event: Event) {
  if (!event.cancelable) return; // repeated Esc may close at once
  event.preventDefault();
  slideOut();
}

/**
 * Tap on the dimmed area. Keyboard users have Esc and the close button. The path is fixed
 * when the tap starts: a control that hid itself meanwhile (Vue re-renders between the
 * listeners of a real tap) is no longer inside the sheet, but the tap was.
 */
function onClick(event: MouseEvent) {
  if (sheet.value && !event.composedPath().includes(sheet.value)) slideOut();
}

watch(open, (isOpen) => (isOpen ? void slideIn() : slideOut()), { flush: 'post' });

onMounted(() => {
  const root = dialog.value!;
  root.addEventListener('click', onClick); // the dim is not a control: no template handler
  const threshold = 1 / Math.max(window.innerWidth, window.innerHeight);
  observer = new IntersectionObserver(
    (entries) => {
      const ratio = entries.at(-1)!.intersectionRatio;
      if (ratio >= threshold) shown = true;
      if (ratio < threshold && shown && root.open) {
        shown = false;
        root.close();
      }
    },
    { root, threshold: [threshold, 1] },
  );
  observer.observe(sheet.value!);
  // Content that arrives while the sheet is open (a GPS fix, a photo, an error) makes it
  // taller, but the scroller keeps its offset, which would push the bottom (the actions)
  // off screen. A sheet that was all the way in stays all the way in.
  const s = scroller.value!;
  let end = { top: 0, left: 0 };
  resizes = new ResizeObserver(() => {
    const max = { top: s.scrollHeight - s.clientHeight, left: s.scrollWidth - s.clientWidth };
    const wasIn =
      s.scrollTop >= end.top - 1 && s.scrollLeft >= end.left - 1 && end.top + end.left > 0;
    if (root.open && !closing && wasIn) s.scrollTo({ ...max, behavior: 'instant' });
    end = max;
  });
  resizes.observe(sheet.value!);
  s.addEventListener('scrollend', () => {
    end = { top: s.scrollHeight - s.clientHeight, left: s.scrollWidth - s.clientWidth };
  });
  if (open.value) void slideIn();
});
onBeforeUnmount(() => {
  opening++;
  observer?.disconnect();
  resizes?.disconnect();
});
</script>

<template>
  <dialog
    ref="dialog"
    class="sheet"
    :data-center="center || undefined"
    :aria-labelledby="titleId"
    @cancel="onCancel"
    @close="open = false"
  >
    <div ref="scroller" class="sheet__scroller">
      <section ref="sheet" class="sheet__panel">
        <header class="sheet__header">
          <h1 :id="titleId" class="sheet__title">{{ title }}</h1>
          <IconButton :label="$t('common.close')" :icon="X" size="sm" @click="slideOut" />
        </header>
        <div class="sheet__body"><slot /></div>
        <footer v-if="$slots.footer" class="sheet__footer"><slot name="footer" /></footer>
      </section>
    </div>
  </dialog>
</template>

<!-- Not scoped: the footer lays out slotted buttons. -->
<style>
@property --sheet-backdrop {
  syntax: '<number>';
  inherits: true;
  initial-value: 1;
}

/* The dialog fills the viewport so the whole screen is the swipe surface. */
.sheet {
  --sheet-pad: var(--space-4);

  inset: 0;
  inline-size: auto;
  block-size: auto;
  max-inline-size: none;
  max-block-size: none;
  padding: 0;
  margin: 0;
  overflow: visible;
  color: var(--color-text);
  background: transparent;
  border: 0;

  &:modal {
    overscroll-behavior: contain;
  }

  &::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
    background: var(--color-backdrop);
    opacity: var(--sheet-backdrop);
  }
}

/* Phone: spacer row (closed) above the sheet (open). */
.sheet__scroller {
  display: grid;
  grid-template-rows: 100% auto;
  block-size: 100%;
  overflow: hidden scroll;
  overscroll-behavior: none;
  scrollbar-width: none;
  scroll-snap-type: y mandatory;

  &::before {
    content: '';
    scroll-snap-align: start;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .sheet__scroller {
    scroll-behavior: smooth;
  }
}

/*
 * A sheet of paper floating 8px off the screen edges, so every corner is rounded.
 * Nested radius: inner controls 8 + padding 16 = 24.
 * Rows: handle, header, body (the one that scrolls), footer.
 */
.sheet__panel {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;

  /* nearly the whole phone, so a full form fits; a strip of the page (and the status bar)
     stays above it, showing it is a sheet over the page */
  max-block-size: calc(100svh - var(--space-4) - env(safe-area-inset-top));
  padding: var(--space-2) var(--sheet-pad) var(--sheet-pad);
  margin: 0 var(--space-2) calc(var(--space-2) + env(safe-area-inset-bottom));
  background: var(--color-surface);
  border-radius: calc(var(--radius-md) + var(--sheet-pad));
  box-shadow: var(--shadow-sheet);
  scroll-snap-align: end;
  scroll-margin-block-end: calc(var(--space-2) + env(safe-area-inset-bottom));

  /* grab handle: shows the sheet can be dragged */
  &::before {
    justify-self: center;
    inline-size: var(--space-10);
    block-size: var(--space-1);
    margin-block-end: var(--space-2);
    content: '';
    background: var(--color-hairline);
    border-radius: var(--radius-full);
  }
}

.sheet__header {
  display: flex;
  gap: var(--space-2);
  align-items: start;
  justify-content: space-between;
}

.sheet__title {
  padding-block-start: var(--space-2);
  font-size: var(--text-2xl);
  line-height: var(--text-2xl--line-height);
}

/* Overflow clips both axes, so the body reaches past the panel padding by the focus ring
   (width + offset) and pads it back: rings of the fields inside stay whole. */
.sheet__body {
  --ring-room: calc(var(--focus-ring-width) + var(--focus-ring-offset));

  padding: var(--space-2) var(--ring-room);
  margin-inline: calc(-1 * var(--ring-room));
  overflow-y: auto;
  overscroll-behavior-y: auto; /* at the top, a downward drag moves on to close the sheet */
  scrollbar-width: none; /* a few px of overflow should not draw a bar; it still scrolls */
}

.sheet__footer {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: end;
  padding-block-start: var(--space-2);
}

/* Desktop: a panel from the right; same mechanism on the x axis. */
@media (width >= 64rem) {
  .sheet__scroller {
    grid-template-rows: 100%;
    grid-template-columns: 100% min(24rem + var(--space-4), 100vw - var(--space-16));
    overflow: scroll hidden;
    scroll-snap-type: x mandatory;
  }

  .sheet__panel {
    max-block-size: none;
    margin: var(--space-2);
    scroll-margin: var(--space-2);

    &::before {
      visibility: hidden; /* no drag handle with a mouse */
    }
  }
}

/* Wide, centred: the phone's vertical mechanism, with room below so the sheet snaps to the
   middle of the screen. */
@media (width >= 64rem) {
  .sheet[data-center] {
    .sheet__scroller {
      grid-template-rows: 100% auto 50svh;
      grid-template-columns: none;
      justify-items: center;
      overflow: hidden scroll;
      scroll-snap-type: y mandatory;

      &::after {
        content: '';
      }
    }

    .sheet__panel {
      inline-size: min(var(--form-width), 100vw - var(--space-16));
      max-block-size: calc(100svh - var(--space-12));
      scroll-snap-align: center;
    }
  }

  @supports (animation-timeline: scroll()) {
    .sheet[data-center] .sheet__scroller {
      scroll-timeline: --sheet-progress block;
    }
  }
}

/* The dim follows the drag where scroll-driven animations exist; elsewhere it stays on. */
@supports (animation-timeline: scroll()) {
  .sheet {
    timeline-scope: --sheet-progress;
    animation: sheet-backdrop var(--ease-constant) both;
    animation-timeline: --sheet-progress;
  }

  .sheet__scroller {
    scroll-timeline: --sheet-progress block;

    @media (width >= 64rem) {
      scroll-timeline: --sheet-progress inline;
    }
  }

  @keyframes sheet-backdrop {
    from {
      --sheet-backdrop: 0;
    }

    to {
      --sheet-backdrop: 1;
    }
  }
}
</style>
