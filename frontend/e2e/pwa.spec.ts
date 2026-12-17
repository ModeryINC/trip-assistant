import { expect, test } from './fixtures';

/**
 * The installable, offline shell (6.4). Service workers in Playwright run in Chromium;
 * Firefox and WebKit are covered by the manifest checks.
 */
test('has a web app manifest the browser can install from', async ({ page, request }) => {
  await page.goto('/trips');
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveAttribute('href', /manifest/);
  const href = await link.getAttribute('href');
  const manifest = await (await request.get(new URL(href!, page.url()).href)).json();
  expect(manifest).toMatchObject({
    name: 'Trip Assistant',
    display: 'standalone',
    theme_color: '#1a3d1a',
    lang: 'pl',
  });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(
    true,
  );
});

test('opens without a connection after the first visit', async ({ page, context, browserName }) => {
  // eslint-disable-next-line playwright/no-skipped-test -- engine limit, not a pending test
  test.skip(browserName !== 'chromium', 'Playwright drives service workers in Chromium');
  await page.goto('/trips');
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  await page.reload();
  // the shell comes from the cache and the session from this device (no server to ask)
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Główna nawigacja' }).getByText('Offline'),
  ).toBeVisible();

  // another page of the app, never opened before, works too (SPA fallback from the cache)
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();
});

test.describe('with a place on the map', () => {
  test.use({
    seed: {
      trips: [{ client_id: 't', title: 'Bieszczady' }],
      entries: [
        {
          client_id: 'e',
          trip_client_id: 't',
          title: 'Tarnica',
          lat: 49.0752,
          lng: 22.7262,
          taken_at: '2026-07-01T09:00:00Z',
        },
      ],
    },
  });

  test('map tiles seen online show offline too', async ({ page, context, browserName }) => {
    // eslint-disable-next-line playwright/no-skipped-test -- engine limit, not a pending test
    test.skip(browserName !== 'chromium', 'Playwright drives service workers in Chromium');
    await page.goto('/trips');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload(); // now the service worker sees the page's requests
    await page.goto('/map');
    await expect(page.locator('.leaflet-tile-loaded').first()).toBeAttached();
    await expect
      .poll(() => page.evaluate(async () => (await (await caches.open('osm-tiles')).keys()).length))
      .toBeGreaterThan(0);

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.leaflet-tile-loaded').first()).toBeAttached();
  });
});
