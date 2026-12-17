import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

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
    elements
      .filter((el) => el.checkVisibility()) // closed dialogs hold controls too
      .map((el) => {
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

test('a closed toast fades out before the region goes away', async ({ page }) => {
  await page.goto(PAGE);
  await page.getByRole('button', { name: 'Pokaż błąd' }).click();
  const region = page.getByRole('region', { name: 'Powiadomienia' });
  const toast = region.locator('.toast');
  await expect(toast).toHaveCSS('opacity', '1');
  await region.getByRole('button', { name: 'Zamknij powiadomienie' }).click();
  // Right after the click it is still there, on its way out.
  const leaving = await toast.evaluate((el) => ({
    classes: el.className,
    open: el.parentElement!.matches(':popover-open'),
  }));
  expect(leaving.classes).toContain('toast-leave-active');
  expect(leaving.open).toBe(true);
  await expect(region).toBeHidden();
});

test('a new toast never makes the region scroll', async ({ page }) => {
  await page.goto(PAGE);
  const show = page.getByRole('button', { name: 'Pokaż błąd' });
  await expect(show).toBeVisible();
  // Record how far the region overflows on every frame while the toast slides in.
  const sampling = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let worst = 0;
        let frames = 0;
        const tick = () => {
          const region = document.querySelector<HTMLElement>('.toasts');
          if (region?.matches(':popover-open')) {
            worst = Math.max(worst, region.scrollHeight - region.clientHeight);
          }
          if (++frames < 90) requestAnimationFrame(tick);
          else resolve(worst);
        };
        requestAnimationFrame(tick);
      }),
  );
  await show.click();
  expect(await sampling).toBe(0);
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

    // and the text really navigates to the card destination
    const text = (await card.getByText('Krutynia').boundingBox())!;
    await page.mouse.click(text.x + 4, text.y + text.height / 2); // a real click on the text
    await expect(page).toHaveURL(/\/trips$/);
  });
});

test.describe('dialog', () => {
  test('a confirmation takes focus to the safe action, keeps it inside, and gives it back', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const opener = page.getByRole('button', { name: 'Usuń wyprawę…' });
    await opener.click();

    const dialog = page.getByRole('dialog', { name: 'Usunąć wyprawę?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Anuluj' })).toBeFocused();
    // the page is inert: Tab cycles through the dialog (and the browser UI), never the page
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      const where = await dialog.evaluate((el) =>
        el.contains(document.activeElement)
          ? 'dialog'
          : document.activeElement === document.body
            ? 'browser'
            : 'page',
      );
      expect(where).not.toBe('page');
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('reports the choice: deleting shows a toast', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Usuń wyprawę…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Usuń', exact: true }).click();

    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('region', { name: 'Powiadomienia' })).toContainText(
      'Usunięto wyprawę',
    );
  });

  test('a click outside closes a dismissible dialog but not a confirmation', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Usuń wyprawę…' }).click();
    await page.mouse.click(4, 4);
    await expect(page.getByRole('dialog', { name: 'Usunąć wyprawę?' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Filtry', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Filtry' })).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(page.getByRole('dialog', { name: 'Filtry' })).toBeHidden();
  });

  test('toasts wait until the modal closes', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Filtry', exact: true }).click();
    await page.getByRole('button', { name: 'Zapisz jako domyślne' }).click();
    const toast = page.getByText('Zapisano filtry jako domyślne', { exact: true });
    await expect(toast.filter({ visible: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Zastosuj' }).click();
    await expect(
      page
        .getByRole('region', { name: 'Powiadomienia' })
        .getByText('Zapisano filtry jako domyślne'),
    ).toBeVisible();
  });

  test('has no accessibility violations when open', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Filtry', exact: true }).click();
    await page
      .getByRole('dialog')
      .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const results = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(results.violations).toEqual([]);
  });

  test('does not slide under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Filtry', exact: true }).click();
    const translate = await page
      .getByRole('dialog')
      .evaluate((el) => getComputedStyle(el).translate);
    expect(translate).toBe('none');
  });
});

