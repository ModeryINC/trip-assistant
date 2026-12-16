import { expect, test, type TestInfo } from '@playwright/test';

/** Against the real backend: the refresh cookie, CSRF header and token rotation for real. */
const password = 'haslo-integracyjne-1';
// A fresh address per attempt, so a retry never meets the account an earlier attempt made.
const freshEmail = (info: TestInfo) =>
  `e2e-${Date.now()}-${info.workerIndex}-${info.retry}@example.com`;

test('register → empty trips → reload keeps the session → sign out → sign in', async ({
  page,
}, info) => {
  const email = freshEmail(info);
  await page.goto('/register');
  await page.getByLabel('Imię lub pseudonim').fill('Integracja');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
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

  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Zaloguj się' }).click();
  await expect(page).toHaveURL(/\/trips$/);
});

test('the same address cannot register twice', async ({ page, request }, info) => {
  const email = freshEmail(info);
  // Its own first account, made straight through the API (its own cookie jar, so the
  // browser stays a guest): no dependence on another test.
  const first = await request.post('/api/auth/register', {
    data: { email, password, display_name: 'Pierwszy' },
  });
  expect(first.status()).toBe(201);

  await page.goto('/register');
  await page.getByLabel('Imię lub pseudonim').fill('Drugi');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Hasło', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Załóż konto' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Konto z tym adresem już istnieje. Zaloguj się.',
  );
});
