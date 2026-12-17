import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './fixtures';

/** Section 14.1: the account's trips in numbers, by month and by trip. */

// entries this month and two months ago: always inside the chart's last 12 months
const now = new Date();
const monthsAgo = (n: number) =>
  new Date(now.getFullYear(), now.getMonth() - n, 2, 10).toISOString();

test.use({
  seed: {
    trips: [
      { client_id: 'bieszczady', title: 'Bieszczady' },
      { client_id: 'mazury', title: 'Mazury kajakiem', status: 'finished' },
    ],
    entries: [
      {
        client_id: 'e1',
        trip_client_id: 'bieszczady',
        title: 'Wołosate',
        lat: null,
        lng: null,
        taken_at: monthsAgo(0),
      },
      {
        client_id: 'e2',
        trip_client_id: 'bieszczady',
        title: 'Tarnica',
        lat: null,
        lng: null,
        taken_at: monthsAgo(0),
      },
      {
        client_id: 'e3',
        trip_client_id: 'mazury',
        title: 'Krutynia',
        lat: null,
        lng: null,
        taken_at: monthsAgo(2),
      },
    ],
  },
});

const trkpts = Array.from(
  { length: 20 },
  (_, i) =>
    `<trkpt lat="${(49.05 + i * 0.01).toFixed(3)}" lon="22.7"><ele>${1000 + i * 20}</ele></trkpt>`,
).join('');
const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="e2e" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Dzień 1</name><trkseg>${trkpts}</trkseg></trk></gpx>`;

test('the trips in numbers, by month and by trip, with tables and in other units', async ({
  page,
}) => {
  // what the page did, printed if the numbers are off
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) warnings.push(message.text());
  });
  page.on('requestfinished', (request) => {
    void request.response().then((response) => {
      const url = new URL(request.url());
      if (url.pathname.includes('/api/') || (response?.status() ?? 0) >= 400) {
        warnings.push(`${request.method()} ${url.pathname}${url.search} ${response?.status()}`);
      }
    });
  });
  page.on('requestfailed', (request) =>
    warnings.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`),
  );
  await page.goto('/trips');
  await page.getByRole('link', { name: 'Bieszczady' }).first().click();
  await page.getByLabel('Importuj GPX').setInputFiles({
    name: 'tarnica.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(GPX),
  });
  // saved on the device once it says so: leaving earlier would drop the import
  await expect(
    page
      .getByRole('region', { name: 'Powiadomienia' })
      .getByText('Dodano ślady: 1, wpisy: 0.')
      .first(),
  ).toBeVisible(); // first: WebKit's live region repeats a message

  await page.goto('/analytics');
  await expect(page.getByRole('heading', { level: 1, name: 'Analityka' })).toBeVisible();
  const tile = (name: string) => page.locator('dt', { hasText: name }).locator('+ dd');
  await expect(tile('Wyprawy')).toHaveText('2');
  await expect(tile('Wpisy'), warnings.join('\n')).toHaveText('3');
  await expect(tile('Dystans')).toHaveText('21,1 km');
  await expect(tile('Podejścia')).toHaveText('380 m');

  const slider = page.getByRole('slider', { name: /Wpisy w ostatnich 12 miesiącach/ });
  await slider.focus();
  await expect(slider).toHaveAttribute('aria-valuetext', /: Wpisy: 2$/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', /: Wpisy: 1$/);

  const byTrip = page.getByRole('list', { name: 'Dystans według wypraw' });
  await expect(byTrip.getByRole('listitem')).toHaveText([/Bieszczady\s*21,1 km/]);
  await page.getByText('Pokaż jako tabelę').first().click();
  await expect(page.getByRole('table').first().getByRole('row')).toHaveCount(13);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Imperialne' }).check();
  await page.goto('/analytics');
  await expect(tile('Dystans')).toHaveText('13,1 mili');
  await expect(tile('Podejścia')).toHaveText('1247 ft');
});
