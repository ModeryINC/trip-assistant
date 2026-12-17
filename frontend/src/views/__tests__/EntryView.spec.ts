import { render, screen } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { useEntries, type EntryView as Entry } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import { expectNoAxeViolations } from '@/test/axe';
import EntryView from '../EntryView.vue';

const tarnica: Entry = {
  client_id: 'e',
  trip_client_id: 'b',
  title: 'Tarnica',
  body: 'Wschód słońca\nnad połoninami',
  lat: 49.0752,
  lng: 22.7262,
  accuracy: 8,
  altitude: 1346,
  tags: ['szczyt', 'świt'],
  taken_at: '2026-07-02T05:10:00Z',
  updated_at: '2026-07-02T05:10:00Z',
  weather: { temperature_c: 9.4, weather_code: 61, wind_kmh: 20.4 },
  photos: [{ id: 'p', url: 'blob:p', width: 1600, height: 1200 }],
};

async function setup(entry: Entry | null = tarnica) {
  setActivePinia(createPinia());
  const entries = useEntries();
  const remove = vi.fn<typeof entries.remove>(async () => {});
  Object.assign(entries, {
    remove,
    open: vi.fn<typeof entries.open>(async () => {
      entries.entries = entry ? [entry] : [];
      entries.loaded = true;
    }),
  });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
  });
  const utils = render(EntryView, {
    props: { id: 'b', entryId: 'e' },
    global: { plugins: [router] },
  });
  await screen.findByRole('heading', { level: 1 });
  return { ...utils, remove, router, user: userEvent.setup() };
}

describe('EntryView', () => {
  it('shows the note, photos and what the field recorded, with the weather credited', async () => {
    const { container } = await setup();
    expect(screen.getByRole('heading', { level: 1, name: 'Tarnica' })).toBeInTheDocument();
    expect(screen.getByText(/nad połoninami/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zdjęcie 1: Tarnica' })).toBeInTheDocument();
    expect(screen.getByText('49.07520, 22.72620 (±8 m)')).toBeInTheDocument();
    expect(screen.getByText('1346 m n.p.m.')).toBeInTheDocument();
    expect(screen.getByText(/9 °C, deszcz, wiatr 20 km\/h/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open-Meteo\.com/ })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
    expect(screen.getByText('szczyt, świt')).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it('opens the sheet to edit it', async () => {
    const { user } = await setup();
    await user.click(screen.getByRole('button', { name: 'Edytuj wpis' }));
    expect(useEntrySheet()).toMatchObject({ open: true, tripId: 'b', entryId: 'e' });
  });

  it('deletes only after a confirmation, then goes back to the trip', async () => {
    const { user, remove, router } = await setup();
    await user.click(screen.getByRole('button', { name: 'Usuń' }));
    const dialog = screen.getByRole('dialog', { name: 'Usunąć wpis „Tarnica”?' });
    expect(remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Usuń wpis' }));
    expect(dialog).toBeDefined();
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith('e'));
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/trips/b'));
  });

  it('says so when the entry is gone', async () => {
    setActivePinia(createPinia());
    const entries = useEntries();
    Object.assign(entries, {
      open: vi.fn<typeof entries.open>(async () => {
        entries.loaded = true;
      }),
    });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
    });
    render(EntryView, { props: { id: 'b', entryId: 'x' }, global: { plugins: [router] } });
    expect(
      await screen.findByRole('heading', { name: 'Nie ma takiego wpisu' }),
    ).toBeInTheDocument();
  });
});
