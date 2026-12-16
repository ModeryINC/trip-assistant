#!/usr/bin/env node
// Static check of the 4px grid rule.
//
// Usage: node check-grid.mjs [dirs or files...]   (default: src)
//
// Scans .css .scss .sass .less .vue .svelte .astro .html .tsx .jsx .ts .js files for
// spacing/size/radius/offset declarations whose px value is not a multiple of 4
// (rem/em: not a multiple of 0.25), Tailwind arbitrary values like p-[13px], and
// Tailwind half-step spacing utilities (p-0.5 = 2px, m-1.5 = 6px, ...).
//
// Not checked on purpose: border/outline widths, font-size, letter-spacing,
// line-height (see SKILL.md). Hairlines (±1px, e.g. the visually-hidden
// pattern width:1px; margin:-1px) are allowed. Custom properties whose name
// says they hold a size (--*space*, --*size*, --*width*, --*radius*...) are
// checked too, allowing 1px/2px strokes. Silence one line with a `grid-ignore` comment.
// Exit code 1 when violations are found.

import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const EXT = new Set([
  '.css',
  '.scss',
  '.sass',
  '.less',
  '.vue',
  '.svelte',
  '.astro',
  '.html',
  '.tsx',
  '.jsx',
  '.ts',
  '.js',
  '.mdx',
]);
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.astro',
  'coverage',
  '.git',
  'playwright-report',
  'test-results',
]);

// CSS properties (kebab or camelCase) that must sit on the grid
const PROP =
  /(?:^|[\s{;"'`(,])((?:margin|padding|scroll-margin|scroll-padding|inset)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|gap|row-gap|column-gap|top|right|bottom|left|(?:min-|max-)?(?:width|height|inline-size|block-size)|border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius|border-spacing|outline-offset|translate|transform|flex-basis|(?:margin|padding|inset|scrollMargin|scrollPadding)(?:Top|Right|Bottom|Left|Block|Inline)?(?:Start|End)?|rowGap|columnGap|(?:min|max)(?:Width|Height)|borderRadius|border(?:Top|Bottom)(?:Left|Right)Radius|flexBasis|outlineOffset)\s*:\s*((?:[^;}\n,(]|\([^)\n]*\))+)/gi;

// custom properties that hold sizes: --space-3, --bar-width, --radius-inner, --header-height...
const CUSTOM_PROP =
  /(--[\w-]*(?:space|spacing|gap|gutter|pad|padding|margin|size|width|height|radius|inset|offset|distance|travel)[\w-]*)\s*:\s*([^;}\n]+)/gi;

const NUM = /(-?\d*\.?\d+)(px|rem|em)\b/g;
const TW_ARBITRARY =
  /\b-?(?:p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|[wh]|min-[wh]|max-[wh]|size|rounded(?:-[a-z]+)?|translate-[xy]|basis)-\[(-?\d*\.?\d+)(px|rem)\]/g;
const TW_HALF =
  /(?:^|[\s"'`])-?((?:p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|translate-[xy])-(?:0\.5|1\.5|2\.5|3\.5))(?=[\s"'`]|$)/g;

function toPx(value, unit) {
  return unit === 'px' ? value : value * 16;
}

function onGrid(px) {
  if (Math.abs(px) >= 999) return true; // pill/circle sentinels such as 9999px
  return Math.abs(px % 4) < 1e-6 || Math.abs(Math.abs(px % 4) - 4) < 1e-6;
}

function nearest(px, unit) {
  const lo = Math.floor(px / 4) * 4;
  const hi = lo + 4;
  const fmt = (v) => (unit === 'px' ? `${v}px` : `${v / 16}${unit}`);
  return `${fmt(lo)} or ${fmt(hi)}`;
}

function walk(p, out) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const name of readdirSync(p)) if (!SKIP_DIRS.has(name)) walk(join(p, name), out);
  } else if (EXT.has(extname(p))) out.push(p);
}

export function checkSource(text) {
  const problems = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (line.includes('grid-ignore')) return;
    for (const m of line.matchAll(PROP)) {
      const [, prop, value] = m;
      // bare numbers in JS style objects mean px (React: style={{ paddingTop: 7 }})
      const bare = value.trim().replace(/^['"`]|['"`]$/g, '');
      if (/^-?\d*\.?\d+$/.test(bare) && !onGrid(parseFloat(bare))) {
        problems.push({
          line: i + 1,
          msg: `${prop}: ${bare} (px) is off the 4px grid (use ${nearest(parseFloat(bare), 'px')})`,
        });
      }
      for (const n of value.matchAll(NUM)) {
        const v = parseFloat(n[1]);
        const px = toPx(v, n[2]);
        if (Math.abs(px) === 1) continue; // hairlines and the visually-hidden pattern
        if (!onGrid(px))
          problems.push({
            line: i + 1,
            msg: `${prop}: ${n[0]} is off the 4px grid (use ${nearest(px, n[2])})`,
          });
      }
    }
    for (const m of line.matchAll(CUSTOM_PROP)) {
      const [, name, value] = m;
      for (const n of value.matchAll(NUM)) {
        const px = toPx(parseFloat(n[1]), n[2]);
        if (Math.abs(px) <= 2) continue; // 1px/2px strokes and hairlines
        if (!onGrid(px))
          problems.push({
            line: i + 1,
            msg: `${name}: ${n[0]} is off the 4px grid (use ${nearest(px, n[2])})`,
          });
      }
    }
    for (const m of line.matchAll(TW_ARBITRARY)) {
      const px = toPx(parseFloat(m[1]), m[2]);
      if (!onGrid(px))
        problems.push({
          line: i + 1,
          msg: `${m[0]} is off the 4px grid (use ${nearest(px, m[2])})`,
        });
    }
    for (const m of line.matchAll(TW_HALF)) {
      problems.push({ line: i + 1, msg: `${m[1]} is a half step (2/6/10/14px), off the 4px grid` });
    }
  });
  return problems;
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const targets = process.argv.slice(2);
  const files = [];
  for (const t of targets.length ? targets : ['src']) walk(t, files);
  let count = 0;
  for (const f of files) {
    for (const p of checkSource(readFileSync(f, 'utf8'))) {
      console.log(`${f}:${p.line}  ${p.msg}`);
      count++;
    }
  }
  console.log(
    count
      ? `\n✗ ${count} value(s) off the 4px grid in ${files.length} file(s)`
      : `✓ 4px grid OK (${files.length} file(s))`,
  );
  process.exit(count ? 1 : 0);
}
