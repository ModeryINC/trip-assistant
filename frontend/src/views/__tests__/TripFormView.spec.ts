import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrip } from '@/services/db';
import { useToasts } from '@/stores/toasts';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import TripFormView from '../TripFormView.vue';

const bieszczady: LocalTrip = {
  client_id: 't1',
  title: 'Bieszczady',
  description: 'Połoniny',
  start_date: '2026-07-01',
  end_date: '2026-07-05',
  status: 'active',
  visibility: 'private',
  updated_at: '2026-07-01T10:00:00Z',
};

async function setup(id?: string, existing: LocalTrip[] = []) {
  setActivePinia(createPinia());
  const trips = useTrips();
  trips.trips = existing;
  trips.loaded = true;
  const create = vi.fn<typeof trips.create>(async (fields) => ({
    ...bieszczady,
    ...fields,
    client_id: 'new',
  }));
  const update = vi.fn<typeof trips.update>(async () => bieszczady);
  Object.assign(trips, { create, update });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/trips', component: { template: '<p>dashboard</p>' } },
      { path: '/trips/new', component: TripFormView },
      { path: '/trips/:id/edit', component: TripFormView, props: true },
      { path: '/trips/:id', component: { template: '<p>trip</p>' } },
    ],
  });
  await router.push(id ? `/trips/${id}/edit` : '/trips/new');
  const utils = render(TripFormView, { props: { id }, global: { plugins: [router] } });
  return { ...utils, create, update, router, user: userEvent.setup() };
}

describe('TripFormView – new trip', () => {
  it('creates a trip from what was filled in and goes back to the trips', async () => {
    const { create, router, user, container } = await setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Nowa wyprawa' })).toBeInTheDocument();
    await expectNoAxeViolations(container);

    await user.type(screen.getByLabelText('Nazwa'), '  Bieszczady  ');
    await user.type(screen.getByLabelText(/Początek/), '2026-07-01');
    await user.click(screen.getByRole('radio', { name: 'Każdy z linkiem' }));
    await user.click(screen.getByRole('button', { name: 'Utwórz wyprawę' }));

    expect(create).toHaveBeenCalledWith({
      title: 'Bieszczady',
      description: null,
      start_date: '2026-07-01',
      end_date: null,
      visibility: 'link',
    });
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/trips'));
    expect(useToasts().toasts.at(-1)).toMatchObject({
      message: 'Utworzono wyprawę „Bieszczady”',
      tone: 'success',
    });
  });

  it('starts private, and marks which fields are optional', async () => {
    await setup();
    expect(screen.getByRole('radio', { name: 'Tylko ja' })).toBeChecked();
    expect(screen.getByLabelText('Nazwa')).toBeRequired();
    expect(screen.getByLabelText('Opis (opcjonalnie)')).not.toBeRequired();
  });

  it('needs a name', async () => {
    const { create, user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Utwórz wyprawę' }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nazwa')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Podaj nazwę wyprawy.')).toBeInTheDocument();
  });

  it('does not let the trip end before it starts', async () => {
    const { create, user } = await setup();
    await user.type(screen.getByLabelText('Nazwa'), 'Tatry');
    await user.type(screen.getByLabelText(/Początek/), '2026-07-05');
    const end = screen.getByLabelText(/Koniec/);
    expect(end).toHaveAttribute('min', '2026-07-05');
    await user.type(end, '2026-07-01');
    await user.click(screen.getByRole('button', { name: 'Utwórz wyprawę' }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByText('Koniec nie może być przed początkiem.')).toBeInTheDocument();
  });

  it('sends once however often it is pressed', async () => {
    const { create, user } = await setup();
    await user.type(screen.getByLabelText('Nazwa'), 'Tatry');
    let finish!: () => void;
    create.mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve({ ...bieszczady }))),
    );
    const submit = screen.getByRole('button', { name: 'Utwórz wyprawę' });
    await user.click(submit);
    await user.click(submit); // still saving
    expect(submit).toHaveAttribute('aria-busy', 'true');
    finish();
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe('TripFormView – editing', () => {
  it('starts from the stored trip, saves the changes and opens the trip', async () => {
    const { update, user, router } = await setup('t1', [bieszczady]);
    expect(screen.getByRole('link', { name: 'Anuluj' })).toHaveAttribute('href', '/trips/t1');
    expect(screen.getByRole('heading', { level: 1, name: 'Edytuj wyprawę' })).toBeInTheDocument();
    const name = screen.getByLabelText('Nazwa');
    expect(name).toHaveValue('Bieszczady');
    expect(screen.getByLabelText(/Koniec/)).toHaveValue('2026-07-05');

    await user.clear(name);
    await user.type(name, 'Bieszczady 2026');
    await user.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(update).toHaveBeenCalledWith('t1', {
      title: 'Bieszczady 2026',
      description: 'Połoniny',
      start_date: '2026-07-01',
      end_date: '2026-07-05',
      visibility: 'private',
    });
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/trips/t1'));
  });

  it('says so when the trip does not exist (deleted on another device)', async () => {
    await setup('gone', [bieszczady]);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Nie ma takiej wyprawy' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do wypraw' })).toHaveAttribute('href', '/trips');
  });
});
