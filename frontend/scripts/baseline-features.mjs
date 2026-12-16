#!/usr/bin/env node
// Build a cheat sheet of modern HTML/CSS (and UI-related Web API) features that
// are Baseline, i.e. shipped in Chrome, Edge, Firefox and Safari, from the
// official web-features dataset (the data behind Baseline on MDN and caniuse).
//
// Usage:
//   node baseline-features.mjs [--since 2019-01-01] [--out docs/web-platform.md] [--no-api] [--upcoming]
//
//   --since     only list features that became Baseline on/after this date
//               (older ones like flexbox are assumed known). Default: 2019-01-01
//   --out       write markdown to this file (default: stdout)
//   --no-api    skip JS Web APIs, keep HTML + CSS only
//   --upcoming  also list features shipped in 2 of the 3 engines (progressive enhancement only)
//
// web-features is resolved from the current project, or installed once into a
// temp cache if missing.

import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const since = opt('since', '2019-01-01');
const outFile = opt('out');
const withApi = !args.includes('--no-api');
const upcoming = args.includes('--upcoming');

async function loadWebFeatures() {
  try {
    return await import('web-features');
  } catch {
    const cache = join(tmpdir(), 'webcraft-web-features');
    const pkg = join(cache, 'node_modules', 'web-features');
    if (!existsSync(pkg)) {
      mkdirSync(cache, { recursive: true });
      console.error(`installing web-features into ${cache} ...`);
      execSync('npm i --no-audit --no-fund --silent web-features@latest', {
        cwd: cache,
        stdio: 'inherit',
      });
    }
    const require = createRequire(join(cache, 'noop.js'));
    return await import(pathToFileURL(require.resolve('web-features')).href);
  }
}

const { features, groups } = await loadWebFeatures();
const wfVersion = (() => {
  try {
    const require = createRequire(import.meta.url);
    return require('web-features/package.json').version;
  } catch {
    return 'latest';
  }
})();

// Category by the compat keys a feature covers
function category(f) {
  const keys = f.compat_features ?? [];
  if (keys.some((k) => k.startsWith('css.'))) return 'CSS';
  if (keys.some((k) => k.startsWith('html.'))) return 'HTML';
  if (keys.some((k) => k.startsWith('api.'))) return 'Web APIs';
  return 'Other';
}

// Web APIs worth knowing for UI work; the full API list is long and mostly irrelevant here
const UI_API_GROUPS = new Set([
  'animation',
  'view-transitions',
  'scrolling',
  'dom',
  'html',
  'forms',
  'intersection-observer',
  'resize-observer',
  'popover',
  'dialog',
  'clipboard',
  'images',
  'fonts',
  'custom-elements',
  'performance',
  'web-animations',
  'storage',
  'pointer-events',
  'selection',
  'fullscreen',
  'navigation',
]);

const short = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const monthOf = (d) => (d ? d.replace(/^(≤?\d{4}-\d{2}).*/, '$1') : '?');
const groupName = (f) => {
  const g = Array.isArray(f.group) ? f.group[0] : f.group;
  return g ? (groups[g]?.name ?? g) : 'Misc';
};
const groupIds = (f) => (Array.isArray(f.group) ? f.group : f.group ? [f.group] : []);

const rows = [];
const soon = [];
for (const [id, f] of Object.entries(features)) {
  if (f.kind && f.kind !== 'feature') continue;
  if (f.discouraged) continue;
  const cat = category(f);
  if (cat === 'Other') continue;
  if (cat === 'Web APIs' && (!withApi || !groupIds(f).some((g) => UI_API_GROUPS.has(g)))) continue;
  const st = f.status ?? {};
  if (st.baseline === 'high' || st.baseline === 'low') {
    if ((st.baseline_low_date ?? '0').replace('≤', '') < since) continue; // '≤2020-01' means on or before: compare the date itself
    rows.push({ id, f, cat, st });
  } else if (upcoming) {
    const s = st.support ?? {};
    const engines = [s.chrome, s.firefox, s.safari].filter(Boolean).length;
    if (engines === 2) soon.push({ id, f, cat, st });
  }
}

const line = ({ id, f, st }) => {
  const label =
    st.baseline === 'high'
      ? `widely available (since ${monthOf(st.baseline_high_date)})`
      : `newly available (${monthOf(st.baseline_low_date)})`;
  return `- **${f.name}** \`${id}\`: ${short(f.description)} _${label}_`;
};

let md = `# Web platform cheat sheet\n\n`;
md += `Generated ${new Date().toISOString().slice(0, 10)} from web-features ${wfVersion} (Baseline data: Chrome, Edge, Firefox, Safari).\n`;
md += `Lists features that became Baseline since ${since}. "Widely available" = in all engines for 30+ months; "newly available" = in all engines, some users may still be on older versions, so add a fallback when the feature is essential.\n\n`;
md += `## Use by default (curated)\n\n<!-- The agent fills this in: the 15–30 features from the lists below this project will actually use, with a one-line "how" each (checked via modern-web-guidance). -->\n\n`;

for (const cat of ['HTML', 'CSS', 'Web APIs']) {
  const list = rows.filter((r) => r.cat === cat);
  if (!list.length) continue;
  md += `## ${cat} (${list.length})\n\n`;
  const byGroup = new Map();
  for (const r of list) {
    const g = groupName(r.f);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(r);
  }
  for (const g of [...byGroup.keys()].sort()) {
    md += `### ${g}\n\n`;
    for (const r of byGroup
      .get(g)
      .sort((a, b) => (b.st.baseline_low_date ?? '').localeCompare(a.st.baseline_low_date ?? '')))
      md += line(r) + '\n';
    md += '\n';
  }
}

if (upcoming && soon.length) {
  md += `## Not Baseline yet: shipped in 2 of 3 engines (progressive enhancement only, with @supports / feature detection)\n\n`;
  for (const { id, f, st } of soon.sort((a, b) => a.f.name.localeCompare(b.f.name))) {
    const s = st.support ?? {};
    const missing = ['chrome', 'firefox', 'safari'].filter((e) => !s[e]).join(', ');
    md += `- **${f.name}** \`${id}\`: ${short(f.description)} _missing: ${missing}_\n`;
  }
  md += '\n';
}

if (outFile) {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, md);
  console.error(
    `wrote ${outFile}: ${rows.length} Baseline features${upcoming ? `, ${soon.length} upcoming` : ''}`,
  );
} else process.stdout.write(md);
