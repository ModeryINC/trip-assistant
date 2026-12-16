import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';

import { expectNoAxeViolations } from '@/test/axe';
import BaseCheckbox from '../BaseCheckbox.vue';
import BaseSwitch from '../BaseSwitch.vue';

const Host = defineComponent({
  components: { BaseCheckbox, BaseSwitch },
  setup: () => ({ gps: ref(true), weather: ref(false) }),
  template: `
    <BaseCheckbox v-model="weather">Dodaj pogodę</BaseCheckbox>
    <BaseSwitch v-model="gps" description="Pozycja z GPS telefonu">Zapisuj lokalizację</BaseSwitch>
    <output>{{ weather }}|{{ gps }}</output>`,
});

describe('BaseCheckbox and BaseSwitch', () => {
  it('are native, named by their text, and toggle by click on the label', async () => {
    const user = userEvent.setup();
    const { container } = render(Host);
    const checkbox = screen.getByRole('checkbox', { name: 'Dodaj pogodę' });
    const toggle = screen.getByRole('switch', { name: 'Zapisuj lokalizację' });

    expect(checkbox).not.toBeChecked();
    expect(toggle).toBeChecked();

    await user.click(screen.getByText('Dodaj pogodę'));
    await user.click(screen.getByText('Zapisuj lokalizację'));

    expect(screen.getByText('true|false')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('toggle with the space key', async () => {
    const user = userEvent.setup();
    render(Host);

    await user.tab();
    await user.keyboard(' ');
    await user.tab();
    await user.keyboard(' ');

    expect(screen.getByText('true|false')).toBeInTheDocument();
  });

  it('switch carries an optional description', () => {
    render(Host);
    expect(screen.getByRole('switch')).toHaveAccessibleDescription('Pozycja z GPS telefonu');
  });
});
