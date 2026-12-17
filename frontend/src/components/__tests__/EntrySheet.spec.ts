import { fireEvent, render, screen, within } from '@testing-library/vue';
import userEvent from '@testing-library/user-event';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { LocalTrip } from '@/services/db';
import { LocateError } from '@/services/geo/locate';
import { useEntries } from '@/stores/entries';
import { useEntrySheet } from '@/stores/entrySheet';
import { useToasts } from '@/stores/toasts';
import { useTrips } from '@/stores/trips';
import { expectNoAxeViolations } from '@/test/axe';
import EntrySheet from '../EntrySheet.vue';

const locate = vi.hoisted(() => vi.fn<typeof import('@/services/geo/locate').locate>());
vi.mock('@/services/geo/locate', async (actual) => ({
  ...(await actual<typeof import('@/services/geo/locate')>()),
  locate,
}));
const compressPhoto = vi.hoisted(() =>
  vi.fn<typeof import('@/services/photos/compress').compressPhoto>(),
);
vi.mock('@/services/photos/compress', () => ({ compressPhoto }));

const trip = (client_id: string, title: string, status: LocalTrip['status'] = 'active') => ({
  client_id,
  title,
  description: null,
  start_date: null,
  end_date: null,
  status,
  visibility: 'private' as const,
  updated_at: '2026-07-01T00:00:00Z',
});

async function setup(tripId: string | null = 'b', list = [trip('b', 'Bieszczady')]) {
  setActivePinia(createPinia());
  const trips = useTrips();
  trips.trips = list;
  const entries = useEntries();
  const create = vi.fn<typeof entries.create>(async () => ({}) as never);
  const saveDraft = vi.fn<typeof entries.saveDraft>(async () => 'k');
  const readDraft = vi.fn<typeof entries.readDraft>(async () => undefined);
  const dropDraft = vi.fn<typeof entries.dropDraft>(async () => {});
  Object.assign(entries, { create, saveDraft, readDraft, dropDraft });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p*', component: { template: '<p/>' } }],
  });
  const utils = render(EntrySheet, { global: { plugins: [router] } });
  useEntrySheet().start({ tripId });
  const sheet = await screen.findByRole('dialog', { hidden: true });
  const toasts = useToasts();
  vi.spyOn(toasts, 'show');
  return { ...utils, sheet, toasts, create, saveDraft, readDraft, user: userEvent.setup() };
}

beforeEach(() => {
  locate
    .mockReset()
    .mockResolvedValue({ lat: 49.07521, lng: 22.72618, accuracy: 8, altitude: 1338 });
  compressPhoto.mockReset();
  URL.createObjectURL = vi.fn<typeof URL.createObjectURL>(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>();
});

describe('EntrySheet', () => {
  it('asks for the position when it opens, says why, and saves the entry with it', async () => {
    const { sheet, create, user } = await setup();
    expect(within(sheet).getByText(/umieszcza wpis na mapie i dodaje pogodę/)).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(within(sheet).getByText('49.07521, 22.72618 (±8 m)')).toBeInTheDocument(),
    );

    await user.type(within(sheet).getByLabelText('Tytuł'), 'Tarnica');
    await user.type(within(sheet).getByLabelText('Notatka (opcjonalnie)'), 'Wschód słońca');
    await user.click(within(sheet).getByText('Tagi (opcjonalnie)'));
    await user.type(within(sheet).getByLabelText('Tagi'), 'szczyt, świt, szczyt');
    await user.click(within(sheet).getByRole('button', { name: 'Zapisz wpis' }));

    expect(create).toHaveBeenCalledWith(
      'b',
      expect.objectContaining({
        title: 'Tarnica',
        body: 'Wschód słońca',
        lat: 49.07521,
        accuracy: 8,
        altitude: 1338,
        tags: ['szczyt', 'świt'],
      }),
      [],
    );
    await vi.waitFor(() => expect(useEntrySheet().open).toBe(false));
  });

  it('explains a refused permission and lets it be tried again', async () => {
    locate.mockRejectedValueOnce(new LocateError('denied'));
    const { sheet, user } = await setup();
    await vi.waitFor(() =>
      expect(within(sheet).getByText(/Brak zgody na lokalizację/)).toBeInTheDocument(),
    );
    await user.click(within(sheet).getByRole('button', { name: 'Ustal pozycję' }));
    await vi.waitFor(() => expect(within(sheet).getByText(/49\.07521/)).toBeInTheDocument());
  });

  it('compresses picked photos and sends them with the entry', async () => {
    const blob = new Blob(['x'], { type: 'image/webp' });
    compressPhoto.mockResolvedValue({ blob, width: 1600, height: 1200 });
    const { sheet, create, user } = await setup();
    const file = new File(['raw'], 'IMG_1.jpg', { type: 'image/jpeg' });
    await user.upload(within(sheet).getByLabelText('Dodaj z galerii'), file);
    await vi.waitFor(() =>
      expect(within(sheet).getAllByRole('img', { hidden: true })).toHaveLength(1),
    );
    expect(within(sheet).getByRole('button', { name: 'Usuń zdjęcie' })).toBeInTheDocument();
    await user.type(within(sheet).getByLabelText('Tytuł'), 'Połonina');
    await user.click(within(sheet).getByRole('button', { name: 'Zapisz wpis' }));
    expect(create.mock.calls[0]![2]).toEqual([{ blob, width: 1600, height: 1200 }]);
  });

  it('offers raster photos only, and refuses a vector file that gets through', async () => {
    const { sheet, toasts } = await setup();
    const gallery = within(sheet).getByLabelText('Dodaj z galerii') as HTMLInputElement;
    expect(gallery.accept).not.toMatch(/image\/\*|svg/);
    expect(gallery.accept).toContain('image/jpeg');
    const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    Object.defineProperty(gallery, 'files', { value: [svg], configurable: true });
    await fireEvent.change(gallery);
    expect(compressPhoto).not.toHaveBeenCalled();
    expect(toasts.show).toHaveBeenCalledWith(
      'Tego formatu nie dodasz: logo.svg. Wybierz zdjęcie JPEG, PNG, WebP, HEIC lub AVIF.',
      { tone: 'error' },
    );
  });

  it('keeps what was typed as a draft', async () => {
    const { sheet, saveDraft, user } = await setup();
    await user.type(within(sheet).getByLabelText('Tytuł'), 'Szkic');
    await vi.waitFor(() =>
      expect(saveDraft).toHaveBeenLastCalledWith(
        'entry:new:b',
        expect.objectContaining({ fields: expect.objectContaining({ title: 'Szkic' }) }),
      ),
    );
  });

  it('without a trip in progress, asks which trip first', async () => {
    const { sheet, user, container } = await setup(null, [
      trip('m', 'Mazury', 'finished'),
      trip('t', 'Tatry'),
    ]);
    const radios = within(sheet).getAllByRole('radio');
    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual(['Tatry', 'Mazury']);
    await user.click(within(sheet).getByRole('radio', { name: 'Mazury' }));
    expect(within(sheet).getByLabelText('Tytuł')).toBeInTheDocument();
    await expectNoAxeViolations(container.ownerDocument.body);
  });
});
