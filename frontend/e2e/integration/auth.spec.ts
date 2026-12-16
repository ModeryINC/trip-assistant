import { expect, test } from '@playwright/test';

/** Against the real backend: the refresh cookie, CSRF header and token rotation for real. */
const account = {
  name: 'Integracja',
  email: `e2e-${Date.now()}@example.com`,
  password: 'haslo-integracyjne-1',
};

test('register → empty trips → reload keeps the session → sign out → sign in', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Imię lub pseudonim').fill(account.name);
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Hasło', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Wyprawy' })).toBeVisible();

  // The access token lived in memory only: after a reload the httpOnly cookie restores it.
  await page.reload();
  await expect(page).toHaveURL(/\/trips$/);
  await expect(page.getByRole('navigation', { name: 'Główna nawigacja' })).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Wyloguj' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.reload(); // the cookie is gone too
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Hasło', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/trips$/);
});

test('the same address cannot register twice', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Imię lub pseudonim').fill('Drugi');
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Hasło', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Konto z tym adresem już istnieje. Zaloguj się.',
  );
});
