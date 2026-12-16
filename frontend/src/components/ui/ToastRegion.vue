<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';

import { useToasts } from '@/stores/toasts';
import ToastItem from './ToastItem.vue';

/**
 * Mounted once in the app shell. One manual popover holds the stack (top layer, no
 * light-dismiss); new messages are announced with ariaNotify() or a live region that
 * exists from page load. Toasts never take focus; closing a focused one moves focus on.
 * While a modal dialog is open the stack is hidden (the page behind is inert) and comes
 * back, on top again, when it closes. A closed toast fades out (TransitionGroup) and the
 * stack goes away only after the last one has finished leaving.
 */
const store = useToasts();
const region = useTemplateRef<HTMLElement>('region');
const announcement = ref('');
let returnFocusTo: HTMLElement | null = null;
const open = ref(false);
const modalOpen = ref(false);
let pendingAnnouncement: string | null = null; // held while a modal hides the stack

// dialogs fire a non-bubbling `toggle` when they open or close: listen in the capture phase
const onToggle = () => (modalOpen.value = document.querySelector('dialog:modal') !== null);
onMounted(() => document.addEventListener('toggle', onToggle, true));
onBeforeUnmount(() => document.removeEventListener('toggle', onToggle, true));

type NotifyingDocument = Document & { ariaNotify?: (message: string) => void };

function announce(message: string) {
  const doc = document as NotifyingDocument;
  if (typeof doc.ariaNotify === 'function') {
    doc.ariaNotify(message);
    return;
  }
  announcement.value = '';
  void nextTick(() => (announcement.value = message));
}

watch(
  [() => store.toasts.length, modalOpen],
  ([count, modal], [previous] = [0, false]) => {
    const popover = region.value;
    const visible = count > 0 && !modal;
    if (popover && visible && !open.value) popover.showPopover();
    // Behind a modal: hide at once. Emptied: wait for the leave animation (onAfterLeave).
    if (popover && modal && open.value) popover.hidePopover();
    if (visible || modal) open.value = visible;
    if (count > previous) pendingAnnouncement = store.toasts.at(-1)!.message;
    // Announce only once the modal is gone: the page behind it is inert.
    if (!modal && pendingAnnouncement !== null) {
      announce(pendingAnnouncement);
      pendingAnnouncement = null;
    }
  },
  { flush: 'post' },
);

function onAfterLeave() {
  if (store.toasts.length > 0 || !open.value) return;
  region.value?.hidePopover();
  open.value = false;
}

function rememberOrigin(event: FocusEvent) {
  const from = event.relatedTarget as HTMLElement | null;
  if (from && !region.value?.contains(from)) returnFocusTo = from;
}

async function dismiss(id: number, index: number) {
  const hadFocus = region.value?.contains(document.activeElement) ?? false;
  store.dismiss(id);
  if (!hadFocus) return;
  await nextTick();
  const buttons = region.value?.querySelectorAll<HTMLElement>('button') ?? [];
  const next = buttons[Math.min(index, buttons.length - 1)];
  (next ?? returnFocusTo ?? document.querySelector<HTMLElement>('main'))?.focus();
}
</script>

<template>
  <div class="visually-hidden">
    <div data-testid="toast-announcer" aria-live="polite">{{ announcement }}</div>
  </div>
  <section
    ref="region"
    class="toasts"
    popover="manual"
    :aria-label="$t('toasts.region')"
    @focusin="rememberOrigin"
  >
    <TransitionGroup name="toast" @after-leave="onAfterLeave">
      <ToastItem
        v-for="(toast, index) in store.toasts"
        :key="toast.id"
        :toast="toast"
        :paused="!open"
        @dismiss="dismiss(toast.id, index)"
      />
    </TransitionGroup>
  </section>
</template>

<style scoped>
/*
 * Above the mobile bottom bar; bottom-right on desktop. Scrolls when space is short (reflow).
 * The bottom padding holds a toast while it slides in from below (16px), so the entry never
 * overflows the region and flashes a scrollbar; the inset is smaller by the same amount.
 */
.toasts {
  position: fixed;
  inset: auto var(--space-4) calc(var(--bottom-bar-height) + env(safe-area-inset-bottom));
  display: none;
  flex-direction: column;
  gap: var(--space-2);
  max-block-size: 50dvh;
  padding: 0 0 var(--space-4);
  margin: 0 auto;
  overflow: auto;
  background: transparent;
  border: 0;

  &:popover-open {
    display: flex;
  }

  /* leaving: shrink a little and fade, without moving out of the region */
  & .toast-leave-active {
    transition:
      opacity var(--duration-exit) var(--ease-exit),
      scale var(--duration-exit) var(--ease-exit);
  }

  & .toast-leave-to {
    opacity: 0;
    scale: 0.96;
  }

  /* the others glide to their new place when one arrives */
  & .toast-move {
    transition: transform var(--duration-spring-subtle) var(--ease-spring-subtle);
  }

  @media (width >= 64rem) {
    inset: auto var(--space-6) var(--space-2) auto;
    inline-size: min(100% - var(--space-12), 24rem);
  }
}
</style>
