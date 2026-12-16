import { fireEvent, render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';

import { expectNoAxeViolations } from '@/test/axe';
import BaseInput from '../BaseInput.vue';
import BaseSelect from '../BaseSelect.vue';
import BaseTextarea from '../BaseTextarea.vue';
import FormField from '../FormField.vue';

const EmailField = defineComponent({
  components: { FormField, BaseInput },
  props: { error: { type: String, default: undefined } },
  setup: () => ({ email: ref('') }),
  template: `
    <form novalidate @submit.prevent>
      <FormField label="E-mail" hint="Na ten adres wyślemy link" error-message="Podaj poprawny e-mail" :error="error" v-slot="field">
        <BaseInput v-bind="field" v-model="email" type="email" required autocomplete="email" />
      </FormField>
      <button>Zapisz</button>
    </form>`,
});

describe('FormField with BaseInput', () => {
  it('labels the control and describes it with the hint above it', async () => {
    const { container } = render(EmailField);
    const input = screen.getByLabelText('E-mail');
    const hint = screen.getByText('Na ten adres wyślemy link');

    expect(input).toHaveAccessibleDescription('Na ten adres wyślemy link');
    expect(hint.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(container);
  });

  it('shows no error before the user has touched the field', () => {
    render(EmailField);

    expect(screen.queryByText('Podaj poprawny e-mail')).not.toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'false');
  });

  it('shows and links the error after leaving an invalid field, and clears it when fixed', async () => {
    const user = userEvent.setup();
    render(EmailField);
    const input = screen.getByLabelText('E-mail');

    await user.type(input, 'ala@');
    await user.tab();

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Podaj poprawny e-mail/);

    await user.type(input, 'example.com');

    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText('Podaj poprawny e-mail')).not.toBeInTheDocument();
  });

  it('shows the error when the form is submitted with an invalid field', async () => {
    render(EmailField);
    const input = screen.getByLabelText<HTMLInputElement>('E-mail');

    input.checkValidity();
    await fireEvent(input, new Event('invalid'));

    expect(await screen.findByText('Podaj poprawny e-mail')).toBeInTheDocument();
  });

  it('shows a server error straight away', () => {
    render(EmailField, { props: { error: 'Ten e-mail jest już zajęty' } });

    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription(
      /Ten e-mail jest już zajęty/,
    );
  });
});

describe('BaseTextarea and BaseSelect', () => {
  it('bind with v-model', async () => {
    const user = userEvent.setup();
    const Form = defineComponent({
      components: { FormField, BaseTextarea, BaseSelect },
      setup: () => ({ note: ref(''), visibility: ref('private') }),
      template: `
        <FormField label="Notatka" v-slot="field"><BaseTextarea v-bind="field" v-model="note" /></FormField>
        <FormField label="Widoczność" v-slot="field">
          <BaseSelect v-bind="field" v-model="visibility">
            <option value="private">Prywatna</option>
            <option value="public">Publiczna</option>
          </BaseSelect>
        </FormField>
        <output>{{ note }}|{{ visibility }}</output>`,
    });
    const { container } = render(Form);

    await user.type(screen.getByLabelText('Notatka'), 'Mgła nad połoniną');
    await user.selectOptions(screen.getByLabelText('Widoczność'), 'public');

    expect(screen.getByText('Mgła nad połoniną|public')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
