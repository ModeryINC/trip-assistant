<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, X } from '@lucide/vue';
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';

import type { Toast } from '@/stores/toasts';
import BaseButton from './BaseButton.vue';
import BaseIcon from './BaseIcon.vue';
import IconButton from './IconButton.vue';

/** paused: the stack is hidden (a modal is open), so the countdown waits until it is seen. */
const { toast, paused = false } = defineProps<{ toast: Toast; paused?: boolean }>();
const emit = defineEmits<{ dismiss: [] }>();

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert } as const;

// Timed toasts pause while hovered or focused, then get their remaining time back.
let timer: ReturnType<typeof setTimeout> | undefined;
let remaining = toast.duration ?? 0;
let startedAt = 0;

function start() {
  if (toast.duration === null || timer !== undefined || paused) return;
  startedAt = Date.now();
  timer = setTimeout(() => emit('dismiss'), remaining);
}

function pause() {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
  remaining -= Date.now() - startedAt;
}

const item = useTemplateRef<HTMLElement>('item');

function onFocusout(event: FocusEvent) {
  if (!item.value?.contains(event.relatedTarget as Node | null)) start();
}

// Pausing is not an interaction of its own, so the listeners live here rather than in the template.
onMounted(() => {
  const el = item.value!;
  el.addEventListener('mouseenter', pause);
  el.addEventListener('mouseleave', start);
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', onFocusout);
  start();
});
watch(
  () => paused,
  (isPaused) => (isPaused ? pause() : start()),
);
onBeforeUnmount(pause);
</script>

<template>
  <div ref="item" class="toast" :data-tone="toast.tone">
    <BaseIcon class="toast__icon" :icon="ICONS[toast.tone]" :size="20" />
    <p class="toast__message">{{ toast.message }}</p>
    <BaseButton
      v-if="toast.action"
      size="sm"
      variant="secondary"
      @click="(toast.action.run(), emit('dismiss'))"
    >
      {{ toast.action.label }}
    </BaseButton>
    <IconButton :label="$t('toasts.close')" size="sm" @click="emit('dismiss')">
      <BaseIcon :icon="X" :size="20" />
    </IconButton>
  </div>
</template>

<style scoped>
/* Card radius 12 = close button radius 8 + 4px gap to the edge (nested rule). */
.toast {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-hairline);
  border-radius: calc(var(--radius-md) + var(--space-1));
  box-shadow: var(--shadow-paper);
  transition:
    translate var(--duration-spring-subtle) var(--ease-spring-subtle),
    opacity var(--duration-fade) var(--ease-exit);

  @starting-style {
    opacity: 0;
    translate: 0 var(--space-4);
  }

  &[data-tone='success'] .toast__icon {
    color: var(--color-success);
  }

  &[data-tone='error'] .toast__icon {
    color: var(--color-danger);
  }
}

.toast__message {
  flex: 1;
  padding-block: var(--space-2);
}
</style>
