import { render, screen } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import { createPinia } from 'pinia';

import router from '@/router';
import { expectNoAxeViolations } from '@/test/axe';
import App from '../App.vue';

describe('App', () => {
  it('opens on trips, inside the main landmark beside the navigation, with a skip link', async () => {
    await router.push('/');
    expect(router.currentRoute.value.path).toBe('/trips');
    const { container } = render(App, { global: { plugins: [router, createPinia()] } });

    expect(await screen.findByRole('heading', { level: 1, name: 'Wyprawy' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1 }));
    expect(screen.getByRole('link', { name: 'Przejdź do treści' })).toHaveAttribute(
      'href',
      '#main',
    );
    expect(screen.getByRole('navigation', { name: 'Główna nawigacja' })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
