import { expect, test } from '@playwright/test';

test.describe('language', () => {
  test('follows a Polish browser', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
    await expect(page.getByText('Przejdź do treści')).toBeAttached();
  });

  test.describe(() => {
    test.use({ locale: 'en-GB' });

    test('follows an English browser', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByText('Skip to content')).toBeAttached();
    });
  });

  test.describe(() => {
    test.use({ locale: 'de-DE' });

    test('falls back to Polish for other languages', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
    });
  });
});
