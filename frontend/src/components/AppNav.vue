<script setup lang="ts">
import { LogOut, Plus } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

import { DESTINATIONS } from '@/navigation';
import { useEntrySheet } from '@/stores/entrySheet';
import { useSession } from '@/stores/session';
import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';
import { useTrips } from '@/stores/trips';
import BottomSheet from './BottomSheet.vue';
import SyncStatus from './SyncStatus.vue';
import BaseIcon from './ui/BaseIcon.vue';
import MenuMorphIcon from './ui/MenuMorphIcon.vue';

/**
 * One navigation landmark for every width (modern-web-guidance `navbar`): links stay in the
 * Tab order, the current page has aria-current plus a shape (not colour alone).
 * Phone: bottom bar Trips · Map · + Entry · Explore · More (the rest in a bottom sheet).
 * Desktop (≥ 64rem): sidebar with every destination. Items that do not belong to the
 * current layout are display:none, so assistive tech meets each destination once.
 */
const { t } = useI18n();
const route = useRoute();
const toasts = useToasts();
const session = useSession();
const sync = useSync();
const trips = useTrips();
const entrySheet = useEntrySheet();
// The auth guard takes the user to the login page once the session is gone.
const logout = () => session.logout().catch(() => toasts.show(t('auth.logoutFailed')));

const main = DESTINATIONS.filter((d) => d.bar || d.sidebar === 'top');
const lower = DESTINATIONS.filter((d) => d.sidebar === 'bottom');
const more = DESTINATIONS.filter((d) => d.more);

const moreOpen = ref(false);
// The visible label first (label in name), then what waits for upload, if anything.
const moreLabel = computed(() =>
  sync.pending ? t('nav.more') + t('sync.waiting', { count: sync.pending }) : undefined,
);
watch(
  () => route.fullPath,
  () => (moreOpen.value = false),
);

// A new entry goes to the trip in progress; without one, the sheet asks which trip.
const newEntry = () => entrySheet.start({ tripId: trips.active?.client_id ?? null });

// Copper only where adding an entry is the view's main action (DESIGN.md §4).
const entryAccent = computed(() => route.meta.entryAccent === true);
</script>

<template>
  <nav class="app-nav" :aria-label="t('nav.label')">
    <!-- [PLACEHOLDER] logo -->
    <p class="app-nav__brand only-wide">{{ t('app.name') }}</p>
    <ul class="app-nav__list">
      <template v-for="(item, index) in main" :key="item.name">
        <li :class="{ 'only-wide': !item.bar }">
          <RouterLink :to="item.to" class="app-nav__item">
            <span class="app-nav__icon"><BaseIcon :icon="item.icon" :size="24" /></span>
            <span class="app-nav__label">{{ t(item.labelKey) }}</span>
          </RouterLink>
        </li>
        <li v-if="index === 1" class="only-narrow">
          <button
            type="button"
            class="app-nav__item app-nav__entry"
            :data-accent="entryAccent || undefined"
            :aria-label="t('nav.newEntry')"
            @click="newEntry"
          >
            <span class="app-nav__icon"><BaseIcon :icon="Plus" :size="24" /></span>
          </button>
        </li>
      </template>
      <li class="only-narrow">
        <button
          type="button"
          class="app-nav__item"
          aria-haspopup="dialog"
          :aria-expanded="moreOpen"
          :aria-label="moreLabel"
          @click="moreOpen = !moreOpen"
        >
          <span class="app-nav__icon">
            <MenuMorphIcon :open="moreOpen" />
            <!-- what waits for upload: the status itself is in the sheet -->
            <span v-if="sync.pending" class="app-nav__count" aria-hidden="true">
              {{ sync.pending }}
            </span>
          </span>
          <span class="app-nav__label">{{ t('nav.more') }}</span>
        </button>
      </li>
    </ul>
    <div class="app-nav__sync only-wide"><SyncStatus /></div>
    <ul class="app-nav__list only-wide">
      <li v-for="item in lower" :key="item.name">
        <RouterLink :to="item.to" class="app-nav__item">
          <span class="app-nav__icon"><BaseIcon :icon="item.icon" :size="24" /></span>
          <span class="app-nav__label">{{ t(item.labelKey) }}</span>
        </RouterLink>
      </li>
      <li>
        <button type="button" class="app-nav__item" @click="logout">
          <span class="app-nav__icon"><BaseIcon :icon="LogOut" :size="24" /></span>
          <span class="app-nav__label">{{ t('auth.logout') }}</span>
        </button>
      </li>
    </ul>
  </nav>

  <BottomSheet v-model:open="moreOpen" :title="t('nav.more')">
    <SyncStatus class="more-sync" />
    <ul class="more-list">
      <li v-for="item in more" :key="item.name">
        <RouterLink :to="item.to" class="more-list__item">
          <BaseIcon :icon="item.icon" :size="24" />
          {{ t(item.labelKey) }}
        </RouterLink>
      </li>
      <li>
        <button type="button" class="more-list__item" @click="logout">
          <BaseIcon :icon="LogOut" :size="24" />
          {{ t('auth.logout') }}
        </button>
      </li>
    </ul>
  </BottomSheet>
</template>

<style scoped>
.app-nav {
  view-transition-name: app-nav; /* stays still while the content changes */
  color: var(--color-nav-text);
  background: var(--color-nav-bg);
}

