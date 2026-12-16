import './styles/index.css';

import { createPinia } from 'pinia';
import { createApp, watch } from 'vue';

import App from './App.vue';
import { createAppI18n, setLocale } from './i18n';
import { usePreferences } from './stores/preferences';
import router from './router';

const pinia = createPinia();
const preferences = usePreferences(pinia);
const i18n = createAppI18n(preferences.locale);
setLocale(i18n, preferences.locale);
watch(
  () => preferences.locale,
  (locale) => setLocale(i18n, locale),
);

createApp(App).use(pinia).use(router).use(i18n).mount('#app');
