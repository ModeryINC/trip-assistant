import { describe, expect, it } from 'vitest';

import { createAppI18n, detectLocale, setLocale } from '..';
import en from '../locales/en';
import pl from '../locales/pl';

/** Every leaf key of a nested message object, as dotted paths. */
const keys = (messages: object, prefix = ''): string[] =>
  Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' ? keys(value as object, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

describe('i18n', () => {
  it('has the same keys in Polish and English', () => {
    expect(keys(en).sort()).toEqual(keys(pl).sort());
  });

  it('has no empty translations', () => {
    const valueAt = (m: object, key: string) =>
      key.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m);
    const empty = (m: object) => keys(m).filter((k) => !valueAt(m, k));
    expect(empty(pl)).toEqual([]);
    expect(empty(en)).toEqual([]);
  });

  it('picks a saved choice first, then the first supported browser language, then Polish', () => {
    expect(detectLocale(['en-GB', 'pl'], 'pl')).toBe('pl');
    expect(detectLocale(['de-DE', 'en-US', 'pl'])).toBe('en');
    expect(detectLocale(['pl-PL'])).toBe('pl');
    expect(detectLocale(['de', 'fr'])).toBe('pl');
    expect(detectLocale(['en'], 'xx')).toBe('en'); // an unknown saved value is ignored
  });

  it('switches the language of the page with the messages', () => {
    const i18n = createAppI18n('pl');
    expect(i18n.global.t('common.close')).toBe('Zamknij');

    setLocale(i18n, 'en');
    expect(i18n.global.t('common.close')).toBe('Close');
    expect(document.documentElement.lang).toBe('en');
  });

  it('formats dates and distances for the chosen language', () => {
    const i18n = createAppI18n('pl');
    const date = new Date(2026, 6, 2);
    expect(i18n.global.d(date, 'day')).toBe('2 lipca 2026');
    expect(i18n.global.n(12.34, 'distance')).toBe('12,3 km');

    setLocale(i18n, 'en');
    expect(i18n.global.d(date, 'day')).toBe('July 2, 2026');
    expect(i18n.global.n(12.34, 'distance')).toBe('12.3 km');
  });
});
