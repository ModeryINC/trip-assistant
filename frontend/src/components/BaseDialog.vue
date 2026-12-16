<script setup lang="ts">
import { X } from '@lucide/vue';
import { onMounted, useId, useTemplateRef, watch } from 'vue';

import IconButton from './ui/IconButton.vue';

/**
 * Modal dialog on the native <dialog> (modern-web-guidance `dialog`): showModal() gives the
 * inert page, focus containment, Esc/back gesture and focus return. Buttons in the `actions`
 * slot sit in a method="dialog" form; give them a `value` and read it from `close`.
 * Put `autofocus` on the primary control, or on the safe one in a destructive confirmation.
 */
const open = defineModel<boolean>('open', { default: false });
const { title, dismissible = true } = defineProps<{
  title: string;
  /** Also close on a click outside. Off for confirmations that must be answered. */
  dismissible?: boolean;
}>();
const emit = defineEmits<{ close: [returnValue: string] }>();
defineSlots<{ default?(): unknown; actions?(): unknown }>();

const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const titleId = useId();

function sync(isOpen: boolean) {
  const el = dialog.value;
  if (!el) return;
  if (isOpen && !el.open) el.showModal();
  if (!isOpen && el.open) el.close();
}

watch(open, sync, { flush: 'post' });
onMounted(() => {
  sync(open.value);
  addLightDismissFallback();
  if (import.meta.env.DEV) warnOnNonSubmitActions();
});

/** Actions close the dialog by submitting its method=dialog form; a type=button never does. */
function warnOnNonSubmitActions() {
  const stray = dialog.value?.querySelectorAll('.dialog__actions button:not([type=submit])');
  if (stray?.length)
    console.warn(
      'BaseDialog: action buttons need type="submit" and a value to close the dialog',
      stray,
    );
}

function onClose() {
  const el = dialog.value!;
  emit('close', el.returnValue);
  el.returnValue = ''; // Esc sets no value, and browsers differ on clearing the last one
  open.value = false;
}

function requestClose() {
  const el = dialog.value as (HTMLDialogElement & { requestClose?: () => void }) | null;
  if (el?.requestClose) el.requestClose();
  else el?.close();
}

/**
 * Safari has no `closedby`: close on a press and release both outside the dialog box.
 * `dismissible` is read at event time, so changing it later takes effect.
 */
function addLightDismissFallback() {
  const el = dialog.value;
  if (!el || 'closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  el.addEventListener('pointerdown', (e) => (pressedOutside = dismissible && outside(e)));
  el.addEventListener('pointerup', (e) => {
    if (pressedOutside && dismissible && outside(e)) el.close();
  });
}
</script>

<template>
  <dialog
    ref="dialog"
    class="dialog"
    :aria-labelledby="titleId"
    :closedby="dismissible ? 'any' : 'closerequest'"
    @close="onClose"
  >
    <header class="dialog__header">
      <h1 :id="titleId" class="dialog__title">{{ title }}</h1>
      <IconButton :label="$t('common.close')" :icon="X" size="sm" @click="requestClose" />
    </header>
    <slot />
    <form v-if="$slots.actions" method="dialog" class="dialog__actions">
      <slot name="actions" />
    </form>
  </dialog>
</template>

<!-- Not scoped: slotted action buttons are laid out by the form's flex rules. -->
<style>
/* Nested radius: buttons 8 + padding 16 = 24. */
.dialog {
  --dialog-pad: var(--space-4);

  inline-size: min(100% - var(--space-8), 32rem);
  max-block-size: calc(100dvh - var(--space-8));
  padding: var(--dialog-pad);
  margin: auto;
  color: var(--color-text);
  background: var(--color-surface);
  border: 0;
  border-radius: calc(var(--radius-md) + var(--dialog-pad));
  box-shadow: var(--shadow-sheet);
  opacity: 0;
  transition-timing-function: var(--ease-exit);
  transition-duration: var(--duration-exit);
  transition-property: opacity, translate, display, overlay;
  transition-behavior: allow-discrete;

  &:modal {
    overscroll-behavior: contain; /* no scroll chaining to the page */
  }

  &[open] {
    display: grid;
    gap: var(--space-4);
    opacity: 1;
    transition-timing-function: var(--ease-spring-subtle);
    transition-duration: var(--duration-spring-subtle);

    @starting-style {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    translate: 0 var(--space-4);

    &[open] {
      translate: 0;

      @starting-style {
        translate: 0 var(--space-4);
      }
    }
  }

  &::backdrop {
    overflow: hidden; /* makes it a scroll container so overscroll-behavior applies */
    overscroll-behavior: contain;
    background: transparent;
    transition-timing-function: var(--ease-exit);
    transition-duration: var(--duration-exit);
    transition-property: background-color, display, overlay;
    transition-behavior: allow-discrete;
  }

  &[open]::backdrop {
    background: var(--color-backdrop);

    @starting-style {
      background: transparent;
    }
  }
}

.dialog__header {
  display: flex;
  gap: var(--space-2);
  align-items: start;
  justify-content: space-between;
}

.dialog__title {
  padding-block-start: var(--space-2);
  font-size: var(--text-2xl);
  line-height: var(--text-2xl--line-height);
}

.dialog__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  justify-content: end;
}
</style>
