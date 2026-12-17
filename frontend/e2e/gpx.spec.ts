import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './fixtures';

/** GPX in a trip (section 11): import, the route on the map, the elevation profile. */

test.use({ seed: { trips: [{ client_id: 'bieszczady', title: 'Bieszczady' }], entries: [] } });

const trkpts = Array.from(
  { length: 40 },
  (_, i) =>
    `<trkpt lat="${(49.05 + i * 0.001).toFixed(4)}" lon="22.7"><ele>${1000 + (i < 20 ? i * 10 : (39 - i) * 10)}</ele><time>2026-07-01T${String(8 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}:00Z</time></trkpt>`,
).join('');
const GPX = `<?xml version="1.0"?><gpx version="1.1" creator="e2e" xmlns="http://www.topografix.com/GPX/1/1">
<wpt lat="49.07" lon="22.7"><name>Schronisko</name><desc>Herbata z sokiem</desc></wpt>
<trk><name>Dzień 1</name><trkseg>${trkpts}</trkseg></trk></gpx>`;

const file = (text: string, name = 'tarnica.gpx') => ({
  name,
  mimeType: 'application/gpx+xml',
  buffer: Buffer.from(text),
});

test('a GPX file adds its track, the route on the map and its waypoints as entries', async ({
  page,
}) => {
  await page.goto('/trips/bieszczady');
  await page.getByLabel('Importuj GPX').setInputFiles(file(GPX));

  const toasts = page.getByRole('region', { name: 'Powiadomienia' });
  await expect(toasts.getByText('Dodano ślady: 1, wpisy: 1.')).toBeVisible();
  const tracks = page.getByRole('region', { name: 'Ślady GPX' });
  await expect(tracks.getByRole('heading', { name: 'Dzień 1' })).toBeVisible();
  await expect(tracks.getByText('4,3 km', { exact: true })).toBeVisible();
  await expect(tracks.getByText('↑ 190 m', { exact: true })).toBeVisible();
  // the waypoint is an entry on the timeline, with its note
  await expect(page.getByRole('heading', { name: 'Schronisko' })).toBeVisible();
  const map = page.getByRole('region', { name: 'Mapa wyprawy' });
  await expect(map.locator('path.map-route')).toHaveCount(1);
  // a toast still fading in or out is half-transparent: axe would measure its faded text
  await expect(page.locator('.toast-enter-active, .toast-leave-active')).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('the elevation profile moves a marker along the route, by keyboard too', async ({ page }) => {
  await page.goto('/trips/bieszczady');
  await page.getByLabel('Importuj GPX').setInputFiles(file(GPX));
  const profile = page.getByRole('figure', { name: /Profil wysokości/ });
  await expect(profile).toBeVisible();
  await expect(profile.getByText(/Najwyżej 1190 m/)).toBeVisible();

  const slider = profile.getByRole('slider', { name: 'Miejsce na trasie' });
  await slider.focus();
  await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', /4,3 km, 1000 m n\.p\.m\./);
  const map = page.getByRole('region', { name: 'Mapa wyprawy' });
  await expect(map.locator('.map-cursor')).toHaveCount(1);
});

test('a file that is not GPX is refused with a reason', async ({ page }) => {
  await page.goto('/trips/bieszczady');
  await page.getByLabel('Importuj GPX').setInputFiles(file('<gpx><trk>', 'zly.gpx'));
  await expect(page.getByRole('alert')).toContainText('To nie jest prawidłowy plik GPX.');
});

test('a track can be deleted after confirming', async ({ page }) => {
  await page.goto('/trips/bieszczady');
  await page.getByLabel('Importuj GPX').setInputFiles(file(GPX));
  const tracks = page.getByRole('region', { name: 'Ślady GPX' });
  await tracks.getByRole('button', { name: 'Usuń ślad Dzień 1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Usunąć ślad „Dzień 1”?' });
  await dialog.getByRole('button', { name: 'Usuń ślad' }).click();
  await expect(tracks).toBeHidden();
  const map = page.getByRole('region', { name: 'Mapa wyprawy' });
  await expect(map.locator('path.map-route')).toHaveCount(0);
});

test('the trip exports as GPX: its tracks and entries as waypoints', async ({ page }) => {
  await page.goto('/trips/bieszczady');
  await page.getByLabel('Importuj GPX').setInputFiles(file(GPX));
  await expect(page.getByRole('heading', { name: 'Schronisko' })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Eksportuj GPX' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Bieszczady.gpx');
  const text = await (await download.createReadStream()).toArray();
  const gpx = Buffer.concat(text).toString('utf8');
  expect(gpx).toContain('<name>Dzień 1</name>');
  expect(gpx.match(/<trkpt /g)).toHaveLength(40);
  expect(gpx).toContain('<name>Schronisko</name><desc>Herbata z sokiem</desc>');
});
