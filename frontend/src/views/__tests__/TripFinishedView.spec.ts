import { render, screen } from '@testing-library/vue';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrack, LocalTrip } from '@/services/db';
import { useEntries, type EntryView } from '@/stores/entries';
import { useTracks } from '@/stores/tracks';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import TripFinishedView from '../TripFinishedView.vue';

const bieszczady: LocalTrip = {
  client_id: 'b',
  title: 'Bieszczady',
  description: null,
  start_date: '2026-07-01',
  end_date: '2026-07-03',
  status: 'finished',
  visibility: 'private',
  updated_at: '2026-07-03T10:00:00Z',
};

const entry = (client_id: string, lat: number | null, photos = 0): EntryView => ({
  client_id,
  trip_client_id: 'b',
  title: client_id,
  body: null,
  lat,
  lng: lat === null ? null : 22.7,
  accuracy: null,
  altitude: null,
  tags: [],
  taken_at: '2026-07-02T08:00:00Z',
  updated_at: '2026-07-02T08:00:00Z',
  photos: Array.from({ length: photos }, (_, i) => ({
    id: `${client_id}${i}`,
    url: 'blob:x',
    width: 16,
    height: 12,
  })),
});

const track: LocalTrack = {
  client_id: 't',
  trip_client_id: 'b',
  name: 'Dzień 1',
  points: [
    [49.0, 22.5, 600, null],
    [49.05, 22.6, 1300, null],
  ],
  distance_m: 12_345,
  elevation_gain_m: 720,
  elevation_loss_m: 10,
  created_at: '2026-07-01T08:00:00Z',
  updated_at: '2026-07-01T08:00:00Z',
};

describe('TripFinishedView', () => {
  it('shows the trip in numbers, its route, and the way to its story', async () => {
    setActivePinia(createPinia());
    const trips = useTrips();
    trips.trips = [bieszczady];
    trips.loaded = true;
    const entries = useEntries();
    Object.assign(entries, {
      open: vi.fn<typeof entries.open>(async () => {
        entries.entries = [entry('Tarnica', 49.07, 2), entry('Notatka', null, 1)];
      }),
    });
    const tracks = useTracks();
    Object.assign(tracks, {
      open: vi.fn<typeof tracks.open>(async () => void (tracks.tracks = [track])),
    });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
    });
    const { container } = render(TripFinishedView, {
      props: { id: 'b' },
      global: { plugins: [router] },
    });
    await screen.findByRole('heading', { level: 1, name: 'Bieszczady' });
    await screen.findByText('12,3 km');

    const stats = Object.fromEntries(
      [...container.querySelectorAll('.finished__stat')].map((stat) => [
        stat.querySelector('dt')?.textContent,
        stat.querySelector('dd')?.textContent,
      ]),
    );
    expect(stats).toEqual({
      Dni: '3',
      Wpisy: '2',
      Zdjęcia: '3',
      Dystans: '12,3 km',
      Podejścia: '720 m',
    });
    expect(screen.getByRole('img', { name: 'Szkic trasy wyprawy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Generuj relację' })).toHaveAttribute(
      'href',
      '/trips/b/report',
    );
    await expectNoAxeViolations(container);
  });
});
