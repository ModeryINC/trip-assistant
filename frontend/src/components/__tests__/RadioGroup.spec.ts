import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { expectNoAxeViolations } from '@/test/axe';
import RadioGroup from '../RadioGroup.vue';

const options = [
  { value: 'system', label: 'Systemowy', hint: 'teraz: jasny' },
  { value: 'light', label: 'Jasny' },
  { value: 'dark', label: 'Ciemny' },
];

describe('RadioGroup', () => {
  it('is a named group of native radios with the current value checked', async () => {
    const { container } = render(RadioGroup, {
      props: { legend: 'Motyw', options, modelValue: 'light' },
    });
    const group = screen.getByRole('radiogroup', { name: 'Motyw' });
    expect(group).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Jasny' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Systemowy' })).toHaveAccessibleDescription(
      'teraz: jasny',
    );
    await expectNoAxeViolations(container);
  });

  it('reports the chosen value', async () => {
    const { emitted } = render(RadioGroup, {
      props: { legend: 'Motyw', options, modelValue: 'light' },
    });
    await userEvent.setup().click(screen.getByText('Ciemny'));
    expect(emitted('update:modelValue')).toEqual([['dark']]);
  });
});
