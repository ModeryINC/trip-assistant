<script setup lang="ts">
import AppNav from '@/components/AppNav.vue';
import ToastRegion from '@/components/ui/ToastRegion.vue';
import { useAppUpdate } from '@/services/pwa/update';
import { useEntrySheet } from '@/stores/entrySheet';
import { useSession } from '@/stores/session';
import { useSync } from '@/stores/sync';
import { useToasts } from '@/stores/toasts';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

const session = useSession();
const route = useRoute();
useAppUpdate();

// A photo that did not reach the server: said once, not again on every retry.
const sync = useSync();
const toasts = useToasts();
const { t } = useI18n();
watch(
  () => sync.photoFailed,
  (failed) => failed && toasts.show(t('sync.photoFailed'), { tone: 'error' }),
);
watch(
  () => sync.refused,
  (refused) => refused && toasts.show(t('sync.refused'), { tone: 'error' }),
);
// Guests on public pages (login, privacy) get no navigation: every destination needs a session.
const withNav = computed(() => Boolean(session.user) || !route.meta.public);

// The entry sheet (form, photo compression) loads the first time it is opened.
const EntrySheet = defineAsyncComponent(() => import('@/components/EntrySheet.vue'));
const entrySheet = useEntrySheet();
const sheetUsed = ref(false);
watch(
  () => entrySheet.open,
  (open) => open && (sheetUsed.value = true),
);
</script>

<template>
  <a class="skip-link visually-hidden" href="#main">{{ $t('app.skipToContent') }}</a>
  <div class="app" :data-nav="withNav || undefined">
    <AppNav v-if="withNav" />
    <main id="main" class="app__main" tabindex="-1">
      <RouterView />
    </main>
  </div>
  <EntrySheet v-if="sheetUsed && session.user" />
  <ToastRegion />
</template>

<style scoped>
/* Phone: content above the fixed bottom bar. Desktop: sidebar column + content. */
.app__main {
  display: grid;
  gap: var(--space-6);
  align-content: start;
  inline-size: 100%;
  max-inline-size: var(--content-max);
  padding: var(--space-8) var(--space-4) calc(env(safe-area-inset-bottom) + var(--space-8));
  margin-inline: auto;

  &:focus {
    outline: none; /* focused programmatically after navigation, never by the user */
  }
}

/* room for the fixed bottom bar */
@media (width < 64rem) {
  .app[data-nav] .app__main {
    padding-block-end: calc(
      var(--bottom-bar-height) + env(safe-area-inset-bottom) + var(--space-8)
    );
  }
}

@media (width >= 64rem) {
  .app[data-nav] {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  }

  .app__main {
    padding: var(--space-12) var(--space-8);
  }
}
</style>
