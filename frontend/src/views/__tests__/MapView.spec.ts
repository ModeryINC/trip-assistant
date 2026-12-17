import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { usePlaces, type Place } from '@/stores/places';
import { expectNoAxeViolations } from '@/test/axe';
import MapView from '../MapView.vue';

vi.mock('@/components/map/TripMap.vue', () => import('@/components/map/__tests__/TripMapStub'));

const place = (id: string, tripId: string, tripTitle: string, day: number): Place => ({
  id,
  tripId,
  tripTitle,
  lat: 49,
  lng: 22,
  label: id[0]!.toUpperCase() + id.slice(1),
  takenAt: `2026-07-0${day}T09:00:00Z`,
  accuracy: 8,
  altitude: null,
  photo: null,
});

async function setup(list: Place[]) {
  setActivePinia(createPinia());
  const places = usePlaces();
  Object.assign(places, {
    open: vi.fn<typeof places.open>(async () => {
      places.places = list;
      places.loaded = true;
    }),
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
  });
  await router.push('/map');
  const utils = render(MapView, { global: { plugins: [router] } });
  await screen.findByRole('heading', { level: 1, name: 'Mapa' });
  return { ...utils, router, user: userEvent.setup() };
}

const both = [
  place('tarnica', 'b', 'Bieszczady', 1),
  place('halicz', 'b', 'Bieszczady', 2),
  place('rysy', 't', 'Tatry', 3),
];

describe('MapView', () => {
  it('puts every place on the map and lists them beside it', async () => {
    const { container } = await setup(both);
    const map = await screen.findByRole('region', { name: 'Mapa wpisów' });
    expect(
      within(map)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Tarnica', 'Halicz', 'Rysy']);
    const list = screen.getByRole('region', { name: 'Miejsca na liście' });
    expect(within(list).getAllByRole('button')).toHaveLength(3);
    expect(within(list).getByRole('button', { name: /^Rysy,\s*Tatry/ })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('filters to one trip, kept in the address', async () => {
    const { user, router } = await setup(both);
    await user.selectOptions(screen.getByLabelText('Wyprawa'), 'Tatry');
    await vi.waitFor(() => expect(router.currentRoute.value.query).toEqual({ trip: 't' }));
    const list = screen.getByRole('region', { name: 'Miejsca na liście' });
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([expect.stringContaining('Rysy')]);
  });

  it('opens a place from the list, marked as the current one', async () => {
    const { user } = await setup(both);
    const list = screen.getByRole('region', { name: 'Miejsca na liście' });
    await user.click(within(list).getByRole('button', { name: /Halicz/ }));
    expect(within(list).getByRole('button', { name: /Halicz/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    // jsdom's window is 1024px wide: the details panel (phones get a sheet, see e2e)
    const panel = await screen.findByRole('region', { name: 'Halicz' });
    await vi.waitFor(() => expect(panel).toHaveFocus());
    expect(within(panel).getByRole('link', { name: 'Otwórz wpis' })).toHaveAttribute(
      'href',
      '/trips/b/entries/halicz',
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Halicz' })).not.toBeInTheDocument();
  });

  it('needs no filter for one trip', async () => {
    await setup([place('tarnica', 'b', 'Bieszczady', 1)]);
    expect(screen.queryByLabelText('Wyprawa')).not.toBeInTheDocument();
  });

  it('explains an empty map', async () => {
    await setup([]);
    expect(await screen.findByText('Mapa czeka na pierwsze miejsce')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Mapa wpisów' })).not.toBeInTheDocument();
  });
});
