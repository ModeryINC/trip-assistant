import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

/** The field journal in a real browser: GPS, a photo, the timeline, sync. */

test.use({
  permissions: ['geolocation'],
  geolocation: { latitude: 49.0752, longitude: 22.7262, accuracy: 8 },
});

// A real image for the compressor: 4×3 PNG drawn by the browser.
async function png(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#2e6b3d';
    ctx.fillRect(0, 0, 800, 600);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  return { name: 'tarnica.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

async function newTrip(page: Page) {
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Bieszczady');
  await page.getByLabel(/Początek/).fill('2026-07-01');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  await expect(page).toHaveURL(/\/trips$/);
}

/** The sheet has slid all the way in (a person waits for that before typing). */
async function sheetOpen(page: Page) {
  const scroller = page.locator('dialog[open] .sheet__scroller');
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThanOrEqual(1);
  return page.getByRole('dialog', { name: 'Nowy wpis' });
}

test('an entry from the bar: position, photo, timeline, synced', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newTrip(page);
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await nav.getByRole('button', { name: 'Nowy wpis' }).click();

  const sheet = await sheetOpen(page);
  await expect(sheet.getByText('49.07520, 22.72620 (±8 m)')).toBeVisible();
  await sheet.getByLabel('Tytuł').fill('Tarnica');
  await sheet.getByLabel('Notatka (opcjonalnie)').fill('Wschód słońca nad połoninami.');
  await sheet.getByLabel('Dodaj z galerii').setInputFiles(await png(page));
  await expect(sheet.getByRole('button', { name: 'Usuń zdjęcie' })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);

  const upload = page.waitForRequest(
    (r) => r.method() === 'POST' && /\/api\/entries\/srv-[^/]+\/photos$/.test(r.url()),
  );
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click();
  await expect(sheet).toBeHidden();
  expect((await upload).postDataBuffer()!.includes(Buffer.from('image/webp'))).toBe(true);

  await page
    .getByRole('region', { name: 'Trwa teraz' })
    .getByRole('link', { name: 'Bieszczady' })
    .click();
  await expect(page).toHaveURL(/\/trips\/[^/]+$/);
  const day = page.getByRole('region', { name: /^Dzień \d+/ });
  await expect(day.getByRole('link', { name: 'Tarnica' })).toBeVisible();
  await expect(nav.getByText('Zsynchronizowano')).toBeAttached();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await day.getByRole('link', { name: 'Tarnica' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tarnica' })).toBeVisible();
  await expect(page.getByText('49.07520, 22.72620 (±8 m)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zdjęcie 1: Tarnica' })).toBeVisible();
});

test('on a wide screen the entry form opens in the middle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newTrip(page);
  await page
    .getByRole('region', { name: 'Trwa teraz' })
    .getByRole('link', { name: 'Bieszczady' })
    .click();
  await page.getByRole('button', { name: 'Dodaj wpis' }).first().click();
  const panel = page.getByRole('dialog', { name: 'Nowy wpis' }).locator('.sheet__panel');
  await expect(panel.getByLabel('Tytuł')).toBeVisible();
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!;
      // off the middle of 1440×900 by at most a rounding
      return Math.max(
        Math.abs(box.x + box.width / 2 - 720),
        Math.abs(box.y + box.height / 2 - 450),
      );
    })
    .toBeLessThanOrEqual(2);
});

