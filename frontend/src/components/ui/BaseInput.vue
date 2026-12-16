<script setup lang="ts">
/** Native input; every attribute (type, autocomplete, inputmode, required…) passes through. */
const model = defineModel<string>({ default: '' });
</script>

<template>
  <input v-model="model" class="control" />
</template>
