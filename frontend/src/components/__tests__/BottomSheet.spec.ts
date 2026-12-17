import { render, screen } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import BottomSheet from '../BottomSheet.vue';

// Swipe, snap and slide-out need real layout: see e2e/components.spec.ts.
describe('BottomSheet', () => {
  it('stays closed until opened', () => {
    render(BottomSheet, { props: { title: 'Filtry trasy' } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens as a dialog named by its title, with a close button', async () => {
    const { container } = render(BottomSheet, {
      props: { title: 'Filtry trasy', open: true },
      slots: {
        default: '<p>Pokaż tylko wpisy ze zdjęciami.</p>',
        footer: '<button>Pokaż</button>',
      },
    });

    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const sheet = screen.getByRole('dialog', { name: 'Filtry trasy' });
    expect(sheet).toHaveTextContent('Pokaż tylko wpisy ze zdjęciami.');
    expect(screen.getByRole('button', { name: 'Zamknij' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Pokaż' })).toBeVisible();
    await expectNoAxeViolations(container);
  });

  // A button that hides itself when pressed (“Ustal pozycję” while locating) is gone from the
  // page by the time the click reaches the dialog: it was still a tap inside the sheet.
  it('stays open when a control inside removes itself on click', async () => {
    render(BottomSheet, {
      props: { title: 'Nowy wpis', open: true },
      slots: { default: '<button onclick="this.remove()">Ustal pozycję</button>' },
    });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    screen.getByRole('button', { name: 'Ustal pozycję' }).click();
    expect(screen.getByRole('dialog', { name: 'Nowy wpis' })).toBeInTheDocument();
  });
});
