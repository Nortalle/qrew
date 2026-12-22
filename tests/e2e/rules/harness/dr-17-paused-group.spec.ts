import { test as base, expect } from '@playwright/test';
import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '@qrew/core';
import { appArea } from '../../steps/actions.ts';
import { Harness } from '../../steps/fixtures.ts';
import { CONTROLS, createSession, join, reach } from '../../steps/handshake.ts';

const test = base.extend<{ harness: Harness }>({
  harness: async ({ page }, use) => {
    await page.goto('/?size=phone');
    await use(new Harness(page));
  },
});

test("DR-17: a group below the test app's minimum shows `sc-02-waiting`", async ({
  page,
  harness,
}) => {
  // A session of the test app with a minimum of 3: Ana, Ben and Chloe start it.
  harness.setup = { minParticipants: 3, maxParticipants: 8 };
  await createSession(page, harness, 'Ana');
  await join(page, harness, 'Ana', 'Ben', 'Ben');
  await join(page, harness, 'Ana', 'Chloe', 'Chloe');
  for (const name of ['Ana', 'Ben', 'Chloe']) {
    await reach(page, harness, name, 'sc-17-session-running');
  }

  // Chloe is disconnected: Ana and Ben, a group of two, are below the minimum, and the app pauses.
  await harness.disconnect('Chloe');
  await harness.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
  for (const name of ['Ana', 'Ben']) {
    await reach(page, harness, name, 'sc-02-waiting');
    const device = harness.device(name);
    await expect(device.getByRole('status').filter({ hasText: /\S/u }).last()).toHaveText(
      /^(Chloe is disconnected|1 more participant needed)$/u,
    );
    await expect(device.getByText('The app starts when 1 more participant joins')).toBeVisible();
    await expect(device.getByRole('button', { name: CONTROLS.invite })).toBeVisible();
    await expect(appArea(device).getByRole('button', { name: 'Add an action' })).toHaveCount(0);
  }
});
