import { defineStore } from 'pinia';
import { ref } from 'vue';

import { detectLocale, LOCALES, type Locale } from '@/i18n';

export type ThemeChoice = 'system' | 'light' | 'dark';
/** Metric (km, m, °C, km/h) or imperial (mi, ft, °F, mph); data is always stored metric. */
export type Units = 'metric' | 'imperial';

// The theme key is also read by the inline script in index.html, before first paint.
const THEME_KEY = 'ta-color-scheme';
const LOCALE_KEY = 'ta-locale';
const UNITS_KEY = 'ta-units';

// Storage can throw (site data blocked): the choice still applies, it just is not kept.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* not persisted */
  }
}

const parseUnits = (value: string | null): Units => (value === 'imperial' ? value : 'metric');

const parseTheme = (value: string | null): ThemeChoice =>
  value === 'light' || value === 'dark' ? value : 'system';

/** <meta name="color-scheme"> drives `color-scheme` (index.css), and with it every light-dark(). */
function applyTheme(theme: ThemeChoice) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme === 'system' ? 'light dark' : theme;
}

/**
 * Units, theme (modern-web-guidance `dark-mode-toggle`: system by default, an override is stored
 * literally and removed on going back to system) and interface language. Both follow
 * changes made in another tab.
 */
export const usePreferences = defineStore('preferences', () => {
  const theme = ref<ThemeChoice>(parseTheme(read(THEME_KEY)));
  const locale = ref<Locale>(detectLocale(navigator.languages, read(LOCALE_KEY)));
  const units = ref<Units>(parseUnits(read(UNITS_KEY)));
  applyTheme(theme.value);

  function setTheme(choice: ThemeChoice) {
    theme.value = choice;
    write(THEME_KEY, choice === 'system' ? null : choice);
    applyTheme(choice);
  }

  function setLocale(choice: Locale) {
    locale.value = choice;
    write(LOCALE_KEY, choice);
  }

  function setUnits(choice: Units) {
    units.value = choice;
    write(UNITS_KEY, choice === 'metric' ? null : choice);
  }

  window.addEventListener('storage', (event) => {
    if (event.key === UNITS_KEY) units.value = parseUnits(event.newValue);
    if (event.key === THEME_KEY) {
      theme.value = parseTheme(event.newValue);
      applyTheme(theme.value);
    }
    if (event.key === LOCALE_KEY && LOCALES.includes(event.newValue as Locale)) {
      locale.value = event.newValue as Locale;
    }
  });

  return { theme, locale, units, setTheme, setLocale, setUnits };
});
