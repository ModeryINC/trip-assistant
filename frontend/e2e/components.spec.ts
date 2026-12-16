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

test.describe('content card', () => {
  const photoAndTitle = async (page: import('@playwright/test').Page, id: string) => {
    const card = page.getByTestId(id);
    const img = await card.getByRole('img').boundingBox();
    const title = await card.getByRole('heading').boundingBox();
    return { img: img!, title: title! };
  };

  test('stacks the photo above the title on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PAGE);
    const { img, title } = await photoAndTitle(page, 'card-wide');
    expect(title.y).toBeGreaterThan(img.y + img.height - 1);
  });

  test('puts the photo beside the text when the card itself is wide', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(PAGE);
    const wide = await photoAndTitle(page, 'card-wide');
    expect(wide.title.x).toBeGreaterThan(wide.img.x + wide.img.width - 1);
    // same viewport, narrow column: still stacked (container query, not media query)
    const narrow = await photoAndTitle(page, 'card-narrow');
    expect(narrow.title.y).toBeGreaterThan(narrow.img.y + narrow.img.height - 1);
  });

  test('the whole card opens its destination, footer buttons stay separate', async ({ page }) => {
    await page.goto(PAGE);
    const card = page.getByTestId('card-wide');
    await expect(card.getByRole('link')).toHaveCount(1);
    await card.scrollIntoViewIfNeeded(); // elementFromPoint only sees the viewport
    // clicking the text (not the link) still hits the stretched link
    const hit = await card.getByText('Krutynia').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + 4, r.y + r.height / 2)?.closest('a, button')?.tagName;
    });
    expect(hit).toBe('A');
    const button = await card.getByRole('button', { name: 'Udostępnij' }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('a, button')
        ?.tagName;
    });
    expect(button).toBe('BUTTON');
  });
});
