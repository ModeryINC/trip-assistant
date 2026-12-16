import { Check, Plus } from '@lucide/vue';
import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import MenuMorphIcon from '../MenuMorphIcon.vue';
import MorphIcon from '../MorphIcon.vue';

describe('MorphIcon', () => {
  it('keeps both shapes, hidden from assistive tech, and marks which one shows', async () => {
    const { container, rerender } = render(MorphIcon, {
      props: { from: Plus, to: Check, active: false },
    });
    const root = container.firstElementChild!;

    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.querySelectorAll('svg')).toHaveLength(2);
    expect(root).toHaveAttribute('data-state', 'from');

    await rerender({ from: Plus, to: Check, active: true });
    expect(root).toHaveAttribute('data-state', 'to');
  });
});

describe('MenuMorphIcon', () => {
  it('draws three lines that become a cross when open', async () => {
    const { container, rerender } = render(MenuMorphIcon, { props: { open: false } });
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.querySelectorAll('line')).toHaveLength(3);
    expect(svg).toHaveAttribute('data-state', 'closed');

    await rerender({ open: true });
    expect(svg).toHaveAttribute('data-state', 'open');
  });
});
