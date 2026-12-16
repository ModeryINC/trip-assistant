<script setup lang="ts">
/** Menu ↔ close: the same three strokes rotate into a cross. Decorative; the button says "open". */
const { open } = defineProps<{ open: boolean }>();
</script>

<template>
  <svg
    class="menu-morph"
    :data-state="open ? 'open' : 'closed'"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    aria-hidden="true"
    focusable="false"
  >
    <line class="menu-morph__top" x1="4" y1="6" x2="20" y2="6" />
    <line class="menu-morph__middle" x1="4" y1="12" x2="20" y2="12" />
    <line class="menu-morph__bottom" x1="4" y1="18" x2="20" y2="18" />
  </svg>
</template>

<style scoped>
.menu-morph {
  flex: none;

  & line {
    transform-origin: 12px 12px; /* grid-ignore: svg geometry */
    transform-box: view-box;
    transition:
      transform var(--duration-spring-subtle) var(--ease-spring-subtle),
      opacity var(--duration-fade) var(--ease-exit);
  }

  &[data-state='open'] {
    & .menu-morph__top {
      transform: translateY(6px) rotate(45deg); /* grid-ignore: svg geometry */
    }

    & .menu-morph__middle {
      opacity: 0;
      transform: scaleX(0);
    }

    & .menu-morph__bottom {
      transform: translateY(-6px) rotate(-45deg); /* grid-ignore: svg geometry */
    }
  }
}
</style>
