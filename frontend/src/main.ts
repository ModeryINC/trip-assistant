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
import { useSession } from './stores/session';

const pinia = createPinia();
const preferences = usePreferences(pinia);
const i18n = createAppI18n(preferences.locale);
setLocale(i18n, preferences.locale);
const session = useSession(pinia);
session.use(
  createApiClient({
    baseUrl: import.meta.env.VITE_API_URL ?? '/api',
    onSignedOut: () => session.signedOut(),
  }),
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
