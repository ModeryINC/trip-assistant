import { render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrip } from '@/services/db';
import { useEntries } from '@/stores/entries';
import { useReports, type Report } from '@/stores/reports';
import { useToasts } from '@/stores/toasts';
import { useTracks } from '@/stores/tracks';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import ReportView from '../ReportView.vue';

const bieszczady: LocalTrip = {
  client_id: 'b',
  id: 'srv-b',
  title: 'Bieszczady',
  description: null,
  start_date: '2026-07-01',
  end_date: '2026-07-05',
  status: 'finished',
  visibility: 'link',
  updated_at: '2026-07-05T10:00:00Z',
};

const story: Report = {
  title: 'Połoniny we mgle',
  sections: [
    { heading: 'Wołosate', body: 'Start o świcie.' },
    { heading: 'Tarnica', body: 'Wiatr na szczycie.' },
  ],
  status: 'draft',
  model: 'gemini',
  updated_at: '2026-07-06T10:00:00Z',
};

async function setup(saved: Report | null, trip: LocalTrip = bieszczady) {
  setActivePinia(createPinia());
  const trips = useTrips();
  trips.trips = [trip];
  trips.loaded = true;
  const entries = useEntries();
  Object.assign(entries, {
    open: vi.fn<typeof entries.open>(async () => void (entries.loaded = true)),
  });
  const tracks = useTracks();
  Object.assign(tracks, { open: vi.fn<typeof tracks.open>(async () => {}) });
  const reports = useReports();
  const open = vi.fn<typeof reports.open>(async () => {
    reports.report = saved;
    reports.quota = { tokens: 11, capacity: 12, next_token_in: 4800 };
  });
  const generate = vi.fn<typeof reports.generate>(async () => {
    reports.report = story;
  });
  const edit = vi.fn<typeof reports.edit>(async (changes) => {
    reports.report = { ...reports.report!, ...changes };
  });
  const save = vi.fn<typeof reports.save>(async () => {});
  Object.assign(reports, { open, generate, edit, save });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', component: { template: '<p/>' } }],
  });
  const utils = render(ReportView, { props: { id: 'b' }, global: { plugins: [router] } });
  await screen.findByRole('heading', { level: 1, name: 'Relacja z wyprawy' });
  return { ...utils, open, generate, edit, save, user: userEvent.setup() };
}

describe('ReportView', () => {
  it('offers to write the story, says what AI gets and how many are left', async () => {
    const { container, open, generate, user } = await setup(null);
    expect(open).toHaveBeenCalledWith('b', 'srv-b');
    expect(
      await screen.findByText(/Zostało relacji: 11 z 12 · Kolejna za 1 godz\. 20 min/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bez zdjęć i dokładnych miejsc/)).toBeInTheDocument();
    await expectNoAxeViolations(container);
    await user.click(screen.getByRole('button', { name: 'Generuj relację' }));
    expect(generate).toHaveBeenCalledWith('pl', undefined);
    expect(await screen.findByRole('textbox', { name: 'Tytuł' })).toHaveValue('Połoniny we mgle');
  });

  it('edits the story, keeps it at once and saves it when typing stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { edit, save, container } = await setup(story);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const title = await screen.findByRole('textbox', { name: 'Tytuł' });
    await user.type(title, '!');
    expect(edit).toHaveBeenLastCalledWith({ title: 'Połoniny we mgle!' });
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1500);
    expect(save).toHaveBeenCalledOnce();

    await user.type(screen.getByRole('textbox', { name: 'Treść części 2' }), ' Zimno.');
    expect(edit).toHaveBeenLastCalledWith({
      sections: [story.sections[0], { heading: 'Tarnica', body: 'Wiatr na szczycie. Zimno.' }],
    });
    await expectNoAxeViolations(container);
    vi.useRealTimers();
  });

  it('writes one part again, and asks before writing the whole story again', async () => {
    const { generate, user } = await setup(story);
    await user.click(await screen.findByRole('button', { name: 'Napisz od nowa: Tarnica' }));
    expect(generate).toHaveBeenLastCalledWith('pl', 1);

    await user.click(screen.getByRole('button', { name: 'Napisz od nowa' }));
    const dialog = await screen.findByRole('dialog', { name: 'Napisać relację od nowa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('marks the story ready for the shared trip', async () => {
    const { edit, user } = await setup(story);
    await user.click(await screen.findByRole('switch', { name: /Gotowa/ }));
    expect(edit).toHaveBeenLastCalledWith({ status: 'final' });
  });

  it('tells why the story could not be written', async () => {
    const { generate, user } = await setup(null);
    generate.mockRejectedValueOnce('quota');
    await user.click(await screen.findByRole('button', { name: 'Generuj relację' }));
    expect(useToasts().toasts.at(-1)?.message).toBe(
      'Limit relacji na teraz się wyczerpał. Kolejna za 1 godz. 20 min.',
    );
  });

  it('waits for the trip to reach the server', async () => {
    const { open } = await setup(null, { ...bieszczady, id: undefined });
    expect(screen.getByText(/nie jest jeszcze na serwerze/)).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });
});
