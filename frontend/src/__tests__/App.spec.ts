import { render, screen } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import { createPinia } from 'pinia';

import router from '@/router';
import { expectNoAxeViolations } from '@/test/axe';
import App from '../App.vue';

describe('App', () => {
  it('renders the home route inside the main landmark, with a skip link', async () => {
    await router.push('/');
    const { container } = render(App, { global: { plugins: [router, createPinia()] } });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Trip Assistant' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1 }));
    expect(screen.getByRole('link', { name: 'Przejdź do treści' })).toHaveAttribute(
      'href',
      '#main',
    );
    await expectNoAxeViolations(container);
  });
});
