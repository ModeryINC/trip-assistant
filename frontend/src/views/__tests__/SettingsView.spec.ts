import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { usePreferences } from '@/stores/preferences';
import { expectNoAxeViolations } from '@/test/axe';
import SettingsView from '../SettingsView.vue';

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe('SettingsView', () => {
  it('offers language and a three-state theme, the system option saying what it is now', async () => {
    const { container } = render(SettingsView);
    expect(screen.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();
    expect(screen.getByRole('radiogroup', { name: 'Język' })).toBeVisible();
    const system = screen.getByRole('radio', { name: 'Systemowy' });
    expect(system).toBeChecked();
    expect(system).toHaveAccessibleDescription('teraz: Jasny'); // jsdom: no dark preference
    await expectNoAxeViolations(container);
  });

  it('applies and keeps the choices', async () => {
    const user = userEvent.setup();
    render(SettingsView);
    await user.click(screen.getByRole('radio', { name: 'Ciemny' }));
    await user.click(screen.getByRole('radio', { name: 'English' }));

    const prefs = usePreferences();
    expect(prefs.theme).toBe('dark');
    expect(prefs.locale).toBe('en');
  });

  it('switches units, kept for the next visit', async () => {
    const user = userEvent.setup();
    render(SettingsView);
    expect(screen.getByRole('radio', { name: 'Metryczne' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Imperialne' }));
    expect(usePreferences().units).toBe('imperial');
    expect(localStorage.getItem('ta-units')).toBe('imperial');
  });
});
