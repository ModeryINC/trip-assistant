#!/usr/bin/env node
// Run every automated webcraft check on an existing site and collect the raw
// results in one markdown file for the audit (see references/audit.md).
//
// Usage: node audit.mjs [project dir] [--url http://localhost:4321] [--src src]
//          [--click <selector>]... [--out docs/audit] [--pages /,/kontakt]
//
// Static checks (always): structure/markup/a11y markup, raw values outside
// variables.css, 4px grid, and the project's own lint/format/test scripts.
// Browser checks (with --url, or a static index.html): responsive layout at 6
// widths with screenshots, nested radius, axe-core WCAG 2.2 AA in light and dark.
// Writes <out>/audit-raw.md and prints a summary. Never changes project files.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const root = resolve(
  args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? '.',
);
const src = resolve(root, opt('src', existsSync(join(root, 'src')) ? 'src' : '.'));
const outDir = resolve(root, opt('out', 'docs/audit'));
const clicks = args.flatMap((a, i) => (a === '--click' ? ['--click', args[i + 1]] : []));
let url = opt('url');
if (!url)
  for (const f of ['index.html', 'dist/index.html'])
    if (existsSync(join(root, f))) {
      url = pathToFileURL(join(root, f)).href;
      break;
    }
const pages = opt('pages', '/').split(',');
mkdirSync(outDir, { recursive: true });

const sections = [];
function run(title, cmd, cmdArgs, { cwd = root, timeout = 300000 } = {}) {
  process.stderr.write(`· ${title} ...\n`);
  let out = '',
    code = 0;
  try {
    out = execFileSync(cmd, cmdArgs, {
      cwd,
      encoding: 'utf8',
      timeout,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 20e6,
    });
  } catch (e) {
    code = e.status ?? 1;
    out = `${e.stdout ?? ''}${e.stderr ?? ''}` || String(e.message);
  }
  if (code === 0 && /\b[1-9]\d* warning/.test(out)) code = 1; // warnings are findings in an audit
  // keep the summary lines (totals are printed last) when a long output is cut
  const trimmed =
    out.length > 40000 ? out.slice(0, 36000) + '\n… (truncated) …\n' + out.slice(-4000) : out;
  sections.push({ title, code, out: trimmed.trim() });
}
const node = process.execPath;

run('Structure, lazy loading, a11y markup', node, [join(here, 'check-structure.mjs'), root]);
run('Raw values outside variables.css', node, [join(here, 'check-css-vars.mjs'), src]);
run('4px grid', node, [join(here, 'check-grid.mjs'), src]);

if (existsSync(join(root, 'package.json'))) {
  const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts ?? {};
  for (const s of ['lint', 'format:check', 'typecheck', 'test'])
    if (scripts[s]) run(`npm run ${s}`, 'npm', ['run', s, '--silent']);
  if (!scripts['format:check'] && existsSync(join(root, 'node_modules/.bin/prettier')))
    run('prettier --check', join(root, 'node_modules/.bin/prettier'), ['--check', '.']);
  // less code: unused files, exports and dependencies
  if (scripts['check:unused'])
    run('npm run check:unused', 'npm', ['run', 'check:unused', '--silent']);
  else if (existsSync(join(root, 'node_modules/.bin/knip')))
    run('knip (unused code)', join(root, 'node_modules/.bin/knip'), []);
  else
    sections.push({
      title: 'Unused code (knip)',
      code: 1,
      out: 'knip not installed: review unused files, exports and dependencies by hand, or add knip (after vetting) as check:unused.',
    });
}

