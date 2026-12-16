import { MapPin } from '@lucide/vue';
import { render } from '@testing-library/vue';
import { describe, expect, it } from 'vitest';

import BaseIcon from '../BaseIcon.vue';

describe('BaseIcon', () => {
  it('is decorative by default: hidden from assistive tech', () => {
    const { container } = render(BaseIcon, { props: { icon: MapPin } });
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).not.toHaveAttribute('role');
  });

  it('becomes an image with a name when labelled', () => {
    const { getByRole } = render(BaseIcon, { props: { icon: MapPin, label: 'Pinezka' } });

    expect(getByRole('img', { name: 'Pinezka' })).not.toHaveAttribute('aria-hidden');
  });

  it.each([16, 20, 24] as const)('renders at %ipx with the 1.75 outline stroke', (size) => {
    const { container } = render(BaseIcon, { props: { icon: MapPin, size } });
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('width', String(size));
    expect(svg).toHaveAttribute('stroke-width', '1.75');
  });
});
