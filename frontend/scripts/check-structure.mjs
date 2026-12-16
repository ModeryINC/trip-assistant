#!/usr/bin/env node
// Static checks of markup and project structure:
//  - images: alt, width/height, lazy loading (except the LCP image), decoding
//  - iframes: lazy loading
//  - one component per file (React/Solid/Preact JSX files), long files
//  - CSS architecture: variables.css and index.css present
//  - basic a11y markup: lang, viewport zoom, positive tabindex, clickable div/span,
//    icon-only buttons without a name, inputs without labels (heuristic)
//
// Usage: node check-structure.mjs [project dir] [--json]   (default: .)
// Exit code 1 when errors exist (warnings alone exit 0).

import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { basename, join, extname, relative } from 'node:path';

const EXT = new Set(['.html', '.astro', '.vue', '.svelte', '.tsx', '.jsx', '.mdx']);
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
  'public',
]);

function walk(p, out) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const n of readdirSync(p)) if (!SKIP_DIRS.has(n)) walk(join(p, n), out);
  } else if (EXT.has(extname(p))) out.push(p);
}

const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;
const attr = (tag, name) =>
  new RegExp(`(?:^|\\s)(?::|v-bind:)?${name}(?:\\s*=|\\s|/?>|$)`, 'i').test(tag);

