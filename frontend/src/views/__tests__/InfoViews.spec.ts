import { render, screen } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { expectNoAxeViolations } from '@/test/axe';
import NotFoundView from '../NotFoundView.vue';
import PrivacyView from '../PrivacyView.vue';

const router = () =>
  createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: {} }] });

describe('PrivacyView', () => {
  it('is a draft with its open parts marked, and the facts the app already fixes', async () => {
    const { container } = render(PrivacyView, { global: { plugins: [router()] } });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Polityka prywatności' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Wersja robocza/)).toBeInTheDocument();
    for (const name of [
      'Administrator danych',
      'Jakie dane przechowujemy',
      'Ciasteczka i pamięć przeglądarki',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    expect(screen.getByText(/jednego niezbędnego ciasteczka/)).toBeInTheDocument();
    expect(container.textContent).toContain('[PLACEHOLDER');
    await expectNoAxeViolations(container);
  });
});

describe('NotFoundView', () => {
  it('says the page does not exist and leads back', async () => {
    const { container } = render(NotFoundView, { global: { plugins: [router()] } });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Nie ma takiej strony' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do wypraw' })).toHaveAttribute('href', '/trips');
    await expectNoAxeViolations(container);
  });
});
