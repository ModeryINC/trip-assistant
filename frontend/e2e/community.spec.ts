import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

/** Section 12: sharing a trip, the public view, Discover, likes and profiles. */

test.use({
  // WebKit sends the requests of a page its service worker controls past context.route, to
  // the real (absent) backend; these tests reload pages, so the worker would be in charge
  serviceWorkers: 'block',
  permissions: ['geolocation'],
  geolocation: { latitude: 49.07521, longitude: 22.72617, accuracy: 8 },
});

/** The share sheet is the system's: here the link goes to a clipboard the test can read. */
async function clipboard(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const copied: string[] = [];
    (window as unknown as { copied: string[] }).copied = copied;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => void copied.push(text) },
      configurable: true,
    });
  });
}

async function sharedTrip(page: Page, visibility: 'Publiczna' | 'Każdy z linkiem') {
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Bieszczady');
  await page.getByLabel(/Początek/).fill('2026-07-01');
  await page.getByRole('radio', { name: visibility }).check();
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  await page
    .getByRole('region', { name: 'Trwa teraz' })
    .getByRole('link', { name: 'Bieszczady' })
    .click();
  await page.getByRole('button', { name: 'Dodaj wpis' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Nowy wpis' });
  // typing while it still slides in would scroll the field into view and snap it shut
  const scroller = page.locator('dialog[open] .sheet__scroller');
  await expect
    .poll(async () => {
      const before = await scroller.evaluate((el) => el.scrollTop);
      await page.waitForTimeout(100);
      const after = await scroller.evaluate((el) => el.scrollTop);
      return after > 0 && after === before;
    })
    .toBe(true);
  await expect(sheet.getByText('49.07521, 22.72617 (±8 m)')).toBeVisible();
  await sheet.getByLabel('Tytuł').fill('Tarnica');
  await sheet.getByRole('button', { name: 'Zapisz wpis' }).click();
  await expect(sheet).toBeHidden();
  await synced(page); // on the server before another page asks for it
}

/** Everything sent (the sidebar's status): what other pages read is on the server. */
async function synced(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Główna nawigacja' });
  await expect(nav.getByText('Zsynchronizowano')).toBeVisible();
}

/** Toasts only: WebKit has no ariaNotify, so its live region repeats each message. */
const toast = (page: Page, text: string) =>
  page.getByRole('region', { name: 'Powiadomienia' }).getByText(text);

test('a shared trip: the link is copied and opens read-only, places rounded', async ({ page }) => {
  await clipboard(page);
  await sharedTrip(page, 'Każdy z linkiem');

  await page.getByRole('button', { name: 'Udostępnij' }).click();
  await expect(toast(page, 'Skopiowano link do wyprawy.')).toBeVisible();
  const link = await page.evaluate(() => (window as unknown as { copied: string[] }).copied[0]!);
  expect(link).toMatch(/\/t\/tok-[\w-]+$/);

  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'Bieszczady' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Tarnica' })).toBeVisible();
  await expect(page.getByText('Miejsca przybliżone do ok. 1 km.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ala' })).toBeVisible();
  // a link-only trip is not in Discover
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto('/explore');
  await expect(
    page.getByRole('heading', { name: 'Nikt jeszcze nie udostępnił wyprawy' }),
  ).toBeVisible();
});

test('a public trip is in Discover and can be liked once, and unliked', async ({ page }) => {
  await sharedTrip(page, 'Publiczna');
  await page.goto('/explore');
  const list = page.getByRole('list', { name: 'Publiczne wyprawy' });
  await list.getByRole('link', { name: 'Bieszczady' }).click();
  await expect(page).toHaveURL(/\/t\/tok-/);

  const like = page.getByRole('button', { name: /Lubię to/ });
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toContainText('1');
  await page.reload();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await like.click();
  await expect(like).toContainText('0');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a guest reads a public trip and is asked to sign in to like it', async ({ page }) => {
  await sharedTrip(page, 'Publiczna');
  await page.goto('/explore');
  const link = await page
    .getByRole('list', { name: 'Publiczne wyprawy' })
    .getByRole('link', { name: 'Bieszczady' })
    .getAttribute('href');
  await page
    .getByRole('navigation', { name: 'Główna nawigacja' })
    .getByRole('button', { name: 'Wyloguj' })
    .click();
  // Discover is open to guests: signing out there stays on it
  await expect(page.getByRole('navigation', { name: 'Główna nawigacja' })).toBeHidden();

  await page.goto(link!);
  await expect(page.getByRole('heading', { level: 1, name: 'Bieszczady' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zaloguj się, by polubić' })).toBeVisible();
  await page.goto('/explore');
  await expect(page.getByRole('link', { name: 'Bieszczady' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zaloguj się', exact: true })).toBeVisible();
});

test('a link that is not shared shows that the trip is not here', async ({ page }) => {
  await page.goto('/t/zgadywany-link');
  await expect(page.getByRole('heading', { level: 1, name: 'Tej wyprawy nie ma' })).toBeVisible();
});

test('the profile: name and about me, seen on the public profile with public trips', async ({
  page,
}) => {
  await sharedTrip(page, 'Publiczna');
  await page.goto('/profile');
  await synced(page); // signed in again with the server after the reload
  await page.getByLabel('Imię lub pseudonim').fill('Ala z Ustrzyk');
  await page.getByLabel('O mnie (opcjonalnie)').fill('Chodzę po Bieszczadach.');
  await page.getByRole('button', { name: 'Zapisz profil' }).click();
  await expect(toast(page, 'Zapisano profil.')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole('link', { name: 'Zobacz profil publiczny' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ala z Ustrzyk' })).toBeVisible();
  await expect(page.getByText('Chodzę po Bieszczadach.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bieszczady' })).toBeVisible();
});
