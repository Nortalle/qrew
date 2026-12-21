import { expect, test as base } from '@playwright/test';
import { appArea, listedActions, proposeAtOnce } from '../steps/actions.ts';
import { Harness } from '../steps/fixtures.ts';
import { createSession, join } from '../steps/handshake.ts';
import { checkChangedFrames } from '../steps/screen-checks.ts';

const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan', 'Eve', 'Fay', 'Gus', 'Hugo'];

const test = base.extend<{ harness: Harness }>({
  harness: async ({ page }, use) => {
    await page.goto('/?size=phone');
    await use(new Harness(page));
  },
});

test("SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants", async ({
  page,
  harness,
}) => {
  // K3 has 240 s: seven QR handshakes with Ana, one by one in real time, then the
  // forwarded ones that link every pair (SC-08), before the actions (slice 4's plan).
  test.setTimeout(240_000);
  const [leader = 'Ana', ...newcomers] = NAMES;
  await createSession(page, harness, leader);
  for (const name of newcomers) await join(page, harness, leader, name, name);
  for (const name of NAMES) await expect.poll(() => harness.openLinks(name)).toBe(7);

  // Each of the eight presses "Add an action" at the same time, the leader included.
  await proposeAtOnce(page, harness, NAMES);

  const shown = appArea(harness.device(leader));
  await expect(shown.getByRole('listitem')).toHaveCount(NAMES.length);
  expect((await listedActions(harness.device(leader))).toSorted()).toEqual(
    NAMES.map((name) => `Action by ${name}`).toSorted(),
  );
  // Every device shows the same app state: the same actions, in the leader's order.
  const state = (await shown.textContent()) ?? '';
  for (const name of NAMES) await expect(appArea(harness.device(name))).toHaveText(state);
  await checkChangedFrames(page, harness);
});
