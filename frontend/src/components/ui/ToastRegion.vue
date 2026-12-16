<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue';

import { useToasts } from '@/stores/toasts';
import ToastItem from './ToastItem.vue';

/**
 * Mounted once in the app shell. One manual popover holds the stack (top layer, no
 * light-dismiss); new messages are announced with ariaNotify() or a live region that
 * exists from page load. Toasts never take focus; closing a focused one moves focus on.
 */
const store = useToasts();
const region = useTemplateRef<HTMLElement>('region');
const announcement = ref('');
let returnFocusTo: HTMLElement | null = null;
let open = false;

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
  () => store.toasts.length,
  (count, previous) => {
    const popover = region.value;
    if (popover && count > 0 && !open) popover.showPopover();
    if (popover && count === 0 && open) popover.hidePopover();
    open = count > 0;
    if (count > (previous ?? 0)) announce(store.toasts.at(-1)!.message);
  },
  { flush: 'post' },
);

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
    <p v-if="announcement">Powiadomienia</p>
    <div data-testid="toast-announcer" aria-live="polite">{{ announcement }}</div>
  </div>
  <section
    ref="region"
    class="toasts"
    popover="manual"
    aria-label="Powiadomienia"
    @focusin="rememberOrigin"
  >
    <ToastItem
      v-for="(toast, index) in store.toasts"
      :key="toast.id"
      :toast="toast"
      @dismiss="dismiss(toast.id, index)"
    />
  </section>
</template>

<style scoped>
/* Above the mobile bottom bar; bottom-right on desktop. Scrolls when space is short (reflow). */
.toasts {
  position: fixed;
  inset: auto var(--space-4)
    calc(var(--bottom-bar-height) + var(--space-4) + env(safe-area-inset-bottom));
  display: none;
  flex-direction: column;
  gap: var(--space-2);
  max-block-size: 50dvh;
  padding: 0;
  margin: 0 auto;
  overflow: auto;
  background: transparent;
  border: 0;

  &:popover-open {
    display: flex;
  }

  @media (width >= 64rem) {
    inset: auto var(--space-6) var(--space-6) auto;
    inline-size: min(100% - var(--space-12), 24rem);
  }
}
</style>
