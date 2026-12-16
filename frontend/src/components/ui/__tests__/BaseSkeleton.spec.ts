import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import BaseSkeleton from '../BaseSkeleton.vue';
import BaseSpinner from '../BaseSpinner.vue';

describe('BaseSkeleton', () => {
  it.each(['text', 'block', 'circle'] as const)('is a hidden %s placeholder', (shape) => {
    const { container } = render(BaseSkeleton, { props: { shape } });
    const el = container.firstElementChild!;

    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveAttribute('data-shape', shape);
  });
});

describe('BaseSpinner', () => {
  it('is decorative inside a busy owner', () => {
    const { container } = render(BaseSpinner);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces itself when it stands alone with a label', () => {
    const { getByRole } = render(BaseSpinner, { props: { label: 'Ładowanie wypraw' } });
    expect(getByRole('status', { name: 'Ładowanie wypraw' })).toBeInTheDocument();
  });
});
