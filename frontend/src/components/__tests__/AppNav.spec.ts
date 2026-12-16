import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { DESTINATIONS } from '@/navigation';
import { useSync } from '@/stores/sync';
import { expectNoAxeViolations } from '@/test/axe';
import AppNav from '../AppNav.vue';

async function mount(path = '/trips', pinia = createPinia()) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: DESTINATIONS.map(({ name, to }) => ({
      name,
      path: to,
      component: { template: '<p/>' },
    })),
  });
  await router.push(path);
  const utils = render(AppNav, { global: { plugins: [router, pinia] } });
  return { ...utils, router };
}

describe('AppNav', () => {
  it('is one named navigation that marks the current page', async () => {
    const { container } = await mount('/map');
    const nav = screen.getByRole('navigation', { name: 'Główna nawigacja' });
    expect(within(nav).getByRole('link', { name: 'Mapa' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Wyprawy' })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('button', { name: 'Nowy wpis' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Więcej' })).toHaveAttribute(
      'aria-haspopup',
      'dialog',
    );
    await expectNoAxeViolations(container);
  });

  it('lists every destination once in the navigation', async () => {
    await mount();
    const nav = screen.getByRole('navigation', { name: 'Główna nawigacja' });
    const names = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent?.trim());
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(
      expect.arrayContaining(['Wyprawy', 'Mapa', 'Odkrywaj', 'Analityka', 'Ustawienia']),
    );
  });

  it('opens “More” as a sheet of the remaining destinations and closes it on navigation', async () => {
    const user = userEvent.setup();
    const { router } = await mount();
    await user.click(screen.getByRole('button', { name: 'Więcej' }));

    const sheet = screen.getByRole('dialog', { name: 'Więcej' });
    const links = within(sheet)
      .getAllByRole('link')
      .map((a) => a.textContent?.trim());
    expect(links).toEqual([
      'Profil',
      'Analityka',
      'Diagnostyka',
      'Ustawienia',
      'Polityka prywatności',
    ]);
    expect(screen.getByRole('button', { name: 'Więcej' })).toHaveAttribute('aria-expanded', 'true');

    await user.click(within(sheet).getByRole('link', { name: 'Ustawienia' }));
    await router.isReady();
    expect(router.currentRoute.value.path).toBe('/settings');
    expect(screen.getByRole('button', { name: 'Więcej' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('names what waits for upload on “More”, where the sync state lives on a phone', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    useSync().pending = 2;
    await mount('/trips', pinia);
    expect(
      screen.getByRole('button', { name: 'Więcej, niewysłane zmiany: 2' }),
    ).toBeInTheDocument();
  });
});