async function axeAudit(base) {
  const req = createRequire(join(root, 'package.json'));
  let axePath;
  try {
    axePath = req.resolve('axe-core/axe.min.js');
  } catch {
    const cache = join(tmpdir(), 'webcraft-axe');
    if (!existsSync(join(cache, 'node_modules/axe-core'))) {
      mkdirSync(cache, { recursive: true });
      execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', 'axe-core'], { cwd: cache });
    }
    axePath = join(cache, 'node_modules/axe-core/axe.min.js');
  }
  let pw;
  for (const n of ['playwright', '@playwright/test']) {
    try {
      pw = await import(n);
      break;
    } catch {}
    try {
      pw = req(n);
      break;
    } catch {}
    try {
      pw = createRequire(import.meta.url)(n);
      break;
    } catch {}
  }
  if (!pw) return 'Playwright not available: axe skipped';
  const browser = await pw.chromium.launch();
  const lines = [];
  let violations = 0;
  for (const path of pages) {
    for (const [label, viewport, scheme, motion] of [
      ['mobile light', { width: 390, height: 844 }, 'light'],
      ['mobile dark', { width: 390, height: 844 }, 'dark'],
      ['desktop light', { width: 1280, height: 900 }, 'light'],
      ['desktop dark', { width: 1280, height: 900 }, 'dark'],
      ['mobile reduced-motion', { width: 390, height: 844 }, 'light', 'reduce'],
    ]) {
      const page = await browser.newPage({
        viewport,
        colorScheme: scheme,
        reducedMotion: motion ?? 'no-preference',
      });
      const target = base.startsWith('file:') ? base : new URL(path, base).href;
      await page.goto(target, { waitUntil: 'networkidle' });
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
      });
      await page.addScriptTag({ path: axePath });
      const res = await page.evaluate(() =>
        window.axe.run(document, {
          runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
        }),
      );
      violations += res.violations.length;
      lines.push(
        `### ${target} (${label}): ${res.violations.length} violation(s), ${res.incomplete.length} to review by hand`,
      );
      for (const v of res.violations)
        lines.push(
          `- [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}×) e.g. ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
        );
      // axe can't decide e.g. contrast on gradients/images: those need a manual check
      for (const v of res.incomplete)
        lines.push(
          `- [needs review] ${v.id}: ${v.help} (${v.nodes.length}×) e.g. ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
        );
      await page.close();
    }
    // without JavaScript: content hidden until a script reveals it is lost for no-JS users, crawlers and failed loads
    const nojs = await browser.newPage({
      viewport: { width: 390, height: 844 },
      javaScriptEnabled: false,
    });
    const nojsTarget = base.startsWith('file:') ? base : new URL(path, base).href;
    await nojs.goto(nojsTarget, { waitUntil: 'load' });
    const hidden = await nojs.evaluate(() =>
      [...document.body.querySelectorAll('*')]
        .filter((el) => {
          const cs = getComputedStyle(el);
          return (
            el.innerText?.trim() &&
            (cs.opacity === '0' || cs.visibility === 'hidden') &&
            !el.closest('[hidden], dialog:not([open]), [popover], template') &&
            !(
              el.parentElement &&
              (getComputedStyle(el.parentElement).opacity === '0' ||
                getComputedStyle(el.parentElement).visibility === 'hidden')
            )
          );
        })
        .map(
          (el) =>
            el.tagName.toLowerCase() +
            (el.id ? '#' + el.id : el.classList[0] ? '.' + el.classList[0] : ''),
        ),
    );
    lines.push(
      `### ${nojsTarget} (JavaScript off): ${hidden.length ? hidden.length + ' text block(s) stay invisible: ' + hidden.slice(0, 8).join(', ') + ' — reveal with JS-added classes or @media (scripting: enabled)' : 'content visible'}`,
    );
    if (hidden.length) violations++;
    await nojs.close();
    if (base.startsWith('file:')) break;
  }
  await browser.close();
  return { out: lines.join('\n'), violations };
}

if (url) {
  for (const path of url.startsWith('file:') ? ['/'] : pages) {
    const pageUrl = url.startsWith('file:') ? url : new URL(path, url).href;
    const slug = path.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home';
    run(`Responsive ${pageUrl}`, node, [
      join(here, 'responsive-check.mjs'),
      pageUrl,
      '--out',
      join(outDir, 'screenshots', slug),
      ...clicks,
    ]);
    run(`Responsive dark ${pageUrl}`, node, [
      join(here, 'responsive-check.mjs'),
      pageUrl,
      '--dark',
      '--widths',
      '390,1280',
      '--out',
      join(outDir, 'screenshots', slug),
      ...clicks,
    ]);
    run(`Nested radius ${pageUrl}`, node, [join(here, 'check-radius.mjs'), pageUrl, ...clicks]);
  }
  process.stderr.write('· axe-core WCAG 2.2 AA ...\n');
  try {
    const r = await axeAudit(url);
    sections.push({
      title: 'axe-core WCAG 2.2 AA',
      code: typeof r === 'string' ? 1 : r.violations ? 1 : 0,
      out: typeof r === 'string' ? r : r.out,
    });
  } catch (e) {
    sections.push({ title: 'axe-core WCAG 2.2 AA', code: 1, out: String(e.message) });
  }
} else {
  sections.push({
    title: 'Browser checks',
    code: 1,
    out: 'Skipped: pass --url <running dev/preview server> to check responsiveness, radius and axe.',
  });
}

let md = `# Audit raw results\n\nProject: ${root}\nDate: ${new Date().toISOString().slice(0, 10)}\nURL: ${url ?? '(none)'}\n\n`;
md +=
  `| Check | Result |\n|---|---|\n` +
  sections.map((s) => `| ${s.title} | ${s.code === 0 ? 'pass' : 'findings / fail'} |`).join('\n') +
  '\n\n';
md +=
  'Automated checks cover only part of the audit: also review the manual checklist in references/audit.md.\n\n';
for (const s of sections)
  md += `## ${s.title} (${s.code === 0 ? 'pass' : 'findings'})\n\n\`\`\`\n${s.out || '(no output)'}\n\`\`\`\n\n`;
writeFileSync(join(outDir, 'audit-raw.md'), md);
for (const s of sections) console.log(`${s.code === 0 ? '✓' : '✗'} ${s.title}`);
console.log(`\nwrote ${join(outDir, 'audit-raw.md')}`);
