import './styles/index.css';

import { createPinia } from 'pinia';
import { createApp } from 'vue';

import App from './App.vue';
import { createAppI18n, detectLocale, setLocale } from './i18n';
import router from './router';

const locale = detectLocale(navigator.languages);
const i18n = createAppI18n(locale);
setLocale(i18n, locale);

createApp(App).use(createPinia()).use(router).use(i18n).mount('#app');
