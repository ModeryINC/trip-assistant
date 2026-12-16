<script setup lang="ts">
import { useId } from 'vue';

/**
 * On/off setting that applies at once: a native checkbox with role="switch".
 * The whole row is the label (big target); the name is only the slot text, the description is separate.
 */
defineOptions({ inheritAttrs: false });
const { description } = defineProps<{ description?: string }>();
const model = defineModel<boolean>({ default: false });
const id = useId();
const labelId = `${id}-label`;
const descriptionId = `${id}-description`;
</script>

<template>
  <label class="switch">
    <span class="switch__text">
      <span :id="labelId" class="switch__label"><slot /></span>
      <span v-if="description" :id="descriptionId" class="switch__description">
        {{ description }}
      </span>
    </span>
    <input
      v-model="model"
      class="switch__input"
      type="checkbox"
      role="switch"
      :aria-labelledby="labelId"
      :aria-describedby="description ? descriptionId : undefined"
      v-bind="$attrs"
    />
  </label>
</template>

<style scoped>
.switch {
  display: flex;
  gap: var(--space-4);
  align-items: center;
  justify-content: space-between;
  min-block-size: var(--touch-target);
  cursor: pointer;
}

.switch__text {
  display: grid;
}

.switch__description {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  color: var(--color-muted);
}

/* Track 44×24, 2px ring drawn inside (no border), 16px thumb inset by 4px. */
.switch__input {
  position: relative;
  flex: none;
  inline-size: var(--touch-target-min);
  block-size: var(--space-6);
  margin: 0;
  cursor: pointer;
  appearance: none;
  background: var(--color-surface);
  border: 0;
  border-radius: var(--radius-full);
  box-shadow: inset 0 0 0 2px var(--color-border);
  transition:
    background-color var(--duration-fade) var(--ease-exit),
    box-shadow var(--duration-fade) var(--ease-exit);

  &::before {
    position: absolute;
    inset-block-start: var(--space-1);
    inset-inline-start: var(--space-1);
    inline-size: var(--space-4);
    block-size: var(--space-4);
    content: '';
    background: var(--color-muted);
    border-radius: var(--radius-full);
    transition:
      translate var(--duration-spring-subtle) var(--ease-spring-subtle),
      background-color var(--duration-fade) var(--ease-exit);
  }

  &:checked {
    background: var(--color-secondary);
    box-shadow: inset 0 0 0 2px var(--color-secondary);

    &::before {
      background: var(--color-on-secondary);
      translate: var(--space-5) 0;
    }
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.48;
  }
}
</style>
