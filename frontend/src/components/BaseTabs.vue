<script setup lang="ts">
import type { Component } from 'vue';
import { useId, useTemplateRef } from 'vue';

import BaseIcon from './ui/BaseIcon.vue';

export interface TabItem {
  id: string;
  label: string;
  icon?: Component;
}

/**
 * Tabs (modern-web-guidance `tabs`): one Tab stop, arrows/Home/End move and select
 * (selection follows focus). Native focusgroup where supported, a roving tabindex elsewhere;
 * roles are explicit either way. Hidden panels use hidden="until-found", so find-in-page
 * still reaches them and selects their tab. One named slot per tab id holds its panel.
 */
const selected = defineModel<string>({ required: true });
const { label, tabs } = defineProps<{ label: string; tabs: TabItem[] }>();
defineSlots<Record<string, (() => unknown) | undefined>>();

const baseId = useId();
const tabId = (id: string) => `${baseId}-tab-${id}`;
const list = useTemplateRef<HTMLElement>('list');
const nativeFocusgroup =
  typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype;

function select(id: string) {
  selected.value = id;
  document.getElementById(tabId(id))?.scrollIntoView({
    block: 'nearest',
    inline: 'nearest',
    container: 'nearest',
  } as ScrollIntoViewOptions);
}

function onKeydown(event: KeyboardEvent) {
  if (nativeFocusgroup) return;
  const tabEls = [...(list.value?.querySelectorAll<HTMLElement>('[role=tab]') ?? [])];
  const current = tabEls.indexOf(document.activeElement as HTMLElement);
  if (current < 0) return;
  const keys: Record<string, number> = {
    ArrowRight: (current + 1) % tabEls.length,
    ArrowLeft: (current - 1 + tabEls.length) % tabEls.length,
    Home: 0,
    End: tabEls.length - 1,
  };
  const next = keys[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabEls[next]!.focus(); // focus selects (focusin)
}
</script>

<template>
  <div class="tabs">
    <div
      ref="list"
      class="tabs__list"
      role="tablist"
      tabindex="-1"
      :aria-label="label"
      :focusgroup="nativeFocusgroup ? 'tablist nomemory' : undefined"
      @keydown="onKeydown"
    >
      <button
        v-for="tab in tabs"
        :id="tabId(tab.id)"
        :key="tab.id"
        type="button"
        role="tab"
        class="tabs__tab"
        :aria-selected="tab.id === selected"
        :tabindex="nativeFocusgroup ? undefined : tab.id === selected ? 0 : -1"
        :focusgroupstart="nativeFocusgroup && tab.id === selected ? '' : undefined"
        @click="select(tab.id)"
        @focusin="select(tab.id)"
      >
        <BaseIcon v-if="tab.icon" :icon="tab.icon" :size="20" />
        {{ tab.label }}
      </button>
    </div>
    <div
      v-for="tab in tabs"
      :key="tab.id"
      role="tabpanel"
      class="tabs__panel"
      :aria-labelledby="tabId(tab.id)"
      :tabindex="tab.id === selected ? 0 : undefined"
      :hidden="tab.id === selected ? undefined : 'until-found'"
      @beforematch="select(tab.id)"
    >
      <slot :name="tab.id" />
    </div>
  </div>
</template>

<style scoped>
.tabs {
  display: grid;
  grid-template-rows: auto 1fr;
}

/* One row; scrolls if it ever gets too narrow (touch-first: no overflow menu). */
.tabs__list {
  display: flex;
  overflow-x: auto;
  border-block-end: 1px solid var(--color-hairline);
  scrollbar-width: none;
}

.tabs__tab {
  position: relative;
  display: flex;
  flex: none;
  gap: var(--space-2);
  align-items: center;
  min-block-size: var(--touch-target);
  padding-inline: var(--space-4);
  font: inherit;
  color: var(--color-muted);
  cursor: pointer;
  background: none;
  border: 0;

  &:hover {
    color: var(--color-text);
  }

  &:focus-visible {
    outline-offset: calc(-1 * var(--focus-ring-width));
  }

  /* Not colour alone: an underline that takes no space (a border, so forced colours keep it). */
  &[aria-selected='true'] {
    color: var(--color-link);

    &::after {
      position: absolute;
      inset: auto 0 -1px;
      content: '';
      border-block-end: 3px solid currentcolor;
    }
  }
}

/* All panels share one cell: hidden=until-found panels still take part in layout. */
.tabs__panel {
  grid-area: 2 / 1;

  &:focus-visible {
    outline-offset: calc(-1 * var(--focus-ring-width));
  }
}
</style>
