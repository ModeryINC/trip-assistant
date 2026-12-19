import AxeBuilder from '@axe-core/playwright';

import { expect, test, type Seed } from './fixtures';

/** The map in a real browser: pins from entries, the point sheet, keyboard, the list. */

const seed: Seed = {
  trips: [
    { client_id: 'bieszczady', title: 'Bieszczady' },
    { client_id: 'tatry', title: 'Tatry', status: 'finished' },
  ],
  entries: [
    {
      client_id: 'tarnica',
      trip_client_id: 'bieszczady',
      title: 'Tarnica',
      lat: 49.0752,
      lng: 22.7262,
      taken_at: '2026-07-01T09:00:00Z',
    },
    {
      client_id: 'halicz',
      trip_client_id: 'bieszczady',
      title: 'Halicz',
      lat: 49.0623,
      lng: 22.7802,
      taken_at: '2026-07-02T09:00:00Z',
    },
    {
      client_id: 'rysy',
      trip_client_id: 'tatry',
      title: 'Rysy',
      lat: 49.1795,
      lng: 20.0881,
      taken_at: '2026-08-01T09:00:00Z',
    },
    {
      client_id: 'nowhere',
      trip_client_id: 'tatry',
      title: 'Bez pozycji',
      lat: null,
      lng: null,
      taken_at: '2026-08-02T09:00:00Z',
    },
  ],
};

test.use({ seed });

test('the map shows a pin per placed entry and lists the same places', async ({ page }) => {
  await page.goto('/map');
  await expect(page.getByRole('heading', { level: 1, name: 'Mapa' })).toBeVisible();
  const map = page.getByRole('region', { name: 'Mapa wpisów' });
  await expect(map.getByRole('button', { name: 'Rysy' })).toBeVisible();
  const list = page.getByRole('region', { name: 'Miejsca na liście' });
  await expect(list.getByRole('button')).toHaveText([/Tarnica/, /Halicz/, /Rysy/]);
  await expect(page.getByText('Bez pozycji')).toHaveCount(0);
});

test('a trip shows its own places beside the timeline', async ({ page }) => {
  await page.goto('/trips/bieszczady');
  const map = page.getByRole('region', { name: 'Mapa wyprawy' });
  await expect(map.getByRole('button', { name: 'Tarnica' })).toBeVisible();
  await expect(map.getByRole('button', { name: 'Halicz' })).toBeVisible();
  await expect(map.getByRole('button', { name: 'Rysy' })).toHaveCount(0);
  // wide: beside the timeline; phone: above it, lower
  const day = page.getByRole('heading', { name: /Dzień 1/ });
  expect((await map.boundingBox())!.x).toBeGreaterThan((await day.boundingBox())!.x + 200);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await map.boundingBox())!.height).toBe(320);
  expect((await map.boundingBox())!.y).toBeLessThan((await day.boundingBox())!.y);
});

