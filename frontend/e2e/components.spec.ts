import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGE = '/dev/components';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`component gallery has no accessibility violations (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Sprawdź formularz' }).click(); // show error states

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
}

test('every control is at least 44px tall and wide', async ({ page }) => {
  await page.goto(PAGE);
  const controls = page.locator(
    'main button, main input:not([type="checkbox"]), main select, main textarea, main label:has(input)',
  );
  const sizes = await controls.evaluateAll((elements) =>
    elements.map((el) => {
      const box = el.getBoundingClientRect();
      // Small controls extend their hit area with an absolutely positioned ::after.
      const after = getComputedStyle(el, '::after');
      const grow = (start: string, end: string) =>
        after.content === 'none'
          ? 0
          : Math.max(0, -parseFloat(start)) + Math.max(0, -parseFloat(end));
      return {
        name: el.textContent?.trim() || el.getAttribute('aria-label'),
        h: box.height + grow(after.top, after.bottom),
        w: box.width + grow(after.left, after.right),
      };
    }),
  );
  const tooSmall = sizes.filter(({ h, w }) => h < 44 || w < 44);
  expect(tooSmall).toEqual([]);
});

test('reduced motion removes transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);

  const duration = await page
    .getByRole('button', { name: 'primary md' })
    .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThanOrEqual(0.001);
});

test('a toast appears in the notifications region and can be closed', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'Pokaż błąd' }).click();

  const region = page.getByRole('region', { name: 'Powiadomienia' });
  await expect(region.getByText('Nie udało się wysłać zdjęcia')).toBeVisible();
  await region.getByRole('button', { name: 'Zamknij powiadomienie' }).click();
  await expect(region).toBeHidden();
});
