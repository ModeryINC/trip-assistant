import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Główna nawigacja' });

test.describe('app shell on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('a bottom bar with five slots, the current page marked', async ({ page }) => {
    await page.goto('/map');
    const bar = nav(page);
    const box = (await bar.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(740);
    expect(box.width).toBe(360);

    const slots = bar.locator('li:visible');
    await expect(slots).toHaveCount(5);
    await expect(bar.getByRole('link', { name: 'Mapa' })).toHaveAttribute('aria-current', 'page');
    await expect(bar.getByRole('link', { name: 'Ustawienia' })).toBeHidden(); // in “More”
    for (const slot of await slots.all()) {
      const control = (await slot.locator('a, button').boundingBox())!;
      expect(control.width).toBeGreaterThanOrEqual(44);
      expect(control.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('“More” opens a sheet of the other destinations and goes there', async ({ page }) => {
    await page.goto('/trips');
    const more = nav(page).getByRole('button', { name: 'Więcej' });
    await more.click();
    const sheet = page.getByRole('dialog', { name: 'Więcej' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: 'Ustawienia' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();
  });

  test('the end of the content is not hidden behind the bar', async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const last = page.getByRole('radio', { name: 'Ciemny' });
    const bar = (await nav(page).boundingBox())!;
    expect((await last.boundingBox())!.y + 24).toBeLessThanOrEqual(bar.y);
  });

  test('“+ Entry” without any trip says a trip comes first', async ({ page }) => {
    await page.goto('/trips');
    await nav(page).getByRole('button', { name: 'Nowy wpis' }).click();
    const sheet = page.getByRole('dialog', { name: 'Nowy wpis' });
    await expect(sheet.getByText('Wpis należy do wyprawy. Najpierw załóż wyprawę.')).toBeVisible();
    await sheet.getByRole('link', { name: 'Nowa wyprawa' }).click();
    await expect(page).toHaveURL(/\/trips\/new$/);
  });
});

test.describe('app shell on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a sidebar with every destination beside the content', async ({ page }) => {
    await page.goto('/explore');
    const side = nav(page);
    const box = (await side.boundingBox())!;
    expect([box.x, box.width, box.height]).toEqual([0, 256, 800]);
    for (const name of ['Wyprawy', 'Mapa', 'Odkrywaj', 'Analityka', 'Profil', 'Ustawienia']) {
      await expect(side.getByRole('link', { name })).toBeVisible();
    }
    await expect(side.getByRole('button', { name: 'Więcej' })).toBeHidden();
    await expect(side.getByRole('link', { name: 'Odkrywaj' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const main = (await page.getByRole('main').boundingBox())!;
    expect(main.x).toBeGreaterThanOrEqual(256);
  });

  test('keyboard: skip link first, then the navigation in order', async ({ page }) => {
    await page.goto('/trips');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Przejdź do treści' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(nav(page).getByRole('link', { name: 'Wyprawy' })).toBeFocused();
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [360, 1280]) {
    test(`no accessibility violations (${width}px, ${colorScheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme });
      await page.goto('/trips');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); // the lazy view has rendered
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

test.describe('navigating', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('focus lands on the new heading and the title follows', async ({ page }) => {
    await page.goto('/trips');
    await expect(page).toHaveTitle('Wyprawy · Trip Assistant');
    await nav(page).getByRole('link', { name: 'Mapa' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mapa' })).toBeFocused();
    await expect(page).toHaveTitle('Mapa · Trip Assistant');
  });

  test('with reduced motion there is no view transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/trips');
    await page.evaluate(() => {
      const original = document.startViewTransition.bind(document);
      (window as unknown as { vt: number }).vt = 0;
      document.startViewTransition = (...args) => {
        (window as unknown as { vt: number }).vt++;
        return original(...args);
      };
    });
    await nav(page).getByRole('link', { name: 'Mapa' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Mapa' })).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { vt: number }).vt)).toBe(0);
  });
});

test.describe('bottom bar feedback', () => {
  test('its icon rises and grows a little under the pointer; the target stays put', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/trips');
    const map = page
      .getByRole('navigation', { name: 'Główna nawigacja' })
      .getByRole('link', { name: 'Mapa' });
    const before = await map.boundingBox();
    await map.hover();
    const icon = map.locator('.app-nav__icon');
    await expect
      .poll(() =>
        icon.evaluate((el) => [getComputedStyle(el).translate, getComputedStyle(el).scale]),
      )
      .toEqual(['0px -4px', '1.08']);
    expect(await map.boundingBox()).toEqual(before);
  });

  test('without motion it only tints', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/trips');
    const map = page
      .getByRole('navigation', { name: 'Główna nawigacja' })
      .getByRole('link', { name: 'Mapa' });
    await map.hover();
    const icon = map.locator('.app-nav__icon');
    expect(await icon.evaluate((el) => getComputedStyle(el).translate)).toBe('none');
  });
});
