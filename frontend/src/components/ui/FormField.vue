<script setup lang="ts">
import { CircleAlert } from '@lucide/vue';
import { computed, ref, useId } from 'vue';

import BaseIcon from './BaseIcon.vue';

/**
 * Label, hint (above the control) and error (after interaction) for one native control.
 * The slot receives `id`, `aria-describedby` and `aria-invalid` to bind on the control:
 *   <FormField label="E-mail" v-slot="field"><BaseInput v-bind="field" v-model="email" /></FormField>
 * The error is linked only while the control is invalid; `error` (e.g. from the server) shows at once.
 */
const { label, hint, error, errorMessage } = defineProps<{
  label: string;
  hint?: string;
  error?: string;
  /** Shown when the browser's own validation fails; defaults to its message. */
  errorMessage?: string;
}>();

const id = useId();
const hintId = `${id}-hint`;
const errorId = `${id}-error`;

const touched = ref(false);
const nativeInvalid = ref(false);
const nativeMessage = ref('');

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function check(target: EventTarget | null) {
  const control = target as Control | null;
  if (!control?.validity) return;
  nativeInvalid.value = !control.validity.valid;
  nativeMessage.value = control.validationMessage;
}

function onFocusout(event: FocusEvent) {
  touched.value = true;
  check(event.target);
}

function onInput(event: Event) {
  if (touched.value) check(event.target);
}

function onInvalid(event: Event) {
  touched.value = true;
  check(event.target);
}

const invalid = computed(() => Boolean(error) || (touched.value && nativeInvalid.value));
const message = computed(() => error ?? errorMessage ?? nativeMessage.value);

const control = computed(() => ({
  id,
  'aria-describedby':
    [hint ? hintId : '', invalid.value ? errorId : ''].filter(Boolean).join(' ') || undefined,
  // "false" until interaction, not absent: Firefox and Safari expose an empty required
  // field as invalid from page load (modern-web-guidance accessible-error-announcement)
  'aria-invalid': invalid.value ? ('true' as const) : ('false' as const),
}));
</script>

<template>
  <div class="field" @focusout="onFocusout" @input="onInput" @invalid.capture="onInvalid">
    <label class="field__label" :for="id">{{ label }}</label>
    <p v-if="hint" :id="hintId" class="field__hint">{{ hint }}</p>
    <slot v-bind="control" />
    <p v-if="invalid" :id="errorId" class="field__error">
      <BaseIcon :icon="CircleAlert" :size="16" />
      <span>{{ message }}</span>
    </p>
  </div>
</template>

<style scoped>
.field {
  display: grid;
  gap: var(--space-2);
}

.field__label {
  font-weight: 600;
}

.field__hint {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}

.field__error {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: var(--text-sm--line-height);
  color: var(--color-danger);
}
</style>
