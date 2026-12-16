import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import ActionMenu from '../ActionMenu.vue';

const items = [
  { id: 'edit', label: 'Edytuj' },
  { id: 'export', label: 'Eksportuj HTML' },
  { id: 'delete', label: 'Usuń', danger: true },
];

// Opening, arrow keys and focus return need a real browser: see e2e/components.spec.ts.
describe('ActionMenu', () => {
  it('is a labelled button that pops up a menu', async () => {
    const { container } = render(ActionMenu, { props: { label: 'Więcej akcji', items } });

    const trigger = screen.getByRole('button', { name: 'Więcej akcji' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expectNoAxeViolations(container);
  });

  it('names its items and reports the chosen one', async () => {
    const { emitted } = render(ActionMenu, { props: { label: 'Więcej akcji', items } });
    const menu = screen.getByRole('menu', { hidden: true });
    menu.parentElement!.showPopover();

    const remove = screen.getByRole('menuitem', { name: 'Usuń' });
    expect(remove).toHaveAttribute('data-danger');
    await userEvent.setup().click(remove);
    expect(emitted('select')).toEqual([['delete']]);
  });
});