test.describe('the entry form in the sheet', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await newTrip(page);
    await page.getByRole('button', { name: 'Nowy wpis' }).click();
    await expect((await sheetOpen(page)).getByText(/±8 m/)).toBeVisible();
  });

  // Submits the empty form and samples the error row's height, frame by frame, from its
  // first frame for half a second.
  async function heights(page: Page) {
    const sampling = page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame);
      let row: Element | null = null;
      while (!(row = document.querySelector('dialog[open] .field__error-row'))) await frame();
      const seen: number[] = [];
      const t0 = performance.now();
      while (performance.now() - t0 < 600) {
        seen.push(Math.round(row.getBoundingClientRect().height));
        await frame();
      }
      return seen;
    });
    await page
      .getByRole('dialog', { name: 'Nowy wpis' })
      .getByRole('button', { name: 'Zapisz wpis' })
      .click();
    return sampling;
  }

  test('a missing title slides in: its row grows, it does not jump', async ({
    page,
    browserName,
  }) => {
    // WebKit in CI shows the message at once (grid track transition not seen there): the row
    // still appears, only without the growth. Issue 19 in docs/PLAN.md.
    test.skip(browserName === 'webkit', 'no grid-template-rows transition observed in WebKit');
    const seen = await heights(page);
    const full = seen.at(-1)!;
    expect(full).toBeGreaterThan(0);
    expect(seen[0]).toBeLessThan(full);
    expect(seen.filter((h) => h > 0 && h < full).length).toBeGreaterThan(2);
  });

  test('without motion the message is there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const seen = await heights(page);
    // full height within the frames Vue's <Transition> needs to apply its classes
    expect(seen.indexOf(seen.at(-1)!)).toBeLessThanOrEqual(4); // with motion: ~23 frames
  });

  test('the focus ring of a field is not cut by the sheet', async ({ page }) => {
    const sheet = page.getByRole('dialog', { name: 'Nowy wpis' });
    const title = sheet.getByLabel('Tytuł');
    await title.focus();
    const [clip, field] = await Promise.all([
      sheet.locator('.sheet__body').boundingBox(),
      title.boundingBox(),
    ]);
    const ring = 2 + 4; // --focus-ring-width + --focus-ring-offset
    expect(field!.x - ring).toBeGreaterThanOrEqual(clip!.x);
    expect(field!.x + field!.width + ring).toBeLessThanOrEqual(clip!.x + clip!.width);
  });
});

test.describe('folded parts of the form', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await newTrip(page);
    await page.getByRole('button', { name: 'Nowy wpis' }).click();
    await expect((await sheetOpen(page)).getByLabel('Tytuł')).toBeVisible();
  });

  // Opens the tags and samples their content box, frame by frame, for half a second.
  const open = (page: Page) =>
    Promise.all([
      page.evaluate(async () => {
        const details = document.querySelector('dialog[open] details')!;
        await new Promise((resolve) => details.addEventListener('toggle', resolve, { once: true }));
        const seen: number[] = [];
        const t0 = performance.now();
        while (performance.now() - t0 < 600) {
          seen.push(Math.round(details.getBoundingClientRect().height));
          await new Promise(requestAnimationFrame);
        }
        return seen;
      }),
      page.getByText('Tagi (opcjonalnie)').click(),
    ]).then(([seen]) => seen);

  test('the tags slide open and their field comes into view', async ({ page }) => {
    const seen = await open(page);
    const full = seen.at(-1)!;
    // the height grows where interpolate-size exists; elsewhere the box opens at once
    if (await page.evaluate(() => CSS.supports('interpolate-size: allow-keywords'))) {
      expect(seen.filter((h) => h > seen[0]! && h < full).length).toBeGreaterThan(2);
    }
    await expect(page.getByLabel('Tagi', { exact: true })).toBeInViewport();
    // nothing to scroll: the whole form fits a 390×844 phone with the tags open
    const body = page.locator('dialog[open] .sheet__body');
    expect(await body.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
  });

  test('without motion they open at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const seen = await open(page);
    expect(seen.indexOf(seen.at(-1)!)).toBeLessThanOrEqual(4); // with motion: ~23 frames
  });
});

test('on a tablet the edit form sits in the middle, and saving opens the trip', async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await newTrip(page);
  await page
    .getByRole('region', { name: 'Trwa teraz' })
    .getByRole('link', { name: 'Bieszczady' })
    .click();
  await page.getByRole('link', { name: 'Edytuj wyprawę' }).click();
  await expect(page.getByLabel('Nazwa')).toBeVisible();
  const box = (await page.locator('.trip-form').boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 410)).toBeLessThanOrEqual(2);

  await page.getByLabel('Nazwa').fill('Bieszczady 2026');
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  // back to the trip it changed, not the dashboard
  await expect(page.getByRole('heading', { level: 1, name: 'Bieszczady 2026' })).toBeVisible();
  await expect(page).toHaveURL(/\/trips\/[^/]+$/);
});

