<script setup lang="ts">
import { EllipsisVertical } from '@lucide/vue';
import type { Component } from 'vue';
import { onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue';

import BaseIcon from './ui/BaseIcon.vue';

interface MenuItem {
  id: string;
  label: string;
  icon?: Component;
  danger?: boolean;
}

/**
 * Popup menu of commands behind a "more" button (modern-web-guidance `menu`, no submenus).
 * The button is a command invoker for a popover="auto" placed right after it; anchor
 * positioning puts the menu under the button. Arrow keys, Home and End move between items
 * (native focusgroup where supported, a small fallback elsewhere); Esc and a click outside
 * close it, Tab leaves it. Roles are explicit: Chromium 160 moves focus with focusgroup but
 * does not yet expose the inferred menu roles.
 */
const { label, items } = defineProps<{ label: string; items: MenuItem[] }>();
const emit = defineEmits<{ select: [id: string] }>();

const triggerId = useId();
const menuId = useId();
const trigger = useTemplateRef<HTMLButtonElement>('trigger');
const menu = useTemplateRef<HTMLElement>('menu');

const nativeFocusgroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;
const nativeInvokers =
  typeof HTMLButtonElement !== 'undefined' && 'commandForElement' in HTMLButtonElement.prototype;

let openedByPointer = false;
let expanded = false;

const menuItems = () => [...(menu.value?.querySelectorAll<HTMLElement>('.menu__item') ?? [])];

function onToggle(event: Event) {
  const open = (event as ToggleEvent).newState === 'open';
  expanded = open;
  trigger.value?.setAttribute('aria-expanded', String(open));
  if (open && !openedByPointer) menuItems()[0]?.focus(); // keyboard opens enter the menu
  if (open && openedByPointer) trigger.value?.focus(); // keep arrow keys working after a click
  openedByPointer = false;
}

function onTriggerKeydown(event: KeyboardEvent) {
  openedByPointer = false; // a pointer press that never became a click must not count
  if (event.key !== 'ArrowDown') return;
  event.preventDefault();
  if (expanded) menuItems()[0]?.focus();
  else trigger.value?.click(); // the invoker stays the only way to open; toggle enters the menu
}

function onMenuKeydown(event: KeyboardEvent) {
  const items = menuItems();
  const current = items.indexOf(document.activeElement as HTMLElement);
  if (event.key === 'Tab') {
    menu.value?.hidePopover(); // Tab leaves the menu system
    return;
  }
  if (current < 0) return;
  let next = -1;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = items.length - 1;
  else if (!nativeFocusgroup && event.key === 'ArrowDown') next = (current + 1) % items.length;
  else if (!nativeFocusgroup && event.key === 'ArrowUp')
    next = (current - 1 + items.length) % items.length;
  if (next < 0) return;
  event.preventDefault();
  items[next]?.focus({ preventScroll: true });
}

function choose(id: string) {
  emit('select', id);
  trigger.value?.focus({ focusVisible: false } as FocusOptions);
  menu.value?.hidePopover();
}

/** Hover follows focus, so pointer and keyboard always point at the same item. */
function onPointermove(event: PointerEvent) {
  const item = (event.target as HTMLElement).closest<HTMLElement>('.menu__item');
  if (item && item !== document.activeElement) item.focus({ preventScroll: true });
}

function onFocusin(event: FocusEvent) {
  const target = event.target as Node;
  const inside = menu.value?.contains(target) || trigger.value?.contains(target);
  if (!inside && expanded) menu.value?.hidePopover();
}

onMounted(() => {
  // Without invoker commands, popovertarget gives the same toggle and light-dismiss grouping.
  if (!nativeInvokers) trigger.value?.setAttribute('popovertarget', menuId);
  document.addEventListener('focusin', onFocusin);
});
onBeforeUnmount(() => document.removeEventListener('focusin', onFocusin));
</script>

<template>
  <button
    :id="triggerId"
    ref="trigger"
    class="menu__trigger"
    type="button"
    :aria-label="label"
    aria-haspopup="menu"
    aria-expanded="false"
    :commandfor="menuId"
    command="toggle-popover"
    @pointerdown="openedByPointer = !expanded"
    @keydown="onTriggerKeydown"
  >
    <BaseIcon :icon="EllipsisVertical" :size="20" />
  </button>
  <div :id="menuId" ref="menu" class="menu" popover="auto" @toggle="onToggle">
    <!-- the focusgroup sits inside the popover: on it, Chromium drops the keyboard behaviour -->
    <div
      class="menu__list"
      focusgroup="menu nomemory"
      role="menu"
      tabindex="-1"
      :aria-labelledby="triggerId"
      @keydown="onMenuKeydown"
      @pointermove="onPointermove"
    >
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="menu__item"
        role="menuitem"
        :tabindex="nativeFocusgroup ? undefined : -1"
        :data-danger="item.danger || undefined"
        @click="choose(item.id)"
      >
        <BaseIcon v-if="item.icon" :icon="item.icon" :size="20" />
        <span v-else class="menu__slot" />
        {{ item.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.menu__trigger {
  display: inline-grid;
  place-items: center;
  inline-size: var(--touch-target);
  block-size: var(--touch-target);
  color: var(--color-text);
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: var(--radius-md);

  &:hover,
  &[aria-expanded='true'] {
    background: var(--color-surface-2);
  }
}

/* Nested radius: items 8 + padding 4 = 12. */
.menu {
  --menu-pad: var(--space-1);

  min-inline-size: 12rem;
  padding: var(--menu-pad);
  margin: 0;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-hairline);
  border-radius: calc(var(--radius-md) + var(--menu-pad));
  box-shadow: var(--shadow-paper);

  /* Under its button, aligned to its end edge; flips when it would overflow. */
  @supports (position-area: block-end) {
    inset: auto;
    margin-block: var(--space-1);
    position-area: block-end span-inline-start;
    position-try-fallbacks:
      flip-block,
      flip-inline,
      flip-block flip-inline;
  }

  @media (prefers-reduced-motion: no-preference) {
    opacity: 0;
    translate: 0 calc(-1 * var(--space-1));
    transition-timing-function: var(--ease-exit);
    transition-duration: var(--duration-fade);
    transition-property: opacity, translate, display, overlay;
    transition-behavior: allow-discrete;

    &:popover-open {
      opacity: 1;
      translate: 0;
      transition-duration: var(--duration-press);

      @starting-style {
        opacity: 0;
        translate: 0 calc(-1 * var(--space-1));
      }
    }
  }
}

.menu__list {
  display: grid;
}

.menu__item {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  min-block-size: var(--touch-target);
  padding-inline: var(--space-3) var(--space-4);
  font: inherit;
  color: inherit;
  text-align: start;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: var(--radius-md);

  &:focus {
    background: var(--color-surface-2);
    outline: none;
  }

  &:focus-visible {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: calc(-1 * var(--focus-ring-width));
  }

  &[data-danger] {
    color: var(--color-danger);

    /* red on sage is under 4.5:1: a red-tinted paper keeps it readable */
    &:focus {
      background: color-mix(in oklch, var(--color-danger) 10%, var(--color-surface));
    }
  }
}

.menu__slot {
  inline-size: var(--space-5);
}
</style>
