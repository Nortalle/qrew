import { expect } from '@playwright/test';
import { appArea, listedActions, proposeAtOnce } from './actions.ts';
import { Given, type Harness, Then } from './fixtures.ts';
import { createSession, join } from './handshake.ts';

/** The device's status texts, one per message shown. */
const statusesOf = (harness: Harness, name: string) =>
  harness.device(name).getByRole('status').filter({ hasText: /\S/u });

/** The status of a participant whose actions a merge discarded (sc-28-actions-discarded). */
const DISCARDED =
  'The groups are linked again. Your actions during the network split were discarded.';

/** The participants that proposed an action during the split, and the branch that D-15 keeps. */
const acted = { discarded: 'Ben', kept: 'Dan' };

Given(
  '{word}, {word}, {word} and {word} joined a session in that order',
  async ({ page, harness }, first: string, ...others: string[]) => {
    await createSession(page, harness, first);
    for (const other of others) await join(page, harness, first, other, other);
  },
);

Given(
  'a network split separated {word} and {word} from {word} and {word}',
  async ({ harness }, a: string, b: string, c: string, d: string) => {
    await harness.split([a, b], [c, d]);
    // Past the silence and the election, each group goes on with its own leader (SC-27).
    await harness.pass(10_000);
    await expect
      .poll(async () => (await harness.state(c)).leader)
      .toBe((await harness.state(c)).self);
  },
);

Given('each group accepted actions of its own', async ({ page, harness }) => {
  // The later action entry is the kept branch's when both groups have two members (D-15).
  for (const name of [acted.discarded, acted.kept]) {
    const device = harness.device(name);
    const before = (await listedActions(device)).length;
    // Pressed in the page, as the leadership steps do, so that the focus stays where the screen put it.
    await proposeAtOnce(page, harness, [name]);
    await expect(appArea(device).getByRole('listitem')).toHaveCount(before + 1);
    await harness.pass(1000);
  }
});

Then(
  '{word}, {word}, {word} and {word} show the app state of one kept branch',
  async ({ harness }, ...names: string[]) => {
    const kept = await listedActions(harness.device(acted.kept));
    expect(kept.some((action) => action.includes(acted.kept))).toBe(true);
    expect(kept.some((action) => action.includes(acted.discarded))).toBe(false);
    for (const name of names) {
      await expect(appArea(harness.device(name)).getByRole('listitem')).toHaveText(kept);
    }
  },
);

Then('the participants whose actions were discarded are told so', async ({ harness }) => {
  const told = harness.device(acted.discarded);
  await expect(statusesOf(harness, acted.discarded).first()).toHaveText(DISCARDED);
  await expect(told.getByRole('button', { name: 'Dismiss message' })).toBeVisible();
  // Participants whose actions were kept, or who did none, are told nothing of it (sc-28-actions-discarded).
  for (const name of harness.names.filter((each) => each !== acted.discarded)) {
    await expect(statusesOf(harness, name).filter({ hasText: DISCARDED })).toHaveCount(0);
  }
  // Dismissed, it goes, and the focus moves to the h1 (mockups, Status messages).
  await told.getByRole('button', { name: 'Dismiss message' }).click();
  await expect(statusesOf(harness, acted.discarded).filter({ hasText: DISCARDED })).toHaveCount(0);
  await expect(told.getByRole('heading', { level: 1 })).toBeFocused();
});