test('a pin opens its details beside the map, Escape returns to the pin', async ({ page }) => {
  await page.goto('/map');
  const map = page.getByRole('region', { name: 'Mapa wpisów' });
  await map.getByRole('button', { name: 'Rysy' }).click();
  const details = page.getByRole('region', { name: 'Rysy' });
  await expect(details).toBeFocused();
  await expect(details.getByText(/Tatry/)).toBeVisible();
  await expect(details.getByRole('link', { name: 'Otwórz wpis' })).toHaveAttribute(
    'href',
    '/trips/tatry/entries/rysy',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await expect(map.getByRole('button', { name: 'Rysy' })).toBeFocused();
});

test('the keyboard reaches every pin; a group zooms in to its places', async ({ page }) => {
  await page.goto('/map');
  const map = page.getByRole('region', { name: 'Mapa wpisów' });
  const group = map.getByRole('button', { name: 'Grupa wpisów: 2. Przybliż' });
  await group.focus();
  await page.keyboard.press('Enter');
  await expect(map.getByRole('button', { name: 'Tarnica' })).toBeVisible();
  await expect(map.getByRole('button', { name: 'Halicz' })).toBeVisible();
  await map.getByRole('button', { name: 'Halicz' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Halicz' })).toBeFocused();
});

test('the list opens the same details; the filter keeps one trip', async ({ page }) => {
  await page.goto('/map');
  const list = page.getByRole('region', { name: 'Miejsca na liście' });
  await list.getByRole('button', { name: /Tarnica/ }).click();
  await expect(page.getByRole('region', { name: 'Tarnica' })).toBeFocused();
  await page.getByLabel('Wyprawa').selectOption({ label: 'Tatry' });
  await expect(page).toHaveURL(/\?trip=tatry$/);
  await expect(list.getByRole('button')).toHaveText([/Rysy/]);
  await expect(page.getByRole('region', { name: 'Tarnica' })).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a pin opens a bottom sheet with the place', async ({ page }) => {
    await page.goto('/map');
    await page
      .getByRole('region', { name: 'Mapa wpisów' })
      .getByRole('button', { name: 'Rysy' })
      .click();
    const sheet = page.getByRole('dialog', { name: 'Rysy' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('link', { name: 'Otwórz wpis' })).toBeVisible();
    await expect
      .poll(() =>
        sheet.evaluate((el) => {
          const s = el.querySelector<HTMLElement>('.sheet__scroller')!;
          return Math.abs(s.scrollTop - (s.scrollHeight - s.clientHeight)) <= 1;
        }),
      )
      .toBe(true);
    await sheet.getByRole('button', { name: 'Zamknij' }).click();
    await expect(sheet).toBeHidden();
  });
});

test('pins settle without motion when reduced motion is asked for', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/map');
  const pin = page.locator('.map-pin').first();
  await expect(pin).toBeVisible();
  expect(await pin.evaluate((el) => el.getAnimations().length)).toBe(0);
});

test('the map is tall, and a button opens it full screen; Escape leaves it', async ({ page }) => {
  await page.goto('/map');
  const map = page.getByRole('region', { name: 'Mapa wpisów' });
  await expect(map).toBeVisible(); // the lazy view has rendered: boundingBox does not wait
  const viewport = page.viewportSize()!;
  expect((await map.boundingBox())!.height).toBeGreaterThanOrEqual(viewport.height * 0.6);

  await page.getByRole('button', { name: 'Pełny ekran' }).click();
  await expect(page.getByRole('button', { name: 'Zamknij pełny ekran' })).toBeVisible();
  // the window, or the whole screen where the browser goes full screen for real
  const covers = () =>
    page.evaluate(() => {
      const box = document.querySelector('.map')!.getBoundingClientRect();
      return box.width === innerWidth && box.height === innerHeight;
    });
  await expect.poll(covers).toBe(true);
  // the details open inside the full-screen map
  await map.getByRole('button', { name: 'Rysy' }).click();
  const details = page.getByRole('region', { name: 'Rysy' });
  await expect(details).toBeVisible();
  await details.getByRole('button', { name: 'Zamknij szczegóły' }).click();
  await expect(details).toBeHidden();
  await expect(page.getByRole('button', { name: 'Zamknij pełny ekran' })).toBeVisible();
  // Escape: the app, or the browser leaving its full screen; either way the map is back
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Pełny ekran' })).toBeVisible();
  await expect.poll(async () => (await map.boundingBox())!.width).toBeLessThan(viewport.width);
});

test('pins show a note icon, and the details fit without scrolling', async ({ page }) => {
  await page.goto('/map');
  const map = page.getByRole('region', { name: 'Mapa wpisów' });
  const pin = map.getByRole('button', { name: 'Rysy' });
  await expect(pin.locator('.map-pin[data-kind="note"] svg')).toBeAttached();
  await pin.click();
  const details = page.getByRole('region', { name: 'Rysy' });
  await expect(details).toBeVisible();
  expect(await details.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
});