test.describe('bottom sheet', () => {
  const openSheet = async (page: import('@playwright/test').Page) => {
    await page.goto(PAGE);
    const opener = page.getByRole('button', { name: 'Filtry trasy' });
    await opener.click();
    const sheet = page.getByRole('dialog', { name: 'Filtry trasy' });
    await expect(sheet).toBeVisible();
    // settled: scrolled all the way to the open stop
    const scroller = sheet.locator('.sheet__scroller');
    // On failure the received value shows where the scroller stopped and how big the panel is.
    await expect
      .poll(() =>
        scroller.evaluate((el) => {
          const settled =
            el.scrollHeight - el.clientHeight - el.scrollTop < 2 &&
            el.scrollWidth - el.clientWidth - el.scrollLeft < 2;
          const panel = el.querySelector('.sheet__panel')!.getBoundingClientRect();
          return settled
            ? 'open'
            : JSON.stringify({
                top: el.scrollTop,
                height: [el.scrollHeight, el.clientHeight],
                left: el.scrollLeft,
                width: [el.scrollWidth, el.clientWidth],
                panel: [panel.top, panel.bottom, panel.height],
              });
        }),
      )
      .toBe('open');
    return { opener, sheet, panel: sheet.locator('.sheet__panel') };
  };

  test('Esc while it is still opening closes it for good', async ({ page }) => {
    await page.goto(PAGE);
    await page.getByRole('button', { name: 'Filtry trasy' }).click();
    await page.keyboard.press('Escape'); // before the slide-in has scrolled the sheet up
    const sheet = page.getByRole('dialog', { name: 'Filtry trasy' });
    await expect(sheet).toBeHidden();
    // the slide-in waits two frames before it scrolls: let several pass, nothing may reopen it
    await page.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    });
    await expect(sheet).toBeHidden();
  });

  test('slides up from the bottom on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { panel } = await openSheet(page);
    await expect(async () => {
      const box = (await panel.boundingBox())!;
      expect(Math.round(box.y + box.height)).toBe(844 - 8); // floats 8px off the edges
      expect(box.width).toBe(390 - 16);
    }).toPass();
  });

  test('is a panel on the right on a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { panel } = await openSheet(page);
    await expect(async () => {
      const box = (await panel.boundingBox())!;
      expect(Math.round(box.x + box.width)).toBe(1280 - 8);
      expect(box.height).toBe(800 - 16);
    }).toPass();
  });

  for (const [how, act] of [
    ['Esc', (page) => page.keyboard.press('Escape')],
    ['the close button', (page) => page.getByRole('button', { name: 'Zamknij' }).click()],
    ['a tap outside', (page) => page.mouse.click(8, 8)],
  ] as const satisfies [string, (page: import('@playwright/test').Page) => Promise<void>][]) {
    test(`closes with ${how} and gives focus back`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      const { opener, sheet } = await openSheet(page);
      await act(page);
      await expect(sheet).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }

  test.describe(() => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test('closes when swiped down', async ({ page, browserName }) => {
      // eslint-disable-next-line playwright/no-skipped-test -- needs Chromium's DevTools Protocol
      test.skip(
        browserName !== 'chromium',
        'touch input goes through the Chrome DevTools Protocol',
      );
      const { sheet, panel } = await openSheet(page);
      const box = (await panel.boundingBox())!;
      const x = Math.round(box.x + box.width / 2);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: string, y: number) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
        });
      // finger on the handle, dragged to the bottom edge
      await touch('touchStart', Math.round(box.y + 8));
      for (let y = Math.round(box.y + 18); y < 840; y += 10) await touch('touchMove', y);
      await touch('touchEnd', 840);
      await expect(sheet).toBeHidden();
    });
  });

  test('does not animate its slide under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { sheet } = await openSheet(page);
    const behavior = await sheet
      .locator('.sheet__scroller')
      .evaluate((el) => getComputedStyle(el).scrollBehavior);
    expect(behavior).toBe('auto');
  });

  test('has no accessibility violations when open', async ({ page }) => {
    const { sheet } = await openSheet(page);
    await expect(sheet).toBeVisible();
    const results = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('action menu', () => {
  const setup = async (page: import('@playwright/test').Page) => {
    await page.goto(PAGE);
    const trigger = page.getByRole('button', { name: 'Więcej akcji: Mazury kajakiem' });
    return { trigger, menu: page.getByRole('menu', { name: 'Więcej akcji: Mazury kajakiem' }) };
  };

  test('opens from the keyboard into the first item and moves with arrows', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Edytuj' })).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Eksportuj HTML' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(menu.getByRole('menuitem', { name: 'Usuń' })).toBeFocused();
    await page.keyboard.press('ArrowDown'); // wraps
    await expect(menu.getByRole('menuitem', { name: 'Edytuj' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('opens on click without entering; ArrowDown then enters', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.click();
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem', { name: 'Edytuj' })).toBeFocused();
  });

  test('sits under its button', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.click();
    const t = (await trigger.boundingBox())!;
    await expect(async () => {
      const m = (await menu.boundingBox())!;
      expect(Math.abs(m.y - (t.y + t.height)) < 16 || Math.abs(m.y + m.height - t.y) < 16).toBe(
        true,
      );
    }).toPass();
  });

  test('choosing an item closes the menu and acts', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.click();
    await menu.getByRole('menuitem', { name: 'Usuń' }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Usunąć wyprawę?' })).toBeVisible();
  });

  test('Tab leaves and closes it; a click outside closes it', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(menu.getByRole('menuitem', { name: 'Edytuj' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(menu).toBeHidden();

    await trigger.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(menu).toBeHidden();
  });

  test('has no accessibility violations when open', async ({ page }) => {
    const { trigger, menu } = await setup(page);
    await trigger.click();
    await expect(menu).toBeVisible();
    // Fully faded in. Waiting on getAnimations() was not enough: WebKit sometimes starts the
    // @starting-style transition a frame later, so axe measured the half-transparent red.
    await expect
      .poll(() => menu.evaluate((el) => getComputedStyle(el.closest('[popover]')!).opacity))
      .toBe('1');
    const results = await new AxeBuilder({ page }).include('.menu').analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('tabs', () => {
  test('arrow keys select the next tab and show its panel; Tab reaches the panel', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const tablist = page.getByRole('tablist', { name: 'Widok wyprawy' });
    await tablist.getByRole('tab', { name: 'Oś czasu' }).focus();

    await page.keyboard.press('ArrowRight');
    const map = tablist.getByRole('tab', { name: 'Mapa' });
    await expect(map).toBeFocused();
    await expect(map).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Mapa' })).toContainText('mapa trasy');
    await expect(page.getByText('Dzień 1: Wołosate')).toBeHidden();

    await page.keyboard.press('End');
    await expect(tablist.getByRole('tab', { name: 'Zdjęcia' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tabpanel', { name: 'Zdjęcia' })).toBeFocused();
  });

  test('has no accessibility violations', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('.tabs').first()).toBeVisible(); // the lazy view has rendered
    const results = await new AxeBuilder({ page }).include('.tabs').analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('photo gallery', () => {
  const openAt = async (page: import('@playwright/test').Page, name: string) => {
    await page.goto(PAGE);
    const thumb = page.getByRole('button', { name });
    await thumb.click();
    const viewer = page.getByRole('dialog', { name: 'Zdjęcia: Bieszczady 2026' });
    await expect(viewer).toBeVisible();
    return { thumb, viewer };
  };

  test('opens at the chosen photo and steps with the buttons', async ({ page }) => {
    const { viewer } = await openAt(page, 'Połonina Caryńska w południe');
    await expect(viewer.getByText('3 / 5')).toBeVisible();
    await expect(
      viewer.getByRole('img', { name: 'Połonina Caryńska w południe' }),
    ).toBeInViewport();

    await viewer.getByRole('button', { name: 'Następne zdjęcie' }).click();
    await expect(viewer.getByText('4 / 5')).toBeVisible();
    await expect(viewer.getByRole('status')).toHaveText('Zdjęcie 4 z 5');
    await expect(viewer.getByRole('img', { name: 'Zejście do Wołosatego' })).toBeInViewport({
      ratio: 0.9,
    });
  });

  test('quick repeated taps move one photo per tap', async ({ page }) => {
    const { viewer } = await openAt(page, 'Tarnica o świcie');
    const next = viewer.getByRole('button', { name: 'Następne zdjęcie' });
    await next.click();
    await next.click();
    await expect(viewer.getByText('3 / 5')).toBeVisible();
    await expect(viewer.getByRole('img', { name: 'Połonina Caryńska w południe' })).toBeInViewport({
      ratio: 0.9,
    });
  });

  test('stops at the last photo and keeps focus on a working button', async ({ page }) => {
    const { viewer } = await openAt(page, 'Zejście do Wołosatego');
    const nextButton = viewer.getByRole('button', { name: 'Następne zdjęcie' });
    await nextButton.focus();
    await page.keyboard.press('Enter');
    await expect(viewer.getByText('5 / 5')).toBeVisible();
    await expect(nextButton).toBeDisabled();
    await expect(viewer.getByRole('button', { name: 'Poprzednie zdjęcie' })).toBeFocused();
  });

  test('arrow keys on the photos scroll one photo', async ({ page }) => {
    const { viewer } = await openAt(page, 'Tarnica o świcie');
    await viewer.getByRole('group', { name: 'Zdjęcia' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(viewer.getByText('2 / 5')).toBeVisible();
  });

  test.describe(() => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test('swipes to the next photo', async ({ page, browserName }) => {
      // eslint-disable-next-line playwright/no-skipped-test -- needs Chromium's DevTools Protocol
      test.skip(
        browserName !== 'chromium',
        'touch input goes through the Chrome DevTools Protocol',
      );
      const { viewer } = await openAt(page, 'Tarnica o świcie');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: string, x: number) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }],
        });
      await touch('touchStart', 320);
      for (let x = 310; x > 60; x -= 10) await touch('touchMove', x);
      await touch('touchEnd', 60);
      await expect(viewer.getByText('2 / 5')).toBeVisible();
    });
  });

  test('jumps between photos instead of gliding with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { viewer } = await openAt(page, 'Tarnica o świcie');
    const trackEl = viewer.getByRole('group', { name: 'Zdjęcia' });
    await expect(trackEl).toHaveCSS('scroll-behavior', 'auto');
  });

  test('closes with Esc back to its photo', async ({ page }) => {
    const { thumb, viewer } = await openAt(page, 'Solinka po deszczu');
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(thumb).toBeFocused();
  });

  test('has no accessibility violations when open', async ({ page }) => {
    await openAt(page, 'Tarnica o świcie');
    const results = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(results.violations).toEqual([]);
  });
});
