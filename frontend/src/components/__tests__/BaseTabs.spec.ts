import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';

import { expectNoAxeViolations } from '@/test/axe';
import BaseTabs from '../BaseTabs.vue';

const Host = {
  components: { BaseTabs },
  setup: () => ({
    selected: ref('timeline'),
    tabs: [
      { id: 'timeline', label: 'Oś czasu' },
      { id: 'map', label: 'Mapa' },
      { id: 'photos', label: 'Zdjęcia' },
    ],
  }),
  template: `
    <BaseTabs v-model="selected" label="Widok wyprawy" :tabs="tabs">
      <template #timeline><p>Dzień 1: Wołosate</p></template>
      <template #map><p>Mapa trasy</p></template>
      <template #photos><p>12 zdjęć</p></template>
    </BaseTabs>`,
};

describe('BaseTabs', () => {
  it('is a named tablist with the selected tab and its panel shown', async () => {
    const { container } = render(Host);

    expect(screen.getByRole('tablist', { name: 'Widok wyprawy' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Oś czasu' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Mapa' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel', { name: 'Oś czasu' })).toHaveTextContent('Dzień 1');
    expect(screen.getByText('Mapa trasy').closest('[role=tabpanel]')).toHaveAttribute('hidden');
    await expectNoAxeViolations(container);
  });

  it('selects a tab on click', async () => {
    render(Host);
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Zdjęcia' }));

    expect(screen.getByRole('tab', { name: 'Zdjęcia' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Zdjęcia' })).toHaveTextContent('12 zdjęć');
  });

  it('is one Tab stop; arrows, Home and End move the selection', async () => {
    const user = userEvent.setup();
    render(Host);

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Oś czasu' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Mapa' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Mapa' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Zdjęcia' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}'); // wraps
    expect(screen.getByRole('tab', { name: 'Oś czasu' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Zdjęcia' })).toHaveAttribute('aria-selected', 'true');

    await user.tab(); // leaves the tablist for the panel
    expect(screen.getByRole('tabpanel', { name: 'Zdjęcia' })).toHaveFocus();
  });
});
