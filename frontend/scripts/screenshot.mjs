#!/usr/bin/env node
// Screenshot a URL or local HTML file with Playwright.
// Usage: node screenshot.mjs <url | file.html> <out.png> [--width 1280] [--height 800] [--mobile] [--dark] [--viewport-only]
// Full page by default, at deviceScaleFactor 2 so it looks sharp for people.

import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { createRequire } from 'node:module';

// Resolve Playwright from the project, NODE_PATH or @playwright/test
async function loadPlaywright() {
  for (const name of ['playwright', '@playwright/test']) {
    try {
      return await import(name);
    } catch {}
    try {
      return createRequire(import.meta.url)(name);
    } catch {}
  }
  console.error(
    'Playwright not found: npm i -D @playwright/test && npx playwright install chromium',
  );
  process.exit(2);
}

const { chromium, devices } = await loadPlaywright();

const args = process.argv.slice(2);
const [target, out] = args.filter((a) => !a.startsWith('--') && !/^\d+$/.test(a));
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
if (!target || !out) {
  console.error(
    'Usage: node screenshot.mjs <url | file.html> <out.png> [--mobile] [--dark] [--viewport-only]',
  );
  process.exit(2);
}
const url = existsSync(target) ? pathToFileURL(resolve(target)).href : target;
const browser = await chromium.launch();
const context = args.includes('--mobile')
  ? await browser.newContext({ ...devices['iPhone 13'] })
  : await browser.newContext({
      viewport: { width: Number(opt('width', 1280)), height: Number(opt('height', 800)) },
      deviceScaleFactor: 2,
    });
const page = await context.newPage();
if (args.includes('--dark')) await page.emulateMedia({ colorScheme: 'dark' });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  // scroll through the page so scroll-triggered reveals (IntersectionObserver, scroll-driven animations) run
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
    scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 60));
  }
  scrollTo(0, 0);
  await Promise.race([
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
    new Promise((r) => setTimeout(r, 3000)),
  ]); // let reveal transitions finish
  await Promise.race([
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
});
if (args.includes('--viewport-only')) await page.screenshot({ path: out });
else
  await (async () => {
    // full-page shots: grow the viewport to the page height so every reveal is in view and sticky bars stay at the top,
    // then let entry transitions finish before capturing
    const vp = page.viewportSize();
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: vp.width, height: Math.min(h, 16000) });
    await page.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 150));
      await Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => {})),
        ),
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    });
    await page.screenshot({ path: out });
    await page.setViewportSize(vp);
  })();
await browser.close();
console.log(`saved ${out}`);
