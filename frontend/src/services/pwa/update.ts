import { useI18n } from 'vue-i18n';
import { useRegisterSW } from 'virtual:pwa-register/vue';
import { watch } from 'vue';

import { useToasts } from '@/stores/toasts';

const HOUR = 60 * 60 * 1000;

/**
 * Registers the service worker and offers a new version in a toast. The new version waits
 * for "Odśwież" (or every tab closed), so no reload lands under unsaved work. An app left
 * open on a phone asks the server for a new version every hour.
 */
export function useAppUpdate() {
  const toasts = useToasts();
  const { t } = useI18n();
  const { needRefresh, updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_url, registration) =>
      registration && setInterval(() => void registration.update(), HOUR),
  });
  watch(needRefresh, (waiting) => {
    if (!waiting) return;
    toasts.show(t('app.updateReady'), {
      duration: null,
      action: { label: t('app.updateReload'), run: () => void updateServiceWorker() },
    });
  });
  // Up to 2026-12 map tiles were kept here; OSM's tile policy forbids offline use.
  void globalThis.caches?.delete('osm-tiles');
}
