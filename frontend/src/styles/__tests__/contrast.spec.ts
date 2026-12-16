// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../variables.css', import.meta.url), 'utf8');

/** All `--name: value;` declarations (values may span lines). */
const declarations = new Map(
  [...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
    name!,
    value!.replace(/\s+/g, ' ').trim(),
  ]),
);

type Theme = 'light' | 'dark';

function resolve(value: string, theme: Theme): string {
  const ld = value.match(/^light-dark\((.+)\)$/);
  if (ld) {
    // split on the top-level comma
    let depth = 0;
    const inner = ld[1]!;
    const at = [...inner].findIndex((ch) => {
      depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
      return ch === ',' && depth === 0;
    });
    return resolve((theme === 'light' ? inner.slice(0, at) : inner.slice(at + 1)).trim(), theme);
  }
  const ref = value.match(/^var\((--[\w-]+)\)$/);
  if (ref) return resolve(declarations.get(ref[1]!)!, theme);
  return value;
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? hex.replace(/\w/g, '$&$&') : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(fg: string, bg: string, theme: Theme): number {
  const [a, b] = [fg, bg].map((t) => luminance(resolve(declarations.get(`--color-${t}`)!, theme)));
  return (Math.max(a!, b!) + 0.05) / (Math.min(a!, b!) + 0.05);
}

// [foreground, background, minimum ratio] — 4.5 text, 3 large text / UI graphics
const pairs: [string, string, number][] = [
  ['text', 'surface', 4.5],
  ['text', 'bg', 4.5],
  ['muted', 'surface', 4.5],
  ['muted', 'bg', 4.5],
  ['link', 'surface', 4.5],
  ['link', 'bg', 4.5],
  ['secondary', 'surface', 4.5],
  ['on-secondary', 'secondary', 4.5],
  ['on-accent', 'accent', 4.5],
  ['nav-text', 'nav-bg', 4.5],
  ['nav-muted', 'nav-bg', 4.5],
  ['danger', 'surface', 4.5],
  ['warning', 'surface', 4.5],
  ['success', 'surface', 4.5],
  ['accent', 'surface', 3],
  ['border', 'surface', 3],
  ['highlight', 'surface', 3],
  ['focus', 'bg', 3],
  ['focus', 'surface', 3],
];

describe.each<Theme>(['light', 'dark'])('%s theme contrast (WCAG AA)', (theme) => {
  it.each(pairs)('%s on %s ≥ %d:1', (fg, bg, min) => {
    expect(contrast(fg, bg, theme)).toBeGreaterThanOrEqual(min);
  });
});

describe('token file', () => {
  it('never wraps non-color values in light-dark()', () => {
    const themed = [...declarations].filter(([, value]) => value.startsWith('light-dark('));
    expect(themed.filter(([name]) => !name.startsWith('--color-'))).toEqual([]);
  });
});
