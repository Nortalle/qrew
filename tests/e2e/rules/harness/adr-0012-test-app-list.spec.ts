import { expect, type Page, test as base } from '@playwright/test';
import { appArea, proposeAtOnce } from '../../steps/actions.ts';
import { Harness } from '../../steps/fixtures.ts';
import { CONTROLS, createSession, join, reach } from '../../steps/handshake.ts';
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
  // The log, a polite live region, is in the page before the first action (WCAG 4.1.3);
  // it announces additions only, not the list rewritten by a language change.
  const ana = harness.device('Ana');
  const log = appArea(ana).getByRole('log');
  await expect(log).toHaveText('No action yet.');
  await expect(log).toHaveAttribute('aria-relevant', 'additions');
  const anaFocused = () => ana.locator('body').evaluate(() => window.qrewLastFocused?.outerHTML);
  const before = await anaFocused();
  const add = appArea(harness.device('Ben')).getByRole('button', { name: 'Add an action' });
  await add.click();
  await expect(log.getByRole('listitem')).toHaveText(['Action by Ben']);
  // The focus stays on the button pressed, and where it was on the other device.
  await expect(add).toBeFocused();
  expect(await anaFocused()).toBe(before);
  await checkChangedFrames(page, harness, { focusCheckedOn: 'Ben' });
});

test("ADR-0012: the test app's list still names a proposer who left", async ({ page, harness }) => {
  await linked(page, harness);
  await proposeAtOnce(page, harness, ['Ben']);
  const ana = appArea(harness.device('Ana'));
  await expect(ana.getByRole('listitem')).toHaveText(['Action by Ben']);
  const ben = harness.device('Ben');
  await ben.getByRole('button', { name: CONTROLS.session }).click();
  await ben.getByRole('menuitem', { name: CONTROLS.leave }).click();
  await reach(page, harness, 'Ben', 'sc-32-home');
  await expect(harness.device('Ana').getByRole('status').filter({ hasText: /\S/u })).toHaveText(
    'Ben left',
  );
  // The action carries the display name taken when it was proposed (SC-29).
  await expect(ana.getByRole('listitem')).toHaveText(['Action by Ben']);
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

/** A display name of the domain's maximum length, 32 characters, with no space to wrap at. */
const LONGEST_NAME = 'W'.repeat(32);

test('ADR-0012: a 32-character display name without spaces wraps at 320 CSS px, in the status line and the lists', async ({
  page,
  harness,
}) => {
  await linked(page, harness, LONGEST_NAME);
  await proposeAtOnce(page, harness, ['Ben']);
  const ana = harness.device('Ana');
  await expect(ana.getByRole('status').filter({ hasText: /\S/u })).toHaveText(
    `${LONGEST_NAME} joined`,
  );
  await expect(appArea(ana).getByRole('listitem')).toHaveText([`Action by ${LONGEST_NAME}`]);
  // Ana's frame at 320 CSS px: nothing runs past its box or makes the page scroll sideways (WCAG 1.4.10).
  await page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('iframe[name="Ana"]');
    if (frame !== null) frame.width = '320';
  });
  await expect.poll(() => ana.locator('html').evaluate((html) => html.clientWidth)).toBe(320);
  const overflowing = await ana
    .locator('html')
    .evaluate((html) =>
      [html, ...html.querySelectorAll('[role="status"], li')].flatMap((element) =>
        element.scrollWidth > element.clientWidth
          ? [
              `${element.tagName} "${element.textContent?.slice(0, 12)}": ${element.scrollWidth} > ${element.clientWidth}`,
            ]
          : [],
      ),
    );
  expect(overflowing).toEqual([]);
});
