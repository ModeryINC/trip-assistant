// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const script = (name: string) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const run = (name: string, ...args: string[]) => {
  try {
    return execFileSync(process.execPath, [script(name), ...args], { encoding: 'utf8' });
  } catch (error) {
    // checks exit 1 on findings; their report is still the output we want
    return (error as { stdout: string }).stdout;
  }
};

describe('webcraft check scripts run as CLIs on every OS', () => {
  it('spring-easing prints a linear() token', () => {
    expect(run('spring-easing.mjs', '--preset', 'subtle')).toMatch(/--ease-spring: linear\(/);
  });

  it.each(['check-grid.mjs', 'check-css-vars.mjs', 'check-structure.mjs'])('%s reports', (name) => {
    expect(run(name, fileURLToPath(new URL('.', import.meta.url))).trim()).not.toBe('');
  });

  it('check-structure finds src/styles/variables.css with native path separators', () => {
    const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
    expect(run('check-structure.mjs', projectRoot)).not.toMatch(
      /css-variables-file|css-index-file/,
    );
  });

  it('check-structure accepts a Vue button named by its <slot /> and flags an empty one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'structure-'));
    writeFileSync(join(dir, 'Named.vue'), '<template><button><slot /></button></template>\n');
    writeFileSync(join(dir, 'Empty.vue'), '<template><button><svg></svg></button></template>\n');

    const report = run('check-structure.mjs', dir);

    expect(report).toMatch(/Empty\.vue.*button-name/);
    expect(report).not.toMatch(/Named\.vue.*button-name/);
  });
});
