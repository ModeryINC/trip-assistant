import { Settings } from '@lucide/vue';
import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import IconButton from '../IconButton.vue';

describe('IconButton', () => {
  it('is named by its label, with a hidden icon', async () => {
    const { container } = render(IconButton, { props: { label: 'Ustawienia', icon: Settings } });

    expect(screen.getByRole('button', { name: 'Ustawienia' })).toHaveAttribute('type', 'button');
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await expectNoAxeViolations(container);
  });

  it('is not a toggle unless pressed is given', () => {
    render(IconButton, { props: { label: 'Mapa', icon: Settings } });
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-pressed');
  });

  it('reports a toggle state when pressed is given', () => {
    render(IconButton, { props: { label: 'Ciemny motyw', icon: Settings, pressed: false } });
    expect(screen.getByRole('button', { name: 'Ciemny motyw' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('emits click', async () => {
    const { emitted } = render(IconButton, { props: { label: 'X', icon: Settings } });
    await userEvent.setup().click(screen.getByRole('button'));
    expect(emitted('click')).toHaveLength(1);
  });

  it('renders custom content (a morphing icon) through the slot', () => {
    render(IconButton, { props: { label: 'Więcej' }, slots: { default: '<i data-testid="m" />' } });
    expect(screen.getByTestId('m')).toBeInTheDocument();
  });
});
