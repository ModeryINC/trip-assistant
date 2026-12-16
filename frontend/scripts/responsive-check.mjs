#!/usr/bin/env node
// Render a page at several widths in a real browser and report layout problems.
// Run it before every push (and in audits).
//
// Usage: node responsive-check.mjs <url | file.html> [--widths 360,390,768,1024,1280,1440]
//          [--out screenshots/responsive] [--dark] [--json] [--click <selector>]...
//
// Per width it reports:
//  - horizontal page overflow and the elements sticking out of the viewport
//  - tap targets smaller than 44x44px on touch widths (< 1024px)
//  - text smaller than 12px
//  - fixed/sticky bars covering content at the end of the page (missing bottom padding)
//  - which navigation pattern is visible (top bar / sidebar / bottom bar + item count)
// and saves a full-page screenshot per width (deviceScaleFactor 1, for review).
// Exit code 1 when errors exist.

import { resolve, join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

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
const { chromium } = await loadPlaywright();

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const target = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
if (!target) {
  console.error(
    'Usage: node responsive-check.mjs <url | file.html> [--widths ...] [--out dir] [--dark] [--json] [--click sel]',
  );
  process.exit(2);
}
const url = existsSync(target) ? pathToFileURL(resolve(target)).href : target;
const widths = opt('widths', '360,390,768,1024,1280,1440').split(',').map(Number);
const outDir = opt('out', 'screenshots/responsive');
const clicks = args.flatMap((a, i) => (a === '--click' ? [args[i + 1]] : []));
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const report = [];
for (const width of widths) {
  const touch = width < 1024;
  const context = await browser.newContext({
    viewport: { width, height: touch ? 800 : 900 },
    hasTouch: touch,
    isMobile: width < 768,
    colorScheme: args.includes('--dark') ? 'dark' : 'light',
  });
  const page = await context.newPage();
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
  const states = [['loaded', null], ...clicks.map((c) => [`after click ${c}`, c])];
  for (const [state, sel] of states) {
    if (sel) {
      try {
        await page.click(sel, { timeout: 2000 });
      } catch {
        report.push({
          width,
          state,
          severity: 'info',
          rule: 'click-skipped',
          message: `${sel} not clickable at this width`,
        });
        continue;
      }
      await page.waitForTimeout(800);
    }
    const found = await page.evaluate(
      ({ touch }) => {
        const out = [];
        const vw = document.documentElement.clientWidth;
        const describe = (el) =>
          el.tagName.toLowerCase() +
          (el.id ? `#${el.id}` : '') +
          (el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '');
        const visible = (el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return (
            cs.display !== 'none' &&
            cs.visibility !== 'hidden' &&
            r.width > 0 &&
            r.height > 0 &&
            cs.opacity !== '0'
          );
        };
        const inScroller = (el) => {
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            const o = getComputedStyle(p).overflowX;
            if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true;
          }
          return false;
        };
        const srOnly = (el) => {
          const r = el.getBoundingClientRect();
          return r.width <= 1 && r.height <= 1;
        };

        if (document.documentElement.scrollWidth > vw + 1) {
          const culprits = [...document.querySelectorAll('body *')]
            .filter(
              (el) => visible(el) && !inScroller(el) && el.getBoundingClientRect().right > vw + 1,
            )
            .slice(0, 5)
            .map(describe);
          out.push({
            severity: 'error',
            rule: 'horizontal-overflow',
            message: `page is ${document.documentElement.scrollWidth}px wide in a ${vw}px viewport; sticking out: ${culprits.join(', ')}`,
          });
        }
        if (touch) {
          const small = [
            ...document.querySelectorAll(
              'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [tabindex="0"]',
            ),
          ]
            .filter((el) => visible(el) && !srOnly(el))
            .filter((el) => {
              // a checkbox/radio's real tap area includes its label
              const boxes = [el, ...(el.labels ?? [])].map((x) => x.getBoundingClientRect());
              return (
                !boxes.some((r) => r.width >= 44 && r.height >= 44) &&
                !(el.labels?.length && boxes.slice(1).some((r) => r.height >= 44))
              );
            })
            .filter(
              (el) =>
                !(
                  el.tagName === 'A' &&
                  getComputedStyle(el).display === 'inline' &&
                  el.closest('p, li')
                ),
            );
          if (small.length)
            out.push({
              severity: 'warning',
              rule: 'tap-target',
              message: `${small.length} tap target(s) under 44×44px: ${small
                .slice(0, 6)
                .map((el) => {
                  const r = el.getBoundingClientRect();
                  return `${describe(el)} ${Math.round(r.width)}×${Math.round(r.height)}`;
                })
                .join(', ')}`,
            });
        }
        const tiny = [...document.querySelectorAll('body *')].filter(
          (el) =>
            visible(el) &&
            !srOnly(el) &&
            [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) &&
            parseFloat(getComputedStyle(el).fontSize) < 12,
        );
        if (tiny.length)
          out.push({
            severity: 'warning',
            rule: 'small-text',
            message: `${tiny.length} element(s) with text under 12px: ${tiny.slice(0, 4).map(describe).join(', ')}`,
          });

        const bars = [...document.querySelectorAll('body *')].filter((el) => {
          const p = getComputedStyle(el).position;
          return (p === 'fixed' || p === 'sticky') && visible(el);
        });
        const nav = { top: 0, side: 0, bottom: 0, items: 0 };
        for (const el of bars) {
          const r = el.getBoundingClientRect();
          const items = el.querySelectorAll('a[href], button').length;
          if (r.bottom >= innerHeight - 2 && r.top > innerHeight / 2 && r.width > vw * 0.6) {
            nav.bottom++;
            nav.items = Math.max(nav.items, items);
            const pad =
              parseFloat(getComputedStyle(document.body).paddingBottom) +
              parseFloat(
                getComputedStyle(document.querySelector('main') ?? document.body).paddingBottom ||
                  0,
              );
            if (pad < r.height)
              out.push({
                severity: 'warning',
                rule: 'bottom-bar-covers-content',
                message: `bottom bar ${describe(el)} is ${Math.round(r.height)}px tall but the page has ~${Math.round(pad)}px bottom padding`,
              });
          } else if (r.top <= 2 && r.width > vw * 0.6) nav.top++;
          else if (r.height > innerHeight * 0.6 && r.width < vw * 0.4) nav.side++;
        }
        const pattern = nav.bottom
          ? `bottom bar (${nav.items} items)`
          : nav.side
            ? 'sidebar'
            : nav.top
              ? 'top bar'
              : document.querySelector('nav')
                ? 'static nav'
                : 'no nav';
        out.push({ severity: 'info', rule: 'nav-pattern', message: pattern });
        if (nav.bottom && (nav.items < 3 || nav.items > 5))
          out.push({
            severity: 'warning',
            rule: 'bottom-bar-items',
            message: `bottom bar has ${nav.items} items; keep 3–5`,
          });
        return out;
      },
      { touch },
    );
    // in-page anchors: is the target heading covered by a sticky/fixed header after jumping to it?
    if (state === 'loaded') {
      const covered = await page.evaluate(async () => {
        const res = [];
        const ids = [
          ...new Set(
            [...document.querySelectorAll('a[href^="#"]')]
              .map((a) => a.getAttribute('href').slice(1))
              .filter(Boolean),
          ),
        ].slice(0, 12);
        for (const id of ids) {
          const t = document.getElementById(id);
          if (!t) continue;
          t.scrollIntoView({ behavior: 'instant', block: 'start' });
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const first = t.querySelector('h1, h2, h3, h4') ?? t;
          const r = first.getBoundingClientRect();
          const bars = [...document.querySelectorAll('body *')].filter((el) => {
            const cs = getComputedStyle(el);
            return (
              (cs.position === 'fixed' || cs.position === 'sticky') &&
              cs.display !== 'none' &&
              el.getBoundingClientRect().top <= 2 &&
              el.getBoundingClientRect().height > 0 &&
              !el.contains(t)
            );
          });
          const bottom = Math.max(0, ...bars.map((b) => b.getBoundingClientRect().bottom));
          if (r.top < bottom - 1) res.push(`#${id} (${Math.round(bottom - r.top)}px hidden)`);
        }
        scrollTo(0, 0);
        return res;
      });
      if (covered.length)
        found.push({
          severity: 'warning',
          rule: 'anchor-under-sticky-header',
          message: `jumping to ${covered.join(', ')} hides its heading under the sticky header; add scroll-padding-top/scroll-margin-top`,
        });
    }
    for (const f of found) report.push({ width, state, ...f });
    if (sel) {
      const shot = join(
        outDir,
        `w${width}${args.includes('--dark') ? '-dark' : ''}-open-${sel.replace(/\W+/g, '-').replace(/^-|-$/g, '')}.png`,
      );
      await page.screenshot({ path: shot });
      report.push({ width, state, severity: 'info', rule: 'screenshot', message: shot });
    }
  }
  const file = join(outDir, `w${width}${args.includes('--dark') ? '-dark' : ''}.png`);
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
    await page.screenshot({ path: file });
    await page.setViewportSize(vp);
  })();
  report.push({ width, state: 'loaded', severity: 'info', rule: 'screenshot', message: file });
  await context.close();
}
await browser.close();

if (args.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  const icon = { error: '✗', warning: '!', info: '·' };
  for (const r of report)
    console.log(
      `${icon[r.severity]} ${String(r.width).padStart(4)}px ${r.state === 'loaded' ? '' : `(${r.state}) `}[${r.rule}] ${r.message}`,
    );
  const errors = report.filter((r) => r.severity === 'error').length;
  const warnings = report.filter((r) => r.severity === 'warning').length;
  console.log(
    `\n${errors} error(s), ${warnings} warning(s) across ${widths.length} widths; screenshots in ${outDir}/ (look at them)`,
  );
}
process.exit(report.some((r) => r.severity === 'error') ? 1 : 0);