.app-nav__list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.app-nav__item {
  display: flex;
  align-items: center;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
  background: none;
  border: 0;

  &:focus-visible {
    outline-offset: calc(-1 * var(--focus-ring-width));
  }
}

.app-nav__icon {
  display: grid;
  place-items: center;
}

/* Phone and tablet: a bottom bar of five equal slots above the safe area. */
@media (width < 64rem) {
  /* .app-nav prefix: must beat the layout rules below (same element, same class weight) */
  .app-nav .only-wide {
    display: none;
  }

  .app-nav {
    position: fixed;
    inset: auto 0 0;
    z-index: var(--z-nav);
    padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  }

  .app-nav__list {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    block-size: var(--bottom-bar-height);
  }

  .app-nav__item {
    flex-direction: column;
    gap: var(--space-1);
    justify-content: center;
    inline-size: 100%;
    block-size: 100%;
    font-size: var(--text-xs);
    line-height: var(--text-xs--line-height);
  }

  /* Hover (mouse) and press (touch, the only feedback a phone gets): the icon and label rise
     and grow a little, settling on a spring. The item itself stays put, so the target does not
     move from under the pointer (no flicker at its edge). Without motion: a light tint. */
  @media (prefers-reduced-motion: no-preference) {
    .app-nav__item {
      > * {
        transition:
          translate var(--duration-spring-subtle) var(--ease-spring-subtle),
          scale var(--duration-spring-subtle) var(--ease-spring-subtle);
      }

      &:active > * {
        translate: 0 calc(-1 * var(--space-1));
        scale: var(--nav-lift-scale);
      }

      @media (hover: hover) {
        &:hover > * {
          translate: 0 calc(-1 * var(--space-1));
          scale: var(--nav-lift-scale);
        }
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .app-nav__item:is(:hover, :active):not([aria-current='page'], .app-nav__entry) .app-nav__icon {
      background: color-mix(in oklch, var(--color-nav-text) 16%, transparent);
    }
  }

  /* Current page: a pill behind the icon (a shape, not only a colour). */
  .app-nav__icon {
    position: relative; /* holds the waiting-changes count */
    inline-size: var(--space-16);
    block-size: var(--space-8);
    border-radius: var(--radius-full);
  }

  .app-nav__item[aria-current='page'] .app-nav__icon {
    color: var(--color-nav-bg);
    background: var(--color-nav-text);
  }

  /* “+ Entry”: a 48px circle, no text (the bar is 64px); named by aria-label.
     Secondary green, copper where adding an entry is the view's main action. */
  .app-nav__entry .app-nav__icon {
    inline-size: var(--touch-target);
    block-size: var(--touch-target);
    color: var(--color-on-secondary);
    background: var(--color-secondary);
  }

  .app-nav__entry[data-accent] .app-nav__icon {
    color: var(--color-on-accent);
    background: var(--color-accent);
  }

  .app-nav__count {
    position: absolute;
    inset: calc(-1 * var(--space-1)) var(--space-2) auto auto;
    min-inline-size: var(--space-5);
    padding-inline: var(--space-1);
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: var(--space-5);
    color: var(--color-surface);
    text-align: center;
    background: var(--color-warning);
    border-radius: var(--radius-full);
  }
}

/* Desktop: a sidebar with every destination, settings and the rest at the bottom. */
@media (width >= 64rem) {
  .app-nav .only-narrow {
    display: none;
  }

  .app-nav {
    position: sticky;
    inset-block-start: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    block-size: 100dvh;
    padding: var(--space-6) var(--space-3);
    overflow-y: auto;
  }

  .app-nav__brand {
    padding-inline: var(--space-3);
    margin-block-end: var(--space-4);
    font-family: var(--font-display);
    font-size: var(--text-xl);
    line-height: var(--text-xl--line-height);
  }

  .app-nav__list {
    display: grid;
    gap: var(--space-1);
  }

  /* sync state and the lower links sit at the bottom of the sidebar */
  .app-nav__sync {
    padding: var(--space-3) var(--space-4);
    margin-block-start: auto;

    & :deep(.badge) {
      color: inherit; /* status colours are for paper; the text says the state */
    }
  }

  .app-nav__item {
    position: relative;
    gap: var(--space-3);
    min-block-size: var(--touch-target);
    padding-inline: var(--space-4);
    color: var(--color-nav-muted);
    border-radius: var(--radius-md);

    &:hover {
      color: var(--color-nav-text);
    }

    /* Current page: brighter text and a 4px bar on the left. */
    &[aria-current='page'] {
      color: var(--color-nav-text);

      &::before {
        position: absolute;
        inset: var(--space-2) auto var(--space-2) 0;
        content: '';
        border-inline-start: var(--space-1) solid var(--color-nav-muted);
        border-radius: var(--radius-full);
      }
    }
  }
}

.more-sync {
  padding: var(--space-2) var(--space-2) var(--space-4);
}

.more-list {
  display: grid;
  padding: 0;
  margin: 0;
  list-style: none;
}

.more-list__item {
  display: flex;
  inline-size: 100%;
  font: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  gap: var(--space-3);
  align-items: center;
  min-block-size: var(--touch-target);
  padding-inline: var(--space-2);
  color: var(--color-text);
  text-decoration: none;
  border-radius: var(--radius-md);

  &:hover {
    background: var(--color-surface-2);
  }

  &[aria-current='page'] {
    font-weight: 600;
    color: var(--color-link);
  }
}
</style>
