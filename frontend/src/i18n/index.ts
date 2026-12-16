import { createI18n } from 'vue-i18n';

import en from './locales/en';
import pl from './locales/pl';

export const LOCALES = ['pl', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

/** A saved choice wins; then the first browser language we speak; then Polish. */
export function detectLocale(languages: readonly string[], saved?: string | null): Locale {
  if (isLocale(saved)) return saved;
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return 'pl';
}

// Dates and numbers go through Intl, so each language gets its own order and separators.
const datetime = {
  day: { day: 'numeric', month: 'long', year: 'numeric' },
  dayShort: { day: 'numeric', month: 'short' },
  time: { hour: '2-digit', minute: '2-digit' },
} as const;
const number = {
  distance: { style: 'unit', unit: 'kilometer', maximumFractionDigits: 1 },
  elevation: { style: 'unit', unit: 'meter', maximumFractionDigits: 0 },
} as const;

export function createAppI18n(locale: Locale) {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: 'pl',
    messages: { pl, en },
    datetimeFormats: { pl: datetime, en: datetime },
    numberFormats: { pl: number, en: number },
  });
}

type AppI18n = ReturnType<typeof createAppI18n>;

/** Switch the messages and the page language (screen readers and hyphenation follow `lang`). */
export function setLocale(i18n: AppI18n, locale: Locale) {
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
}
