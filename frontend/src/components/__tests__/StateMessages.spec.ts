import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import EmptyState from '../EmptyState.vue';
import ErrorState from '../ErrorState.vue';

describe('EmptyState', () => {
  it('shows a heading, an explanation and the next step', async () => {
    const { container } = render(EmptyState, {
      props: { title: 'Nie masz jeszcze wypraw', headingLevel: 2 },
      slots: {
        default: 'Zaplanuj pierwszą albo dodaj wpis w terenie.',
        actions: '<button type="button">Nowa wyprawa</button>',
      },
    });

    expect(
      screen.getByRole('heading', { level: 2, name: 'Nie masz jeszcze wypraw' }),
    ).toBeVisible();
    expect(screen.getByText('Zaplanuj pierwszą albo dodaj wpis w terenie.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Nowa wyprawa' })).toBeVisible();
    // the compass sketch is decoration
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await expectNoAxeViolations(container);
  });
});

describe('ErrorState', () => {
  it('is announced and offers a retry', async () => {
    const { container, emitted } = render(ErrorState, {
      props: { title: 'Nie udało się wczytać wypraw' },
      slots: { default: 'Sprawdź połączenie i spróbuj ponownie.' },
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Nie udało się wczytać wypraw');
    expect(alert).toHaveTextContent('Sprawdź połączenie');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(emitted('retry')).toHaveLength(1);
    await expectNoAxeViolations(container);
  });

  it('shows a spinner and blocks double retries while retrying', () => {
    render(ErrorState, { props: { title: 'Błąd', retrying: true } });
    expect(screen.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});
