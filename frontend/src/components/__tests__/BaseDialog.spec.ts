import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';

import { expectNoAxeViolations } from '@/test/axe';
import BaseDialog from '../BaseDialog.vue';

const Host = {
  components: { BaseDialog },
  setup() {
    const open = ref(false);
    const result = ref('');
    return { open, result };
  },
  template: `
    <button type="button" @click="open = true">Usuń wyprawę</button>
    <p data-testid="result">{{ result }}</p>
    <BaseDialog v-model:open="open" title="Usunąć wyprawę?" @close="result = $event || 'dismissed'">
      <p>Wpisy i zdjęcia znikną z tego urządzenia.</p>
      <template #actions>
        <button value="cancel" autofocus>Anuluj</button>
        <button value="delete">Usuń</button>
      </template>
    </BaseDialog>`,
};

describe('BaseDialog', () => {
  it('stays closed until opened', () => {
    render(Host);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens as a dialog named by its title, with a close button', async () => {
    const { container } = render(Host);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Usuń wyprawę' }));

    const dialog = screen.getByRole('dialog', { name: 'Usunąć wyprawę?' });
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByRole('heading', { level: 1, name: 'Usunąć wyprawę?' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Zamknij' })).toBeVisible();
    await expectNoAxeViolations(container);
  });

  it('reports which action closed it', async () => {
    const user = userEvent.setup();
    render(Host);
    await user.click(screen.getByRole('button', { name: 'Usuń wyprawę' }));
    await user.click(screen.getByRole('button', { name: 'Usuń' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('result')).toHaveTextContent('delete');
  });

  it('closes without a choice from the close button', async () => {
    const user = userEvent.setup();
    render(Host);
    await user.click(screen.getByRole('button', { name: 'Usuń wyprawę' }));
    await user.click(screen.getByRole('button', { name: 'Zamknij' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('result')).toHaveTextContent('dismissed');
  });

  it('lets clicking outside close it only when dismissible', () => {
    render(BaseDialog, { props: { open: true, title: 'Filtry' } });
    expect(screen.getByRole('dialog')).toHaveAttribute('closedby', 'any');
  });

  it('keeps destructive confirmations open on outside clicks', () => {
    render(BaseDialog, { props: { open: true, title: 'Usunąć?', dismissible: false } });
    expect(screen.getByRole('dialog')).toHaveAttribute('closedby', 'closerequest');
  });
});
