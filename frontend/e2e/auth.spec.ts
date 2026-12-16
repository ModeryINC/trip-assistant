import AxeBuilder from '@axe-core/playwright';

import { DEMO, expect, test } from './fixtures';

test.use({ signedIn: false });

test('a guest is sent to sign in, then back where they were going', async ({ page }) => {
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/login\?redirect=\/settings$/);
  await expect(page.getByRole('navigation')).toHaveCount(0); // nothing to go to yet

  await page.getByLabel('E-mail').fill(DEMO.email);
  await page.getByLabel('Hasło', { exact: true }).fill(DEMO.password);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();

  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();
});

test('a wrong password is explained and the form keeps the address', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(DEMO.email);
  await page.getByLabel('Hasło', { exact: true }).fill('zle-haslo');
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page.getByRole('alert')).toHaveText('Nieprawidłowy e-mail lub hasło.');
  await expect(page.getByLabel('E-mail')).toHaveValue(DEMO.email);
});

test('register → trips → sign out → sign in again', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/login');
  await page.getByRole('link', { name: 'Załóż konto' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Załóż konto' })).toBeFocused();

  await page.getByLabel('Imię lub pseudonim').fill('Olek');
  await page.getByLabel('E-mail').fill('olek@example.test');
  await page.getByLabel('Hasło', { exact: true }).fill('haslo-olka-123');
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();

  await page.getByRole('button', { name: 'Więcej' }).click();
  await page
    .getByRole('dialog', { name: 'Więcej' })
    .getByRole('button', { name: 'Wyloguj' })
    .click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('E-mail').fill('olek@example.test');
  await page.getByLabel('Hasło', { exact: true }).fill('haslo-olka-123');
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/trips$/);
});

test('the password stays hidden until asked', async ({ page }) => {
  await page.goto('/login');
  const password = page.getByLabel('Hasło', { exact: true });
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Pokaż hasło' }).click();
  await expect(password).toHaveAttribute('type', 'text');
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const path of ['/login', '/register']) {
    test(`${path} has no accessibility violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
}

test('the privacy policy and an unknown address open without an account', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Polityka prywatności' })).toBeVisible();
  await page.goto('/nie-ma-mnie');
  await expect(page.getByRole('heading', { level: 1, name: 'Nie ma takiej strony' })).toBeVisible();
  await expect(page).toHaveTitle('Nie ma takiej strony · Trip Assistant');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
