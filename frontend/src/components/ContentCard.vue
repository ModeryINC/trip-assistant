<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

/**
 * Trip or entry card (modern-web-guidance `card`): an article with up to four regions in source
 * order — photo, header, content, footer. With `to`, the heading link is stretched over the
 * whole card; footer actions stay separate controls above it.
 */
const {
  title,
  to,
  headingLevel = 3,
  image,
  priority = false,
} = defineProps<{
  title: string;
  to?: RouteLocationRaw;
  headingLevel?: 2 | 3 | 4;
  image?: { src: string; alt: string; width: number; height: number };
  /** The first card on screen: load its photo eagerly (LCP). */
  priority?: boolean;
}>();

defineSlots<{ default?(): unknown; meta?(): unknown; footer?(): unknown }>();
</script>

<template>
  <article class="content-card">
    <img
      v-if="image"
      :src="image.src"
      :alt="image.alt"
      :width="image.width"
      :height="image.height"
      :loading="priority ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : undefined"
      decoding="async"
    />
    <header v-if="$slots.meta">
      <component :is="`h${headingLevel}`" class="content-card__title">
        <RouterLink v-if="to" :to="to" class="card-link">{{ title }}</RouterLink>
        <template v-else>{{ title }}</template>
      </component>
      <slot name="meta" />
    </header>
    <component :is="`h${headingLevel}`" v-else class="content-card__title">
      <RouterLink v-if="to" :to="to" class="card-link">{{ title }}</RouterLink>
      <template v-else>{{ title }}</template>
    </component>
    <slot />
    <footer v-if="$slots.footer"><slot name="footer" /></footer>
  </article>
</template>

<!-- Not scoped: the layout must also reach slotted regions, which carry no scope attribute. -->
<style>
/* Nested radius: photo and footer buttons 8 + padding 16 = card 24. */
.content-card {
  --content-card-pad: var(--space-4);

  position: relative;
  display: grid;
  gap: var(--space-3);
  align-content: start;
  padding: var(--content-card-pad);
  container-type: inline-size;
  color: var(--color-text);
  background: var(--color-surface);
  border-radius: calc(var(--radius-md) + var(--content-card-pad));
  box-shadow: var(--shadow-paper);

  > img {
    inline-size: 100%;
    block-size: auto;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    border-radius: var(--radius-md);
  }

  > header {
    display: grid;
    gap: var(--space-1);
    color: var(--color-muted);
  }

  > footer {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  /* Stretched heading link: the whole card is the hit area, footer controls stay above it. */
  .card-link {
    color: inherit;
    text-decoration: none;

    &::after {
      position: absolute;
      inset: 0;
      content: '';
      border-radius: inherit;
    }

    &:focus-visible {
      outline: none;
    }
  }

  &:has(.card-link) :is(a:not(.card-link), button, input, select, textarea) {
    position: relative;
    z-index: 1;
  }

  &:has(.card-link:focus-visible) {
    outline: var(--focus-ring-width) solid var(--color-focus);
    outline-offset: var(--focus-ring-offset);
  }

  @media (hover: hover) {
    &:has(.card-link:hover) .content-card__title {
      color: var(--color-link);
    }
  }

  /* The lift is motion: only for users who have not asked for less. */
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    transition: translate var(--duration-spring-subtle) var(--ease-spring-subtle);

    &:has(.card-link:hover) {
      translate: 0 calc(-1 * var(--space-1));
    }
  }
}

.content-card__title {
  color: var(--color-text);
  text-wrap: balance;
}

/*
 * Wide card with a photo: photo in its own column beside the text. A container cannot query
 * itself, so the columns always exist on cards with a photo and the query only places the
 * children (the card is their container). Cards without a photo never get a media column.
 */
.content-card:has(> img) {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  column-gap: var(--space-4);

  > * {
    grid-column: 1 / -1;
  }
}

@container (width >= 30rem) {
  .content-card > img {
    grid-row: 1 / span 4;
    grid-column: 1;
    block-size: 100%;
  }

  .content-card:has(> img) > :not(img) {
    grid-column: 2;
  }
}
</style>
