import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrip } from '@/services/db';
import { useEntries, type EntryView } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import TripView from '../TripView.vue';

const bieszczady: LocalTrip = {
  client_id: 'b',
  title: 'Bieszczady',
  description: 'Połoniny w lipcu',
  start_date: '2026-07-01',
  end_date: '2026-07-05',
  status: 'finished',
  visibility: 'private',
  updated_at: '2026-07-05T10:00:00Z',
};

const entry = (
  client_id: string,
  title: string,
  taken_at: string,
  over: Partial<EntryView> = {},
) => ({
  client_id,
  trip_client_id: 'b',
  title,
  body: null,
  lat: null,
  lng: null,
  accuracy: null,
  altitude: null,
  tags: [],
  taken_at,
  updated_at: taken_at,
  photos: [],
  ...over,
});

async function setup(list: EntryView[], trips: LocalTrip[] = [bieszczady]) {
  setActivePinia(createPinia());
  const store = useTrips();
  store.trips = trips;
  store.loaded = true;
  const entries = useEntries();
  const open = vi.fn<typeof entries.open>(async () => {
    entries.entries = list;
    entries.loaded = true;
  });
  Object.assign(entries, { open });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
  });
  const utils = render(TripView, { props: { id: 'b' }, global: { plugins: [router] } });
  await screen.findByRole('heading', { level: 1 });
  return { ...utils, open, user: userEvent.setup() };
}

describe('TripView', () => {
  it('groups entries by day, numbered from the start of the trip', async () => {
    const { container, open } = await setup([
      entry('1', 'Wołosate', '2026-07-01T08:00:00'),
      entry('2', 'Tarnica', '2026-07-02T05:10:00', {
        body: 'Wschód słońca',
        weather: { temperature_c: 9.4, weather_code: 1, wind_kmh: 12 },
        photos: [1, 2, 3, 4].map((n) => ({
          id: `p${n}`,
          url: `blob:${n}`,
          width: 1600,
          height: 1200,
        })),
      }),
      entry('3', 'Halicz', '2026-07-02T11:30:00'),
    ]);
    expect(open).toHaveBeenCalledWith('b');
    const days = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(days).toEqual([
      expect.stringMatching(/^Dzień 1 · .*1 lipca 2026/),
      expect.stringMatching(/^Dzień 2 · /),
    ]);
    const second = screen.getByRole('region', { name: /Dzień 2/ });
    expect(
      within(second)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent?.trim()),
    ).toEqual(['Tarnica', 'Halicz']);
    expect(within(second).getByRole('link', { name: 'Tarnica' })).toHaveAttribute(
      'href',
      '/trips/b/entries/2',
    );
    expect(
      within(second).getByText('9 °C, częściowe zachmurzenie, wiatr 12 km/h'),
    ).toBeInTheDocument();
    expect(within(second).getByText('+1')).toBeInTheDocument(); // three thumbs and the rest counted
    await expectNoAxeViolations(container);
  });

  it('adds an entry to this trip', async () => {
    const { user } = await setup([]);
    expect(screen.getByText('Pierwszy wpis czeka')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Dodaj wpis' })[0]!);
    expect(useEntrySheet()).toMatchObject({ open: true, tripId: 'b', entryId: null });
  });

  it('says so when the trip is gone', async () => {
    setActivePinia(createPinia());
    const trips = useTrips();
    trips.loaded = true;
    const entries = useEntries();
    Object.assign(entries, { open: vi.fn<typeof entries.open>(async () => {}) });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
    });
    render(TripView, { props: { id: 'x' }, global: { plugins: [router] } });
    expect(
      await screen.findByRole('heading', { name: 'Nie ma takiej wyprawy' }),
    ).toBeInTheDocument();
  });
});
