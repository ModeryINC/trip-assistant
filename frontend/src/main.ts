import './styles/index.css';

import { createPinia } from 'pinia';
import { createApp, watch } from 'vue';

import App from './App.vue';
import { createAppI18n, setLocale } from './i18n';
import { usePreferences } from './stores/preferences';
import { createApiClient } from './api/client';
import router from './router';
import { installNavigationEffects } from './router/effects';
import { installAuthGuard } from './router/guard';
import { useAnalytics } from './stores/analytics';
import { useCommunity } from './stores/community';
import { useDiagnostics } from './stores/diagnostics';
import { useEntries } from './stores/entries';
import { useTracks } from '@/stores/tracks';
import { usePlaces } from './stores/places';
import { useReports } from './stores/reports';
import { useSession } from './stores/session';
import { useSync } from './stores/sync';
import { useTrips } from './stores/trips';

const pinia = createPinia();
const preferences = usePreferences(pinia);
const i18n = createAppI18n(preferences.locale);
setLocale(i18n, preferences.locale);
const session = useSession(pinia);
const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL ?? '/api',
  onSignedOut: () => session.signedOut(),
});
session.use(api);

// Each account works on its own local database; signing out closes it.
const sync = useSync(pinia);
sync.use({ api });
useTrips(pinia).use(api); // pulls the server's trips whenever it is up
useEntries(pinia).use(api); // and the open trip's entries
useTracks(pinia).use(api); // and its GPX tracks
usePlaces(pinia).use(api); // and, for the map, every trip's entries once
useCommunity(pinia).use(api); // shared trips, Discover, profiles: online only
useAnalytics(pinia).use(api); // the numbers of every trip, once Analytics is opened
useDiagnostics(pinia).use(api); // the server check in Diagnostics
useReports(pinia).use(api); // AI trip stories: written on the server, drafts kept here
watch(
  () => session.user?.id,
  (id) => (id ? void sync.start(id) : sync.stop()),
);
installAuthGuard(router, session);

const { refreshTitle } = installNavigationEffects(router, (key) => i18n.global.t(key));
watch(
  () => preferences.locale,
  (locale) => {
    setLocale(i18n, locale);
    refreshTitle();
  },
);

createApp(App).use(pinia).use(router).use(i18n).mount('#app');
