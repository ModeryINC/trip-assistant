import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Summary } from '@/services/analytics/summarize';
import { useAnalytics } from '@/stores/analytics';
import { usePreferences } from '@/stores/preferences';
import { expectNoAxeViolations } from '@/test/axe';
import AnalyticsView from '../AnalyticsView.vue';

const summary: Summary = {
  totals: { trips: 3, entries: 14, days: 9, photos: 21, distance_m: 52_400, climb_m: 1_830 },
  months: Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    entries: i === 6 ? 9 : i === 11 ? 5 : 0,
  })),
  trips: [
    { client_id: 'm', title: 'Mazury kajakiem', distance_m: 40_000, climb_m: 30 },
    { client_id: 'b', title: 'Bieszczady', distance_m: 12_400, climb_m: 1_800 },
  ],
};

async function setup(data: Summary | null) {
  setActivePinia(createPinia());
  const analytics = useAnalytics();
  const open = vi.fn<typeof analytics.open>(async () => {
    analytics.summary = data;
    analytics.loaded = true;
  });
  Object.assign(analytics, { open });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
  });
  const utils = render(AnalyticsView, { global: { plugins: [router] } });
  await screen.findByRole('heading', { level: 1, name: 'Analityka' });
  return { ...utils, open, user: userEvent.setup() };
}

beforeEach(() => localStorage.clear());

describe('AnalyticsView', () => {
  it('shows the totals, activity by month and distance by trip, each with a table', async () => {
    const { container, open } = await setup(summary);
    expect(open).toHaveBeenCalledOnce();
    const tile = (name: string) =>
      screen.getByText(name, { selector: 'dt' }).parentElement!.querySelector('dd')!.textContent;
    expect(await screen.findByText('Dni w terenie')).toBeInTheDocument();
    expect([tile('Wyprawy'), tile('Wpisy'), tile('Dystans'), tile('Podejścia')]).toEqual([
      '3',
      '14',
      '52,4 km',
      '1830 m',
    ]);

    const months = screen.getByRole('region', { name: 'Aktywność w czasie' });
    expect(within(months).getByRole('slider', { name: /Wpisy w ostatnich 12/ })).toHaveAttribute(
      'aria-valuetext',
      'grudzień 2026: Wpisy: 5',
    );
    const rows = within(months).getAllByRole('row');
    expect(rows).toHaveLength(13);
    expect(rows[7]).toHaveTextContent('lipiec 20269');

    const distance = screen.getByRole('list', { name: 'Dystans według wypraw' });
    expect(
      within(distance)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Mazury kajakiem40,0 km', 'Bieszczady12,4 km']);
    expect(within(distance).getByRole('link', { name: 'Bieszczady' })).toHaveAttribute(
      'href',
      '/trips/b',
    );
    await expectNoAxeViolations(container);
  });

  it('moves through the months with the arrow keys', async () => {
    const { user } = await setup(summary);
    const slider = await screen.findByRole('slider');
    slider.focus();
    await user.keyboard('{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuetext', 'listopad 2026: Wpisy: 0');
    await user.keyboard('{Home}');
    expect(slider).toHaveAttribute('aria-valuenow', '0');
  });

  it('follows the units chosen in Settings', async () => {
    usePreferences().setUnits('imperial');
    localStorage.setItem('ta-units', 'imperial');
    await setup(summary);
    expect(await screen.findByText('32,6 mili')).toBeInTheDocument();
  });

  it('invites to a first trip when there is nothing to count', async () => {
    await setup({ ...summary, totals: { ...summary.totals, trips: 0 }, trips: [] });
    expect(await screen.findByText('Nie ma jeszcze czego liczyć')).toBeInTheDocument();
  });
});
