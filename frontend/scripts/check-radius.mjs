#!/usr/bin/env node
// Browser check of the nested radius rule: outer radius = inner radius + gap.
//
// Usage: node check-radius.mjs <url | path/to/file.html> [--tolerance 2] [--width 1280] [--dark]
//                              [--click <selector>]...
//
// --click (repeatable) opens hidden states such as menus, popovers and dialogs:
// the page is checked first as loaded, then again after each click once its
// animations have finished.
//
// For every rounded element that sits in a corner of a rounded ancestor (the
// same distance from both edges of that corner), it compares the ancestor's
// corner radius with the child's radius plus the gap. Pills/circles use their
// effective radius (min(r, w/2, h/2)). Exit code 1 when violations are found.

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

const { chromium } = await loadPlaywright();

const args = process.argv.slice(2);
const target = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
if (!target) {
  console.error(
    'Usage: node check-radius.mjs <url | file.html> [--tolerance 2] [--width 1280] [--dark] [--click <selector>]...',
  );
  process.exit(2);
}
const url = existsSync(target) ? pathToFileURL(resolve(target)).href : target;
const tolerance = Number(opt('tolerance', 2));

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: Number(opt('width', 1280)), height: 900 },
});
if (args.includes('--dark')) await page.emulateMedia({ colorScheme: 'dark' });
await page.goto(url, { waitUntil: 'networkidle' });

const checkPage = () =>
  page.evaluate((tol) => {
    const corners = [
      ['TopLeft', (p, c) => [c.left - p.left, c.top - p.top]],
      ['TopRight', (p, c) => [p.right - c.right, c.top - p.top]],
      ['BottomLeft', (p, c) => [c.left - p.left, p.bottom - c.bottom]],
      ['BottomRight', (p, c) => [p.right - c.right, p.bottom - c.bottom]],
    ];
    const radius = (el, rect, corner) => {
      const r = parseFloat(getComputedStyle(el)[`border${corner}Radius`]) || 0;
      return Math.min(r, rect.width / 2, rect.height / 2);
    };
    const describe = (el) => {
      let s = el.tagName.toLowerCase();
      if (el.id) s += `#${el.id}`;
      if (el.classList.length) s += '.' + [...el.classList].slice(0, 3).join('.');
      return s;
    };
    const visible = (el) => {
      const cs = getComputedStyle(el);
      return (
        cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 0
      );
    };
    const out = [];
    const all = [...document.querySelectorAll('body *')].filter(visible);
    for (const child of all) {
      const cRect = child.getBoundingClientRect();
      // nearest rounded ancestor
      let parent = child.parentElement;
      const between = [];
      while (parent && parent !== document.body) {
        const pr = parent.getBoundingClientRect();
        if (corners.some(([c]) => radius(parent, pr, c) > 0)) break;
        between.push(parent);
        parent = parent.parentElement;
      }
      if (!parent || parent === document.body) continue;
      const pRect = parent.getBoundingClientRect();
      for (const [corner, gapOf] of corners) {
        const inner = radius(child, cRect, corner);
        const outer = radius(parent, pRect, corner);
        if (inner <= 0 && outer <= 0) continue;
        const [gx, gy] = gapOf(pRect, cRect);
        if (gx < 0 || gy < 0) continue; // overflowing
        // clipped by the parent's rounded corner? (child's corner lies outside the parent's arc)
        if (outer > 0 && gx < outer && gy < outer) {
          const cx = gx + inner,
            cy = gy + inner; // child's corner arc centre, measured from the parent's corner
          const px = cx - inner / Math.SQRT2,
            py = cy - inner / Math.SQRT2; // outermost point of the child's corner
          const dist = Math.hypot(outer - px, outer - py);
          if (px < outer && py < outer && dist > outer + tol) {
            const clips =
              ['hidden', 'clip'].includes(getComputedStyle(parent).overflow) ||
              ['hidden', 'clip'].includes(getComputedStyle(parent).overflowX);
            // full-bleed media/backgrounds/bars (or content inside one) are clipped to the parent's shape on purpose
            if (
              clips &&
              [child, ...between].some((el) => {
                const [bx, by] = gapOf(pRect, el.getBoundingClientRect());
                return bx <= tol && by <= tol;
              })
            )
              continue;
            out.push(
              `${describe(parent)} > ${describe(child)} [${corner}]: ${clips ? 'is CLIPPED by' : 'pokes out of'} the parent's ${outer.toFixed(0)}px rounded corner (gap ${gx.toFixed(0)}/${gy.toFixed(0)}px) → move it inward or reduce the parent radius`,
            );
            continue;
          }
        }
        if (Math.abs(gx - gy) > tol) continue; // not concentric to this corner
        const gap = (gx + gy) / 2;
        if (gap > 64) continue; // far from the corner: rule doesn't apply
        if (inner <= 0) continue; // square child inside rounded parent is fine
        const expected = inner + gap;
        if (Math.abs(outer - expected) > tol) {
          out.push(
            `${describe(parent)} > ${describe(child)} [${corner}]: outer ${outer.toFixed(1)}px, inner ${inner.toFixed(1)}px, gap ${gap.toFixed(1)}px → outer should be ${expected.toFixed(1)}px (or inner ${Math.max(0, outer - gap).toFixed(1)}px)`,
          );
        }
      }
    }
    return [...new Set(out)];
  }, tolerance);

const clicks = args.flatMap((a, i) => (a === '--click' ? [args[i + 1]] : []));
const problems = (await checkPage()).map((p) => `[loaded] ${p}`);
for (const selector of clicks) {
  try {
    await page.click(selector, { timeout: 3000 });
  } catch {
    console.log(`· --click ${selector}: not visible/clickable at this width, state skipped`);
    continue;
  }
  // let opening animations settle before measuring (bounded, in case something loops forever)
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
      new Promise((r) => setTimeout(r, 3000)),
    ]),
  );
  for (const p of await checkPage()) problems.push(`[after click ${selector}] ${p}`);
}

await browser.close();
for (const p of problems) console.log(p);
console.log(
  problems.length ? `\n✗ ${problems.length} nested radius violation(s)` : '✓ nested radius OK',
);
process.exit(problems.length ? 1 : 0);
