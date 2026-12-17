import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const scheme = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

test.describe('settings', () => {
  test('a theme override applies at once, survives a reload and goes back to system', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/settings');
    expect(await scheme(page)).toBe('light dark');

    await page.getByRole('radio', { name: 'Ciemny' }).check();
    expect(await scheme(page)).toBe('dark');

    await page.reload(); // applied by the inline script before the app starts
    expect(await scheme(page)).toBe('dark');
    await expect(page.getByRole('radio', { name: 'Ciemny' })).toBeChecked();

    await page.getByRole('radio', { name: 'Systemowy' }).check();
    expect(await scheme(page)).toBe('light dark');
    expect(await page.evaluate(() => localStorage.getItem('ta-color-scheme'))).toBeNull();
  });

  test('the system option says what the system uses now', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/settings');
    await expect(page.getByRole('radio', { name: 'Systemowy' })).toHaveAccessibleDescription(
      'teraz: Ciemny',
    );
  });

  test('switching the language relabels the app and is kept', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('radio', { name: 'English' }).check();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });

  test('another tab follows a theme change', async ({ context }) => {
    const [a, b] = [await context.newPage(), await context.newPage()];
    await a.goto('/settings');
    await b.goto('/settings');
    await a.getByRole('radio', { name: 'Ciemny' }).check();
    await expect(b.getByRole('radio', { name: 'Ciemny' })).toBeChecked();
    expect(await scheme(b)).toBe('dark');
  });

  test('has no accessibility violations in either scheme', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto('/settings');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); // the lazy view has rendered
      // a toast fading in is measured at its passing opacity: wait for it to settle
      await page.waitForFunction(() =>
        document.getAnimations().every((animation) => animation.playState !== 'running'),
      );
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    }
  });
});
