import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrip } from '@/services/db';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import TripsView from '../TripsView.vue';

const trip = (over: Partial<LocalTrip>): LocalTrip => ({
  client_id: 't',
  title: 'Wyprawa',
  description: null,
  start_date: null,
  end_date: null,
  status: 'active',
  visibility: 'private',
  updated_at: '2026-07-01T10:00:00Z',
  ...over,
});

const bieszczady = trip({
  client_id: 'b',
  title: 'Bieszczady',
  start_date: '2026-07-01',
  description: 'Połoniny',
});
const mazury = trip({
  client_id: 'm',
  title: 'Mazury kajakiem',
  status: 'finished',
  start_date: '2026-06-02',
  end_date: '2026-06-09',
});

async function setup(list: LocalTrip[], loaded = true) {
  setActivePinia(createPinia());
  const trips = useTrips();
  trips.trips = list;
  trips.loaded = loaded;
  const actions = {
    finish: vi.fn<typeof trips.finish>(async () => mazury),
    reopen: vi.fn<typeof trips.reopen>(async () => bieszczady),
    remove: vi.fn<typeof trips.remove>(async () => {}),
  };
  Object.assign(trips, actions);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/trips', component: TripsView },
      { path: '/trips/:id', component: { template: '<p/>' } },
      { path: '/trips/:id/edit', component: { template: '<p/>' } },
      { path: '/trips/:id/finished', component: { template: '<p/>' } },
      { path: '/trips/new', component: { template: '<p/>' } },
    ],
  });
  await router.push('/trips');
  const utils = render(TripsView, { global: { plugins: [router] } });
  return { ...utils, ...actions, router, user: userEvent.setup() };
}

/** jsdom runs no command invokers: show the card's menu popover the way the button would. */
function openMenu(card: HTMLElement, name: string) {
  expect(within(card).getByRole('button', { name })).toHaveAttribute('aria-haspopup', 'menu');
  within(card).getByRole('menu', { hidden: true }).parentElement!.showPopover();
}

describe('TripsView', () => {
  it('invites to the first trip when there is none', async () => {
    const { container } = await setup([]);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Pierwsza wyprawa czeka' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Nowa wyprawa' })[0]).toHaveAttribute(
      'href',
      '/trips/new',
    );
    expect(screen.queryByRole('region', { name: 'Podsumowanie' })).not.toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('shows a skeleton, not the empty state, until the trips are read', async () => {
    await setup([], false);
    expect(screen.queryByText('Pierwsza wyprawa czeka')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Wczytywanie wypraw');
  });

  it('puts the trip in progress first, to pick up where it was left', async () => {
    const { container } = await setup([bieszczady, mazury]);
    const current = screen.getByRole('region', { name: 'Trwa teraz' });
    expect(within(current).getByRole('link', { name: 'Bieszczady' })).toHaveAttribute(
      'href',
      '/trips/b',
    );
    expect(within(current).getByText(/Dzień \d+/)).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('sums up trips, entries, days and photos', async () => {
    await setup([bieszczady, mazury]);
    const summary = screen.getByRole('region', { name: 'Podsumowanie' });
    expect(
      within(summary)
        .getAllByRole('term')
        .map((el) => el.textContent),
    ).toEqual(['Wyprawy', 'Wpisy', 'Dni w terenie', 'Zdjęcia']);
    expect(within(summary).getAllByRole('definition')[0]).toHaveTextContent('2');
  });

  it('filters the list by status', async () => {
    const { user } = await setup([bieszczady, mazury]);
    const list = () => screen.getByRole('list', { name: 'Twoje wyprawy' });
    expect(within(list()).getAllByRole('article')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Zakończone' }));
    expect(screen.getByRole('button', { name: 'Zakończone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(list()).getAllByRole('article')).toHaveLength(1);
    expect(within(list()).getByRole('heading', { name: 'Mazury kajakiem' })).toBeInTheDocument();
  });

  it('finishes a trip from its menu and opens its close', async () => {
    const { user, finish, router } = await setup([bieszczady]);
    const card = within(screen.getByRole('list', { name: 'Twoje wyprawy' })).getByRole('article');
    openMenu(card, 'Więcej akcji: Bieszczady');
    await user.click(screen.getByRole('menuitem', { name: 'Zakończ wyprawę' }));
    expect(finish).toHaveBeenCalledWith('b');
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/trips/b/finished'));
  });

  it('asks before deleting, with Cancel focused, and deletes only on yes', async () => {
    const { user, remove } = await setup([mazury]);
    const card = within(screen.getByRole('list', { name: 'Twoje wyprawy' })).getByRole('article');
    openMenu(card, 'Więcej akcji: Mazury kajakiem');
    await user.click(screen.getByRole('menuitem', { name: 'Usuń' }));
    const dialog = await screen.findByRole('dialog', { name: 'Usunąć wyprawę „Mazury kajakiem”?' });
    expect(within(dialog).getByRole('button', { name: 'Anuluj' })).toHaveAttribute('autofocus');
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));
    expect(remove).not.toHaveBeenCalled();

    openMenu(card, 'Więcej akcji: Mazury kajakiem');
    await user.click(screen.getByRole('menuitem', { name: 'Usuń' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usuń wyprawę' }),
    );
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('m'));
  });
});
