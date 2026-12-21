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
