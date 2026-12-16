<script setup lang="ts">
/** Grows with its content where `field-sizing` is supported; elsewhere 4 rows and a resize handle. */
const model = defineModel<string>({ default: '' });
</script>

<template>
  <textarea v-model="model" class="control control--multiline" rows="4" />
</template>
