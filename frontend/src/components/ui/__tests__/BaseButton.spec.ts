import { Plus } from '@lucide/vue';
import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import BaseButton from '../BaseButton.vue';

describe('BaseButton', () => {
  it('is a real button named by its text, type=button unless told otherwise', () => {
    render(BaseButton, { slots: { default: 'Nowa wyprawa' } });

    expect(screen.getByRole('button', { name: 'Nowa wyprawa' })).toHaveAttribute('type', 'button');
  });

  it('can submit a form', () => {
    render(BaseButton, { props: { type: 'submit' }, slots: { default: 'Zapisz' } });
    expect(screen.getByRole('button')).toHaveAttribute('type', 'submit');
  });

  it('works from the keyboard', async () => {
    const user = userEvent.setup();
    const { emitted } = render(BaseButton, { slots: { default: 'Dodaj wpis' } });

    await user.tab();
    expect(screen.getByRole('button')).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    expect(emitted('click')).toHaveLength(2);
  });

  it('while loading stays focusable and named but ignores clicks', async () => {
    const user = userEvent.setup();
    const { emitted } = render(BaseButton, {
      props: { loading: true },
      slots: { default: 'Generuj relację' },
    });
    const button = screen.getByRole('button', { name: 'Generuj relację' });

    await user.click(button);

    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(emitted('click')).toBeUndefined();
  });

  it('disabled buttons cannot be activated', async () => {
    const user = userEvent.setup();
    const { emitted } = render(BaseButton, {
      props: { disabled: true },
      slots: { default: 'Usuń' },
    });

    await user.click(screen.getByRole('button'));

    expect(screen.getByRole('button')).toBeDisabled();
    expect(emitted('click')).toBeUndefined();
  });

  it('shows a decorative leading icon and exposes variant and size', () => {
    const { container } = render(BaseButton, {
      props: { variant: 'primary', size: 'sm', icon: Plus },
      slots: { default: 'Dodaj wpis' },
    });
    const button = screen.getByRole('button', { name: 'Dodaj wpis' });

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button).toHaveAttribute('data-variant', 'primary');
    expect(button).toHaveAttribute('data-size', 'sm');
  });

  it('has no axe violations in every variant', async () => {
    for (const variant of ['primary', 'secondary', 'neutral', 'ghost', 'danger'] as const) {
      const { container, unmount } = render(BaseButton, {
        props: { variant },
        slots: { default: variant },
      });
      await expectNoAxeViolations(container);
      unmount();
    }
  });
});
