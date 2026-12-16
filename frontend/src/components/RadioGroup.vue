<script setup lang="ts" generic="T extends string">
import { useId } from 'vue';

interface RadioOption<V extends string> {
  value: V;
  label: string;
  hint?: string;
}

/**
 * A fieldset of native radios (modern-web-guidance `brand-consistent-forms`: native controls
 * tinted with accent-color, not re-created). Each option is a 44px row; arrow keys move
 * between options natively.
 */
const model = defineModel<T>({ required: true });
const { legend, options } = defineProps<{ legend: string; options: RadioOption<T>[] }>();
const name = useId();
</script>

<template>
  <fieldset class="radio-group" role="radiogroup">
    <legend class="radio-group__legend">{{ legend }}</legend>
    <label
      v-for="option in options"
      :key="option.value"
      class="radio-group__option"
      :for="`${name}-${option.value}-input`"
    >
      <input
        :id="`${name}-${option.value}-input`"
        v-model="model"
        type="radio"
        :name="name"
        :value="option.value"
        :aria-labelledby="option.hint ? `${name}-${option.value}-label` : undefined"
        :aria-describedby="option.hint ? `${name}-${option.value}` : undefined"
      />
      <!-- with a hint, the name is the label alone and the hint its description -->
      <span :id="`${name}-${option.value}-label`">{{ option.label }}</span>
      <span v-if="option.hint" :id="`${name}-${option.value}`" class="radio-group__hint">
        {{ option.hint }}
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
/* Nested radius: option 8 + gap 4 = 12. */
.radio-group {
  container-type: inline-size;
  display: grid;
  gap: var(--space-1);
  padding: var(--space-1);
  margin: 0;
  border: 1px solid var(--color-hairline);
  border-radius: calc(var(--radius-md) + var(--space-1));
}

.radio-group__legend {
  padding-inline: var(--space-1);
  font-weight: 600;
}

/* Hint under the label on a narrow group, beside it where there is room. */
.radio-group__option {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: var(--space-3);
  align-items: center;
  min-block-size: var(--touch-target);
  padding-block: var(--space-2);
  padding-inline: var(--space-6) var(--space-3);
  cursor: pointer;
  border-radius: var(--radius-md);

  &:hover {
    background: var(--color-surface-2);
  }

  &:has(:checked) {
    background: var(--color-surface-2);
  }

  input {
    inline-size: var(--space-5);
    block-size: var(--space-5);
    margin: 0;
  }
}

.radio-group__hint {
  grid-column: 2;
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}

@container (inline-size > 30rem) {
  .radio-group__option {
    grid-template-columns: auto auto 1fr;
  }

  .radio-group__hint {
    grid-column: 3;
    text-align: end;
  }
}
</style>
