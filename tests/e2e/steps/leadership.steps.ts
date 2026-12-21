import { expect } from '@playwright/test';
import { appArea, listedActions, proposeAtOnce } from './actions.ts';
import { Given, Then, When } from './fixtures.ts';
import { createSession, join } from './handshake.ts';

Given(
  '{word}, {word} and {word} joined a session in that order',
  async ({ page, harness }, first: string, second: string, third: string) => {
    await createSession(page, harness, first);
    await join(page, harness, first, second, second);
    await join(page, harness, first, third, third);
  },
);

When(
  '{word} and {word} each propose an action at the same time',
  async ({ page, harness }, one: string, other: string) => {
    await proposeAtOnce(page, harness, [one, other]);
  },
);

Then(
  "{word} validates both actions against the app's rules and numbers them",
  async ({ harness }, leader: string) => {
    // Numbered once the app's rules accept them: the leader's app applies both, in its order.
    const device = harness.device(leader);
    await expect(appArea(device).getByRole('listitem')).toHaveCount(2);
    const proposers = harness.names.filter((name) => name !== leader);
    expect((await listedActions(device)).toSorted()).toEqual(
      proposers.map((name) => `Action by ${name}`).toSorted(),
    );
  },
);

Then(
  'every participant applies both actions in the order {word} numbered them',
  async ({ harness }, leader: string) => {
    const order = await listedActions(harness.device(leader));
    for (const name of harness.names) {
      await expect(appArea(harness.device(name)).getByRole('listitem')).toHaveText(order);
    }
  },
);

Then(
  '{word}, {word} and {word} show the same app state',
  async ({ harness }, first: string, second: string, third: string) => {
    const shown = (await appArea(harness.device(first)).textContent()) ?? '';
    for (const name of [second, third]) {
      await expect(appArea(harness.device(name))).toHaveText(shown);
    }
  },
);

When('{word} goes silent', async ({ harness }, name: string) => {
  harness.epochBefore = (await harness.state(name)).epoch;
  // The device's links stay open, but nothing passes either way (strategy, Determinism).
  await harness.silence(name);
});

Then(
  'within {int} seconds {word} is the leader of a new epoch',
  async ({ harness }, seconds: number, name: string) => {
    // A leader that leaves is replaced at once: the epoch before its Leave is the one to pass.
    const before = harness.epochBefore ?? (await harness.state(name)).epoch ?? 0;
    // The FakeClock moves by the time that K4 allows, at once.
    await harness.pass(seconds * 1000);
    const { self } = await harness.state(name);
    for (const each of harness.heard) {
      await expect.poll(async () => harness.state(each)).toMatchObject({ leader: self });
      expect((await harness.state(each)).epoch).toBeGreaterThan(before);
    }
  },
);

Then(
  '{word} and {word} go on with the app without any QR handshake',
  async ({ page, harness }, one: string, other: string) => {
    const links = await Promise.all([one, other].map((name) => harness.openLinks(name)));
    await proposeAtOnce(page, harness, [one, other]);
    // The new leader numbers both: each device applies them, in the same order.
    for (const name of [one, other]) {
      const device = harness.device(name);
      await expect(appArea(device).getByRole('listitem')).toHaveCount(2);
      expect((await listedActions(device)).toSorted()).toEqual(
        [`Action by ${one}`, `Action by ${other}`].toSorted(),
      );
    }
    const order = await listedActions(harness.device(one));
    await expect(appArea(harness.device(other)).getByRole('listitem')).toHaveText(order);
    for (const [at, name] of [one, other].entries()) {
      // No QR code, no camera, no new link: the session screen stays, and the links are the same.
      await expect(harness.device(name).locator('[data-screen]')).toHaveAttribute(
        'data-screen',
        'sc-17-session-running',
      );
      expect(await harness.cameraRunning(name)).toBe(false);
      expect(await harness.openLinks(name)).toBe(links[at]);
    }
  },
);