test('the position can be corrected on the map or typed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newTrip(page);
  await page
    .getByRole('navigation', { name: 'Główna nawigacja' })
    .getByRole('button', { name: 'Nowy wpis' })
    .click();
  const sheet = await sheetOpen(page);
  await expect(sheet.getByText('49.07520, 22.72620 (±8 m)')).toBeVisible();
  await sheet.getByRole('button', { name: 'Popraw na mapie' }).click();

  const picker = page.getByRole('dialog', { name: 'Popraw pozycję' });
  const lat = picker.getByLabel('Szerokość (°)');
  await expect(lat).toHaveValue('49.0752');
  // the map moves under the crosshair: the fields follow
  const map = picker.getByRole('region', { name: 'Popraw pozycję' });
  await expect(map.locator('.leaflet-tile-loaded').first()).toBeAttached();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 80, { steps: 8 });
  await page.mouse.up();
  await expect(lat).not.toHaveValue('49.0752');
  expect(
    (await new AxeBuilder({ page }).include('dialog[open] dialog').analyze()).violations,
  ).toEqual([]);

  await lat.fill('49,1');
  await picker.getByLabel('Długość (°)').fill('222');
  await expect(picker.getByText('Długość to liczba od -180 do 180.')).toBeVisible();
  await picker.getByLabel('Długość (°)').fill('22.65');
  await picker.getByRole('button', { name: 'Użyj tej pozycji' }).click();
  await expect(picker).toBeHidden();
  // what the dialogs hold, printed if the position is not there (WebKit, PLAN.md problem 27)
  const dialogs = async () =>
    JSON.stringify(
      await page.locator('dialog').evaluateAll((all) =>
        all.map((d) => ({
          open: (d as HTMLDialogElement).open,
          text: (d as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 300),
        })),
      ),
    );
  await expect(
    sheet.getByText('49.10000, 22.65000 · Ustawione ręcznie'),
    await dialogs().catch(String),
  ).toBeVisible();
});

test('asking for the position again keeps the form open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newTrip(page);
  await page.getByRole('button', { name: 'Nowy wpis' }).click();
  const sheet = await sheetOpen(page);
  await expect(sheet.getByText('49.07520, 22.72620 (±8 m)')).toBeVisible();

  // the button hides while locating: the tap must still count as one inside the sheet
  await sheet.getByRole('button', { name: 'Ustal ponownie' }).click();
  await expect(sheet.getByRole('button', { name: 'Ustal ponownie' })).toBeVisible();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByLabel('Tytuł')).toBeVisible();
});

test('a photo the server does not take is reported once; the bar stays as it is', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/entries/*/photos', (route) => route.fulfill({ status: 503 }));
  await newTrip(page);
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await nav.getByRole('button', { name: 'Nowy wpis' }).click();
  const sheet = await sheetOpen(page);
  await sheet.getByLabel('Tytuł').fill('Tarnica');
  await sheet.getByLabel('Dodaj z galerii').setInputFiles(await png(page));
  await expect(sheet.getByRole('button', { name: 'Usuń zdjęcie' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click();

  const toasts = page.getByRole('region', { name: 'Powiadomienia' });
  await expect(toasts.getByText(/Nie udało się przesłać zdjęcia/)).toBeVisible();
  await expect(nav.getByRole('button', { name: 'Więcej', exact: true })).toHaveText('Więcej');
});

test('a photo removed while editing is gone from the entry, here and on the server', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newTrip(page);
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await nav.getByRole('button', { name: 'Nowy wpis' }).click();
  let sheet = await sheetOpen(page);
  await sheet.getByLabel('Tytuł').fill('Tarnica');
  await sheet.getByLabel('Dodaj z galerii').setInputFiles(await png(page));
  await expect(sheet.getByRole('button', { name: 'Usuń zdjęcie' })).toBeVisible();
  const upload = page.waitForResponse((r) => /\/api\/entries\/srv-[^/]+\/photos$/.test(r.url()));
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click();
  await upload;

  await page
    .getByRole('region', { name: 'Trwa teraz' })
    .getByRole('link', { name: 'Bieszczady' })
    .click();
  await page.getByRole('link', { name: 'Tarnica' }).click();
  await expect(page.getByRole('button', { name: 'Zdjęcie 1: Tarnica' })).toBeVisible();
  await page.getByRole('button', { name: 'Edytuj wpis' }).click();
  sheet = page.getByRole('dialog', { name: 'Edytuj wpis' });
  await expect(sheet.getByRole('button', { name: 'Usuń zdjęcie' })).toBeVisible();

  // the button leaves with its photo: the tap must not count as one outside the sheet
  const removal = page.waitForRequest(
    (r) => r.method() === 'DELETE' && /\/api\/photos\//.test(r.url()),
  );
  await sheet.getByRole('button', { name: 'Usuń zdjęcie' }).click();
  await expect(sheet.getByRole('button', { name: 'Usuń zdjęcie' })).toBeHidden();
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'Zdjęcie 1: Tarnica' })).toBeHidden();
  await removal;
});
