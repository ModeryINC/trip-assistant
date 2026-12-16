import axe from 'axe-core';
import { expect } from 'vitest';

/** Fail the test with readable messages when axe finds violations in `container`. */
export async function expectNoAxeViolations(container: Element): Promise<void> {
  // color-contrast needs real layout; it runs in Playwright e2e instead
  const { violations } = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}
