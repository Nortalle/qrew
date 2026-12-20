import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { AfterStep, test } from './fixtures.ts';

/** K10: exactly these tags, no others (ADR-0028). */
const K10_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface Seen {
  readonly screen: string | null;
  readonly status: string;
  readonly focus: string;
}

const seen = new WeakMap<Page, Map<string, Seen>>();

/** After each step, every frame whose screen or status changed is checked (strategy, End-to-end harness). */
AfterStep(async ({ page, harness }) => {
  const before = seen.get(page) ?? new Map<string, Seen>();
  seen.set(page, before);
  for (const name of harness.names) {
    const frame = page.frame({ name });
    if (frame === null) continue;
    const now = await frame.evaluate(() => {
      const active = document.activeElement;
      return {
        screen: document.querySelector('[data-screen]')?.getAttribute('data-screen') ?? null,
        status: document.querySelector('[role="status"]')?.textContent ?? '',
        focus: active === null ? '' : `${active.tagName}#${active.id}:${active.textContent ?? ''}`,
      };
    });
    const last = before.get(name);
    before.set(name, now);
    if (last?.screen === now.screen && last.status === now.status) continue;

    if (last?.screen !== now.screen) {
      // A new screen puts the focus on its h1 (I-14, the mockups' rules).
      expect(now.focus, `${name}: focus on the h1 of ${now.screen}`).toMatch(/^H1#/);
    } else {
      // A new status message is announced without moving the focus (I-14).
      expect(now.focus, `${name}: focus kept when the status changes`).toBe(last.focus);
    }

    const results = await new AxeBuilder({ page })
      .include([`iframe[name="${name}"]`, 'html'])
      .withTags(K10_TAGS)
      .analyze();
    if (results.incomplete.length > 0) {
      await test.info().attach(`axe incomplete: ${name} ${now.screen}`, {
        body: JSON.stringify(results.incomplete, null, 2),
        contentType: 'application/json',
      });
    }
    expect(results.violations, `${name}: axe-core on ${now.screen}`).toEqual([]);
  }
});
