<script setup lang="ts">
/** Native checkbox in forest (accent-color); the whole label row is the 44px target. */
defineOptions({ inheritAttrs: false });
const model = defineModel<boolean>({ default: false });
</script>

<template>
  <label class="check">
    <input v-model="model" class="check__input" type="checkbox" v-bind="$attrs" />
    <span><slot /></span>
  </label>
</template>

<style scoped>
.check {
  display: inline-flex;
  gap: var(--space-3);
  align-items: center;
  min-block-size: var(--touch-target-min);
  cursor: pointer;
}

.check__input {
  flex: none;
  inline-size: var(--space-5);
  block-size: var(--space-5);
  margin: 0;
  accent-color: var(--color-secondary);
  cursor: pointer;
}
</style>
