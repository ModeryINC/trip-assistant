import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './fixtures';

/** Section 14.2: versions, the server, sync, permissions, storage, clearing local data. */

test.use({
  serviceWorkers: 'block', // see community.spec.ts: WebKit and context.route
  seed: { trips: [{ client_id: 'bieszczady', title: 'Bieszczady' }], entries: [] },
});

test('diagnostics name what runs, and clearing local data brings the server copy back', async ({
  page,
}) => {
  // a trip made while the server refuses changes: only on this device
  await page.route('**/api/sync', (route) => route.fulfill({ status: 503 }));
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Tylko tutaj');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  await expect(page.getByRole('link', { name: 'Tylko tutaj' }).first()).toBeVisible();

  await page.goto('/diagnostics');
  await expect(page.getByRole('heading', { level: 1, name: 'Diagnostyka' })).toBeVisible();
  const versions = page.getByRole('region', { name: 'Wersje' });
  await expect(versions).toContainText('0.1.0 (e2e1234)');
  const connection = page.getByRole('region', { name: 'Połączenie' });
  await expect(connection).toContainText(/Działa · odpowiedź w \d+ ms/);
  await expect(page.getByRole('region', { name: 'Miejsce na urządzeniu' })).toContainText(/Zajęte/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('button', { name: 'Wyczyść dane lokalne' }).click();
  const dialog = page.getByRole('dialog', { name: 'Wyczyścić dane na tym urządzeniu?' });
  await expect(dialog.getByRole('button', { name: 'Anuluj' })).toBeFocused();
  await expect(dialog).toContainText('Zmiany niewysłane na serwer: 1. Przepadną.');
  await dialog.getByRole('button', { name: 'Wyczyść dane lokalne' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Powiadomienia' })
      .getByText(/Wyczyszczono dane lokalne/)
      .first(),
  ).toBeVisible();

  await page.unroute('**/api/sync');

  // what the server has comes back; what was only here is gone
  await page.goto('/trips');
  await expect(page.getByRole('link', { name: 'Bieszczady' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tylko tutaj' })).toHaveCount(0);
});
