import { expect, type Page, test as base } from '@playwright/test';
import { appArea, proposeAtOnce } from '../../steps/actions.ts';
import { Harness } from '../../steps/fixtures.ts';
import { createSession, join } from '../../steps/handshake.ts';
import { checkChangedFrames } from '../../steps/screen-checks.ts';

const test = base.extend<{ harness: Harness }>({
  harness: async ({ page }, use) => {
    await page.goto('/?size=phone');
    await use(new Harness(page));
  },
});

/** Ana's session, which Ben joins under this display name. */
async function linked(page: Page, harness: Harness, name = 'Ben'): Promise<void> {
  await createSession(page, harness, 'Ana');
  await join(page, harness, 'Ana', 'Ben', name);
}

test("ADR-0012: the test app's list announces each action applied, politely, without moving the focus", async ({
  page,
  harness,
}) => {
  await linked(page, harness);
  // The log, a polite live region, is in the page before the first action (WCAG 4.1.3).
  const log = appArea(harness.device('Ana')).getByRole('log');
  await expect(log).toHaveText('No action yet.');
  await proposeAtOnce(page, harness, ['Ben']);
  await expect(log.getByRole('listitem')).toHaveText(['Action by Ben']);
  await checkChangedFrames(page, harness);
});

test("ADR-0012: the test app's list numbers each action, its place in the leader's order", async ({
  page,
  harness,
}) => {
  await linked(page, harness);
  await proposeAtOnce(page, harness, ['Ana', 'Ben']);
  const list = appArea(harness.device('Ben')).getByRole('list');
  await expect(list.getByRole('listitem')).toHaveCount(2);
  // Numbered markers, which also keep the list's semantics in WebKit (WCAG 1.3.1).
  expect(await list.evaluate((ol) => getComputedStyle(ol).listStyleType)).toBe('decimal');
  const first = list.getByRole('listitem').first();
  expect(await first.evaluate((li) => getComputedStyle(li).display)).toBe('list-item');
  await checkChangedFrames(page, harness);
});
