import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { usePreferences } from '../preferences';

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
  setActivePinia(createPinia());
});

describe('preferences', () => {
  it('follows the system theme and the browser language by default', () => {
    const prefs = usePreferences();
    expect(prefs.theme).toBe('system');
    expect(prefs.locale).toBe('en'); // jsdom reports navigator.languages = en-US
  });

  it('stores an explicit theme and drops the entry when going back to system', () => {
    const prefs = usePreferences();
    prefs.setTheme('dark');
    expect(localStorage.getItem('ta-color-scheme')).toBe('dark');
    expect(meta().content).toBe('dark');

    prefs.setTheme('system');
    expect(localStorage.getItem('ta-color-scheme')).toBeNull();
    expect(meta().content).toBe('light dark');
  });

  it('restores saved choices', () => {
    localStorage.setItem('ta-color-scheme', 'light');
    localStorage.setItem('ta-locale', 'en');
    const prefs = usePreferences();
    expect(prefs.theme).toBe('light');
    expect(prefs.locale).toBe('en');
  });

  it('ignores garbage in storage', () => {
    localStorage.setItem('ta-color-scheme', 'purple');
    expect(usePreferences().theme).toBe('system');
  });

  it('stores the language', () => {
    const prefs = usePreferences();
    prefs.setLocale('en');
    expect(prefs.locale).toBe('en');
    expect(localStorage.getItem('ta-locale')).toBe('en');
  });

  it('follows a change made in another tab', () => {
    const prefs = usePreferences();
    localStorage.setItem('ta-color-scheme', 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: 'ta-color-scheme', newValue: 'dark' }));
    expect(prefs.theme).toBe('dark');
    expect(meta().content).toBe('dark');

    window.dispatchEvent(new StorageEvent('storage', { key: 'ta-locale', newValue: 'en' }));
    expect(prefs.locale).toBe('en');
  });
});
