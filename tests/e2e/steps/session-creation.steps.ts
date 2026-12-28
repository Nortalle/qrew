import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';
import { createSession, join, reach } from './handshake.ts';
import { checkChangedFrames } from './screen-checks.ts';

Given('{word} has opened Qrew', async ({ harness }, name: string) => {
  await harness.open(name);
});

When(
  '{word} creates a session with an app that accepts from {int} to {int} participants',
  async ({ page, harness }, name: string, min: number, max: number) => {
    await harness.useApp(name, { minParticipants: min, maxParticipants: max });
    // The home screen opened anew is checked as a new page before the session is created.
    await checkChangedFrames(page, harness);
    const device = harness.device(name);
    await device
      .getByRole('radio', { name: new RegExp(`Test app.*${min} to ${max} participants`) })
      .check();
    await device.getByRole('button', { name: 'Create a session' }).click();
    // The creator's display name screen (I-03) is checked where the step reaches it.
    await device.locator('[data-screen="sc-04-display-name"]').waitFor();
    await checkChangedFrames(page, harness);
    await device.getByRole('textbox', { name: 'Display name (optional)' }).fill(name);
    await device.getByRole('button', { name: 'Continue' }).click();
  },
);

Then('{word} is the only participant of the session', async ({ harness }, name: string) => {
  const device = harness.device(name);
  // Alone: the summary says "you" (sc-02-waiting, sc-17-session-running).
  await device.getByRole('button', { name: 'Participants (1) you', exact: true }).click();
  await expect(device.getByRole('listitem')).toHaveText([`${name} (you)connected`]);
});

Then('{word} is the leader', async ({ harness }, name: string) => {
  // The leader is what no screen shows: every device's session state names it.
  const { self } = await harness.state(name);
  expect(self).toBeDefined();
  for (const each of harness.names) expect((await harness.state(each)).leader).toBe(self);
});

Then("the app runs on {word}'s device", async ({ harness }, name: string) => {
  const device = harness.device(name);
  await expect(device.locator('[data-screen]')).toHaveAttribute(
    'data-screen',
    'sc-17-session-running',
  );
  await expect(device.getByRole('region', { name: 'Test app' })).toContainText('No action yet.');
});

Then(
  "{word}'s device shows that {int} more participant(s) is/are needed",
  async ({ harness }, name: string, missing: number) => {
    const device = harness.device(name);
    await expect(device.locator('[data-screen]')).toHaveAttribute('data-screen', 'sc-02-waiting');
    const needed =
      missing === 1 ? '1 more participant needed' : `${missing} more participants needed`;
    // The language switch's own status stays empty until a language is chosen.
    await expect(device.getByRole('status').filter({ hasText: /\S/u })).toHaveText(needed);
  },
);

Then('the app does not run yet', async ({ harness }) => {
  for (const name of harness.names) {
    const app = harness.device(name).getByRole('region', { name: 'Test app' });
    await expect(app).toContainText(/The app starts when \d+ more participants? joins?/);
    await expect(app).not.toContainText('No action yet.');
  }
});

Given(
  '{word} has created a session with an app that accepts from {int} to {int} participants',
  async ({ page, harness }, name: string, min: number, max: number) => {
    // Every device's registry holds the same app (ADR-0029).
    harness.setup = { minParticipants: min, maxParticipants: max };
    await createSession(page, harness, name);
    await reach(page, harness, name, 'sc-02-waiting');
  },
);

When('{word} joins the session', async ({ page, harness }, name: string) => {
  await join(page, harness, 'Ana', name, name);
});

Then(
  "the app runs on {word}'s and {word}'s devices",
  async ({ harness }, one: string, other: string) => {
    for (const name of [one, other]) {
      const device = harness.device(name);
      await expect(device.locator('[data-screen]')).toHaveAttribute(
        'data-screen',
        'sc-17-session-running',
      );
      await expect(device.getByRole('region', { name: 'Test app' })).toContainText(
        'No action yet.',
      );
    }
  },
);
