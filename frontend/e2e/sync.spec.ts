import { DEMO, expect, test } from './fixtures';

/**
 * The offline core in a real browser: the account's IndexedDB queue, the sync store and
 * its status in the navigation. Changes are put in the queue directly: the screens that
 * make them arrive with the field journal (section 7).
 */
/** `later`: the change was tried and waits minutes for its next try, so only the button sends it. */
const seed = ({ userId, later = false }: { userId: string; later?: boolean }) =>
  new Promise<void>((resolve, reject) => {
    const open = indexedDB.open(`trip-assistant-${userId}`);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('queue', 'readwrite');
      tx.objectStore('queue').add({
        operation: {
          op: 'upsert_trip',
          client_id: '0b9a5c7e-1d2f-4c3b-9a8e-7f6d5c4b3a21',
          updated_at: '2026-07-01T08:00:00Z',
          data: {
            title: 'Bieszczady',
            description: null,
            start_date: null,
            end_date: null,
            status: 'active',
            visibility: 'private',
          },
        },
        attempts: later ? 5 : 0,
        next_at: later ? Date.now() + 10 * 60_000 : 0,
      });
      tx.oncomplete = () => (db.close(), resolve());
      tx.onerror = () => reject(tx.error);
    };
  });

test('changes left on the device are counted and sent with the button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route('**/api/sync', (route) => route.fulfill({ status: 503 })); // server down
  await page.goto('/trips');
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await expect(nav.getByText('Zsynchronizowano')).toBeVisible();

  // not due for minutes: a retry of its own cannot send it before the button does
  await page.evaluate(seed, { userId: `id-${DEMO.email}`, later: true });
  await page.reload();
  await expect(nav.getByText('Czeka na wysłanie (1)')).toBeVisible();

  await page.unroute('**/api/sync'); // the server is back
  await nav.getByRole('button', { name: 'Synchronizuj' }).click();
  await expect(nav.getByText('Zsynchronizowano')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Powiadomienia' }).getByText('Wysłano wszystkie zmiany'),
  ).toBeVisible();
});

test('offline, the phone shows the count on “More” and the state in its sheet', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/sync', (route) => route.fulfill({ status: 503 }));
  await page.goto('/trips');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(seed, { userId: `id-${DEMO.email}` });
  await page.reload();

  const more = page.getByRole('button', { name: 'Więcej', exact: true });
  await expect(more).toBeVisible();
  await context.setOffline(true);
  await more.click();
  const sheet = page.getByRole('dialog', { name: 'Więcej' });
  await expect(sheet.getByText('Offline (1)')).toBeVisible();
  await expect(sheet.getByText(/zapisane na tym urządzeniu/)).toBeVisible();

  await page.unroute('**/api/sync');
  await context.setOffline(false); // back online: what waits goes out on its own
  await expect(sheet.getByText('Zsynchronizowano')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Więcej', exact: true })).toBeVisible();
});

test('a sleeping server: the app opens at once and says it is connecting', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/trips'); // first visit: signs in and remembers the person
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();

  // the server falls asleep: every call hangs until it is woken
  let wake!: () => void;
  const awake = new Promise<void>((resolve) => (wake = resolve));
  await page.route('**/api/**', async (route) => {
    await awake;
    await route.fallback();
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await expect(nav.getByRole('status')).toContainText('Łączenie z serwerem…');
  await nav.getByRole('link', { name: 'Ustawienia' }).click(); // work goes on
  await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();

  wake();
  await expect(nav.getByText('Łączenie z serwerem…')).toBeHidden();
  await expect(nav.getByText('Zsynchronizowano')).toBeVisible();
});
