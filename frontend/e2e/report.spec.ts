import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

import { expect, test } from './fixtures';

/** Section 13: the trip's close, its AI story, editing it and the one-file HTML export. */

test.use({ serviceWorkers: 'block' }); // see community.spec.ts: WebKit and context.route

test('finishing a trip leads to its story, edited and downloaded as one HTML file', async ({
  page,
  context,
}) => {
  await page.goto('/trips/new');
  await page.getByLabel('Nazwa').fill('Bieszczady');
  await page.getByLabel(/Początek/).fill('2026-07-01');
  await page.getByRole('button', { name: 'Utwórz wyprawę' }).click();
  const card = page.getByRole('list', { name: 'Twoje wyprawy' }).getByRole('article');
  // on the server first: the story is written there
  await expect(
    page.getByRole('navigation', { name: 'Główna nawigacja' }).getByText('Zsynchronizowano'),
  ).toBeVisible();
  await card.getByRole('button', { name: 'Więcej akcji: Bieszczady' }).click();
  await page.getByRole('menuitem', { name: 'Zakończ wyprawę' }).click();

  await expect(page.getByText('Wyprawa zakończona', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Generuj relację' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Relacja z wyprawy' })).toBeVisible();
  await expect(page.getByText('Zostało relacji: 12 z 12 · Limit pełny')).toBeVisible();
  await page.getByRole('button', { name: 'Generuj relację' }).click();

  const title = page.getByRole('textbox', { name: 'Tytuł' });
  await expect(title).toHaveValue('Bieszczady: mgła i słońce');
  await expect(page.getByText(/Zostało relacji: 11 z 12/)).toBeVisible();
  await title.fill('Połoniny we mgle');
  await expect(page.getByText('Zapisano', { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // the edit was saved: it is still there after a reload
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Tytuł' })).toHaveValue('Połoniny we mgle');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz HTML' }).click();
  const file = await download;
  // WebKit turns spaces into underscores when it saves
  expect(file.suggestedFilename().replaceAll('_', ' ')).toBe('Poloniny we mgle.html');
  const html = await readFile((await file.path())!, 'utf8');
  expect(html).toContain('<h2>Szczyt</h2>');
  expect(html).not.toMatch(/<link|<script|src="http|url\(http/);

  // it opens with no network at all
  const offline = await context.newPage();
  await context.setOffline(true);
  await offline.setContent(html);
  await expect(offline.getByRole('heading', { level: 1, name: 'Połoniny we mgle' })).toBeVisible();
  await context.setOffline(false);
});
