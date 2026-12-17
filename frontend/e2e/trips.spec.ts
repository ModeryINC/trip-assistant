import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './fixtures';

/** Trips and the dashboard in a real browser, against the fake backend in fixtures.ts. */

test('the first trip: from the empty state to the dashboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/trips');
  await expect(
    page.getByRole('heading', { level: 2, name: 'Pierwsza wyprawa czeka' }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'Nowa wyprawa' }).click();
  await expect(page).toHaveURL(/\/trips\/new$/);
  await page.getByLabel('Nazwa').fill('Bieszczady');
  await page.getByLabel(/Początek/).fill('2026-07-01');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();

  await expect(page).toHaveURL(/\/trips$/);
  const current = page.getByRole('region', { name: 'Trwa teraz' });
  await expect(current.getByRole('link', { name: 'Bieszczady' })).toBeVisible();
  await expect(current.getByText(/Dzień \d+/)).toBeVisible();
  const summary = page.getByRole('region', { name: 'Podsumowanie' });
  await expect(summary.getByRole('definition').first()).toHaveText('1');
  await expect(
    page.getByRole('navigation', { name: 'Główna nawigacja' }).getByText('Zsynchronizowano'),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a trip made offline is kept and goes to the server once online', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trips');
  await page.getByRole('link', { name: 'Nowa wyprawa' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nowa wyprawa' })).toBeVisible();

  await context.setOffline(true);
  await page.getByLabel('Nazwa').fill('Tatry bez zasięgu');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  const list = page.getByRole('list', { name: 'Twoje wyprawy' });
  await expect(list.getByRole('heading', { name: 'Tatry bez zasięgu' })).toBeVisible();

  const sent = page.waitForRequest(
    (request) =>
      request.url().endsWith('/api/sync') &&
      (request.postData() ?? '').includes('Tatry bez zasięgu'),
  );
  await context.setOffline(false); // back online: it goes out on its own
  await sent;
  await expect(page.getByRole('button', { name: 'Więcej', exact: true })).toBeVisible();
});

test('finishing and deleting a trip from its menu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Mazury kajakiem');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  const list = page.getByRole('list', { name: 'Twoje wyprawy' });
  const card = list.getByRole('article').filter({ hasText: 'Mazury kajakiem' });

  await card.getByRole('button', { name: 'Więcej akcji: Mazury kajakiem' }).click();
  await page.getByRole('menuitem', { name: 'Zakończ wyprawę' }).click();
  // the trip's close gets its own screen (peak-end), then back to the list
  await expect(page.getByText('Wyprawa zakończona', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Mazury kajakiem' })).toBeVisible();
  await page.goBack();
  await expect(card.getByText('Zakończona')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Trwa teraz' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Zakończone' }).click();
  await expect(list.getByRole('article')).toHaveCount(1);

  await card.getByRole('button', { name: 'Więcej akcji: Mazury kajakiem' }).click();
  await page.getByRole('menuitem', { name: 'Usuń' }).click();
  const dialog = page.getByRole('dialog', { name: 'Usunąć wyprawę „Mazury kajakiem”?' });
  await expect(dialog.getByRole('button', { name: 'Anuluj' })).toBeFocused();
  // axe on the settled dialog: mid-entrance its colours are still see-through
  await dialog.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole('button', { name: 'Usuń wyprawę' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 2, name: 'Pierwsza wyprawa czeka' }),
  ).toBeVisible();
});

test('the four summary tiles: four in a row, two by two, or one column', async ({ page }) => {
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Bieszczady');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  const tiles = page.getByRole('region', { name: 'Podsumowanie' }).locator('.trips__stat');
  const rows = async () =>
    new Set(
      await tiles.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top))),
    ).size;
  for (const [width, expected] of [
    [1440, 1],
    [1024, 1],
    [768, 1],
    [600, 2],
    [390, 2],
    [320, 2],
    [240, 4],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(rows, { message: `${width}px` }).toBe(expected);
  }
});
