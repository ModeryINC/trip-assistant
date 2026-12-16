#!/usr/bin/env node
// Reports raw design values outside variables.css: colors, spacing, radii,
// font sizes/families, line heights, shadows, z-index, durations.
// All of them should be var(--token) defined in src/styles/variables.css.
//
// Usage: node check-css-vars.mjs [dirs or files...] [--json]   (default: src)
//
// Scans .css/.scss/.less files and <style> blocks in .vue/.svelte/.astro/.html.
// Allowed raw values: 0, auto, none, inherit, initial, unset, currentColor,
// transparent, percentages, fr, 1px/2px borders and outlines, keywords.
// Silence a line with a `vars-ignore` comment. Exit code 1 when findings exist.

import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

const STYLE_EXT = new Set(['.css', '.scss', '.less']);
const BLOCK_EXT = new Set(['.vue', '.svelte', '.astro', '.html']);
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
const TOKEN_FILES = new Set(['variables.css', 'variables.scss']);

const COLOR_PROPS =
  /^(color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(-color)?|column-rule(-color)?|scrollbar-color)$/;
const SIZE_PROPS =
  /^(margin|padding|scroll-margin|scroll-padding|inset)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$|^(gap|row-gap|column-gap|top|right|bottom|left|border(-(top|bottom|start|end)-(left|right|start|end))?-radius|font-size|line-height|letter-spacing|box-shadow|text-shadow)$/;
const TIME_PROPS =
  /^(transition|transition-duration|transition-delay|animation|animation-duration|animation-delay)$/;
const RAW_COLOR =
  /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|navy|teal|silver|gold)\b/i;
const RAW_LEN = /(?<![\w-])(-?\d*\.?\d+)(px|rem|em)\b/g;
const RAW_TIME = /(?<![\w-])\d*\.?\d+m?s\b/;

function walk(p, out) {
  let st;
  try {
    st = statSync(p);
  } catch {
    return;
  }
  if (st.isDirectory()) {
    for (const n of readdirSync(p)) if (!SKIP_DIRS.has(n)) walk(join(p, n), out);
  } else if (STYLE_EXT.has(extname(p)) || BLOCK_EXT.has(extname(p))) out.push(p);
}

/** Returns [{line, prop, value}] for declarations in CSS text starting at a line offset. */
function declarations(css, lineOffset) {
  const out = [];
  const re = /([a-z-]+|--[\w-]+)\s*:\s*([^;{}]+)(?=[;}])/gi;
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  for (const m of clean.matchAll(re)) {
    // skip selectors like a:hover { -- a declaration's value never contains '{'
    const line = lineOffset + clean.slice(0, m.index).split('\n').length;
    out.push({ line, prop: m[1].toLowerCase(), value: m[2].trim() });
  }
  return out;
}

export function checkCss(css, lineOffset = 0, rawLines = css.split('\n')) {
  const findings = [];
  for (const { line, prop, value } of declarations(css, lineOffset)) {
    if ((rawLines[line - 1 - lineOffset] ?? '').includes('vars-ignore')) continue;
    if (/^@|^(content|src|grid-template|grid-area|font-feature|unicode-range)/.test(prop)) continue;
    const custom = prop.startsWith('--');
    const v = value.replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, 'VAR');
    if ((COLOR_PROPS.test(prop) || custom) && RAW_COLOR.test(v) && !/url\(/.test(v)) {
      findings.push({
        line,
        rule: custom ? 'token-outside-variables' : 'raw-color',
        message: custom
          ? `${prop}: ${value} is a token defined outside variables.css; move it there`
          : `${prop}: ${value} uses a raw color; use a color token from variables.css`,
      });
      continue;
    }
    if (SIZE_PROPS.test(prop) || custom) {
      for (const n of v.matchAll(RAW_LEN)) {
        const px = n[2] === 'px' ? Math.abs(parseFloat(n[1])) : Math.abs(parseFloat(n[1])) * 16;
        if (
          px === 0 ||
          (px <= 2 && /border|outline|shadow/.test(prop)) ||
          (custom && px <= 2) ||
          (px === 1 && /^margin/.test(prop))
        )
          continue; // -1px: visually-hidden pattern
        findings.push({
          line,
          rule: custom ? 'token-outside-variables' : 'raw-length',
          message: custom
            ? `${prop}: ${value} is a token defined outside variables.css; move it there (or derive it from tokens)`
            : `${prop}: ${value} uses raw ${n[0]}; use a spacing/size/radius/type token`,
        });
        break;
      }
    }
    if (prop === 'z-index' && /^-?\d+$/.test(v) && Math.abs(Number(v)) > 1) {
      findings.push({
        line,
        rule: 'raw-z-index',
        message: `z-index: ${value}; use a z-index layer token`,
      });
    }
    if (prop === 'font-family' && !/VAR|inherit/.test(v)) {
      findings.push({ line, rule: 'raw-font', message: `font-family: ${value}; use a font token` });
    }
    // 1ms/0.01ms are the reduced-motion override, not a design duration
    if (
      TIME_PROPS.test(prop) &&
      RAW_TIME.test(v.replace(/(?<![\w.])0?\.0*1m?s\b|(?<![\w.])1ms\b/g, ''))
    ) {
      findings.push({
        line,
        rule: 'raw-duration',
        message: `${prop}: ${value} uses a raw duration; use a motion token`,
      });
    }
  }
  return findings;
}

export function checkFile(file) {
  const text = readFileSync(file, 'utf8');
  if (TOKEN_FILES.has(basename(file))) return [];
  if (STYLE_EXT.has(extname(file))) return checkCss(text);
  const findings = [];
  for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    const offset = text.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length - 1;
    findings.push(...checkCss(m[1], offset, text.split('\n')));
  }
  return findings;
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const files = [];
  for (const t of args
    .filter((a) => !a.startsWith('--'))
    .concat(args.some((a) => !a.startsWith('--')) ? [] : ['src']))
    walk(t, files);
  const all = files.flatMap((f) => checkFile(f).map((x) => ({ file: f, ...x })));
  if (json) console.log(JSON.stringify(all, null, 2));
  else {
    for (const f of all) console.log(`${f.file}:${f.line}  [${f.rule}] ${f.message}`);
    console.log(
      all.length
        ? `\n✗ ${all.length} raw value(s) outside variables.css in ${files.length} file(s)`
        : `✓ all design values come from variables (${files.length} file(s))`,
    );
  }
  process.exit(all.length ? 1 : 0);
}
