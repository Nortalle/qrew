import { expect, type Page } from '@playwright/test';
import { LEAVE_GRACE } from '@qrew/core';
import { appArea, listedActions, proposeAtOnce } from './actions.ts';
import { Given, type Harness, Then, When } from './fixtures.ts';
import { forgetFrame } from './screen-checks.ts';
import {
  CONTROLS,
  createSession,
  join,
  listedNames,
  reach,
  SESSION_SCREENS,
  screenOf,
} from './handshake.ts';

/** The participant leaves from the Session menu, at once: its device shows the home screen (SC-29). */
async function leave(page: Page, harness: Harness, name: string): Promise<void> {
  harness.epochBefore = (await harness.state(name)).epoch;
  const device = harness.device(name);
  await device.getByRole('button', { name: CONTROLS.session }).click();
  await device.getByRole('menuitem', { name: CONTROLS.leave }).click();
  harness.left.push(name);
  await reach(page, harness, name, 'sc-32-home');
}

Given(
  '{word}, {word} and {word} are participants of a session',
  async ({ page, harness }, first: string, second: string, third: string) => {
    await createSession(page, harness, first);
    await join(page, harness, first, second, second);
    await join(page, harness, first, third, third);
  },
);

Given('{word} is the only participant of a session', async ({ page, harness }, name: string) => {
  await createSession(page, harness, name);
});

When('{word} leaves the session', async ({ page, harness }, name: string) => {
  await leave(page, harness, name);
});

When('{word} leaves', async ({ page, harness }, name: string) => {
  await leave(page, harness, name);
});

Then(
  "{word}'s and {word}'s devices show that {word} left",
  async ({ harness }, one: string, other: string, name: string) => {
    for (const each of [one, other]) {
      await expect(harness.device(each).getByRole('status').filter({ hasText: /\S/u })).toHaveText(
        `${name} left`,
      );
    }
  },
);

Then('{word} is not a participant of the session', async ({ harness }, name: string) => {
  for (const other of harness.heard) {
    // A participant still on a QR handshake's screen lists no one (SC-12, SC-13).
    const onSession = SESSION_SCREENS.test(
      (await screenOf(harness.device(other)).getAttribute('data-screen')) ?? '',
    );
    if (onSession) {
      await expect.poll(async () => listedNames(harness.device(other))).not.toContain(name);
    }
    expect((await harness.state(other)).participants.map(({ displayName }) => displayName)).toEqual(
      harness.heard,
    );
  }
  // Out of the session, its device closes its links LEAVE_GRACE after it left.
  expect((await harness.state(name)).participants).toEqual([]);
  await harness.pass(LEAVE_GRACE);
  expect(await harness.openLinks(name)).toBe(0);
});

Then(
  '{word} and {word} go on with the app',
  async ({ page, harness }, one: string, other: string) => {
    await proposeAtOnce(page, harness, [one, other]);
    for (const name of [one, other]) {
      await expect(appArea(harness.device(name)).getByRole('listitem')).toHaveCount(2);
    }
    const order = await listedActions(harness.device(one));
    expect(order.toSorted()).toEqual([`Action by ${one}`, `Action by ${other}`].toSorted());
    await expect(appArea(harness.device(other)).getByRole('listitem')).toHaveText(order);
  },
);

Then("{word}'s device shows the shell", async ({ page, harness }, name: string) => {
  await reach(page, harness, name, 'sc-32-home');
  expect((await harness.state(name)).participants).toEqual([]);
});

Then(
  "reloading {word}'s page does not resume the session",
  async ({ page, harness }, name: string) => {
    await harness.reload(name);
    // A new page: its next check is that of a new screen (strategy, End-to-end harness).
    forgetFrame(page, name);
    // Its record kept only its language and its sound and vibration choice (SC-29).
    await reach(page, harness, name, 'sc-32-home');
    expect((await harness.state(name)).participants).toEqual([]);
  },
);