export function checkMarkup(text, file) {
  const f = [];
  const add = (severity, rule, idx, message) =>
    f.push({ severity, rule, line: lineOf(text, idx), message });
  const isTest = /\.(test|spec)\./.test(file);
  if (isTest) return f;

  let imgIndex = 0;
  for (const m of text.matchAll(/<img\b[^>]*>/gis)) {
    const tag = m[0];
    imgIndex++;
    if (!attr(tag, 'alt'))
      add('error', 'img-alt', m.index, 'img without alt (use alt="" if decorative)');
    if (!(attr(tag, 'width') && attr(tag, 'height')) && !/aspect-ratio/.test(tag))
      add('warning', 'img-dimensions', m.index, 'img without width/height: causes layout shift');
    const eager =
      /fetchpriority\s*=\s*["']?high/i.test(tag) || /loading\s*=\s*["']?eager/i.test(tag);
    if (!attr(tag, 'loading') && !eager)
      add(
        'warning',
        'img-lazy',
        m.index,
        imgIndex === 1
          ? 'first img: if it is the LCP/hero image add fetchpriority="high", otherwise loading="lazy"'
          : 'img without loading="lazy"',
      );
    if (!attr(tag, 'decoding'))
      add('info', 'img-decoding', m.index, 'img without decoding="async"');
  }
  for (const m of text.matchAll(/<iframe\b[^>]*>/gis))
    if (!attr(m[0], 'loading'))
      add(
        'warning',
        'iframe-lazy',
        m.index,
        'iframe without loading="lazy" (or a click-to-load facade)',
      );

  for (const m of text.matchAll(/<html\b[^>]*>/gi))
    if (!attr(m[0], 'lang')) add('error', 'html-lang', m.index, '<html> without lang');
  for (const m of text.matchAll(/<meta[^>]+viewport[^>]*>/gi))
    if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(m[0]))
      add('error', 'zoom-disabled', m.index, 'viewport meta disables zoom');
  for (const m of text.matchAll(/tabindex\s*=\s*["'{]?\s*([1-9]\d*)/gi))
    add(
      'error',
      'positive-tabindex',
      m.index,
      `tabindex="${m[1]}" breaks focus order; use 0 or -1`,
    );
  for (const m of text.matchAll(
    /<(div|span|li|img)\b[^>]*(\sonClick|\s@click|\son:click|\sonclick|\(click\))\s*=/gi,
  ))
    if (!/role\s*=\s*["']?(button|link)/i.test(m[0]))
      add(
        'error',
        'clickable-non-interactive',
        m.index,
        `<${m[1]}> with a click handler: use <button> or <a href>`,
      );
  for (const m of text.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const [, attrs, inner] = m;
    const visibleText = inner
      .replace(/<slot\b[^>]*>/gi, 'slot') // Vue/Svelte/Astro: the slot supplies the name
      .replace(/<svg[\s\S]*?<\/svg>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\{[^}]*\}/g, 'x')
      .trim();
    if (
      !visibleText &&
      !/aria-label|aria-labelledby|title=/.test(attrs) &&
      !/visually-hidden|sr-only/.test(inner)
    )
      add('error', 'button-name', m.index, 'icon-only button without an accessible name');
  }
  for (const m of text.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
    const a = m[2];
    if (/type\s*=\s*["']?(hidden|submit|button|reset|image)/i.test(a)) continue;
    const id = a.match(/\bid\s*=\s*["']([^"']+)/)?.[1];
    const labelled =
      /aria-label|aria-labelledby/.test(a) ||
      (id && new RegExp(`for\\s*=\\s*["']${id}["']|htmlFor\\s*=\\s*["']${id}["']`).test(text));
    const wrapped = /<label\b[^>]*>(?:(?!<\/label>)[\s\S])*$/i.test(
      text.slice(Math.max(0, m.index - 400), m.index),
    );
    if (!labelled && !wrapped)
      add(
        'warning',
        'input-label',
        m.index,
        `<${m[1]}> may have no label (no for/id match, aria-label or wrapping label)`,
      );
  }

  // one component per file (JSX-based frameworks; SFC frameworks are one per file by design)
  if (/\.(tsx|jsx)$/.test(file)) {
    const comps = [
      ...text.matchAll(
        /^(?:export\s+(?:default\s+)?)?(?:function\s+([A-Z]\w*)\s*\(|const\s+([A-Z]\w*)\s*(?::[^=]+)?=\s*(?:\([^)]*\)|\w+)\s*=>)/gm,
      ),
    ].map((m) => m[1] ?? m[2]);
    if (comps.length > 1)
      add(
        'warning',
        'one-component-per-file',
        0,
        `${comps.length} components in one file (${comps.join(', ')}): move each to its own file`,
      );
  }
  const lines = text.split('\n').length;
  if (lines > 250 && !/design-preview\.html$/.test(file))
    add('info', 'long-file', 0, `${lines} lines: consider splitting by responsibility`);
  return f;
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith('--')) ?? '.';
  const files = [];
  walk(root, files);
  const all = files.flatMap((file) =>
    checkMarkup(readFileSync(file, 'utf8'), file).map((x) => ({ file: relative('.', file), ...x })),
  );

  // CSS architecture
  const cssFiles = [];
  (function w(p) {
    let st;
    try {
      st = statSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) {
      for (const n of readdirSync(p)) if (!SKIP_DIRS.has(n)) w(join(p, n));
    } else if (/\.(css|scss)$/.test(p)) cssFiles.push(p);
  })(root);
  const has = (n) => cssFiles.some((p) => basename(p) === n);
  if (!has('variables.css') && !has('variables.scss'))
    all.push({
      file: root,
      line: 0,
      severity: 'error',
      rule: 'css-variables-file',
      message: 'no variables.css: all design tokens belong in src/styles/variables.css',
    });
  if (!has('index.css') && !has('index.scss'))
    all.push({
      file: root,
      line: 0,
      severity: 'warning',
      rule: 'css-index-file',
      message: 'no index.css with the base styles (@layer order, reset, base)',
    });
  if (existsSync(join(root, 'package.json'))) {
    const pkg = readFileSync(join(root, 'package.json'), 'utf8');
    if (!/"test"\s*:/.test(pkg))
      all.push({
        file: 'package.json',
        line: 0,
        severity: 'warning',
        rule: 'no-test-script',
        message: 'no "test" script',
      });
  }

  if (args.includes('--json')) console.log(JSON.stringify(all, null, 2));
  else {
    const icon = { error: '✗', warning: '!', info: '·' };
    for (const x of all)
      console.log(`${icon[x.severity]} ${x.file}:${x.line}  [${x.rule}] ${x.message}`);
    const c = (s) => all.filter((x) => x.severity === s).length;
    console.log(
      `\n${c('error')} error(s), ${c('warning')} warning(s), ${c('info')} info in ${files.length} file(s)`,
    );
  }
  process.exit(all.some((x) => x.severity === 'error') ? 1 : 0);
}
