import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';

Given('{word} has opened Qrew', async ({ harness }, name: string) => {
  await harness.open(name);
});

When(
  '{word} creates a session with an app that accepts from {int} to {int} participants',
  async ({ page, harness }, name: string, min: number, max: number) => {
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
  await device.getByRole('button', { name: 'Participants (1)' }).click();
  await expect(device.getByRole('listitem')).toHaveText([`${name} (you)connected`]);
});

Then('{word} is the leader', async ({ harness }, name: string) => {
  const state = await harness.state(name);
  expect(state.participants.map((participant) => participant.displayName)).toEqual([name]);
  expect(state.leader).toBe(state.self);
});

Then("the app runs on {word}'s device", async ({ harness }, name: string) => {
  const device = harness.device(name);
  await expect(device.locator('[data-screen]')).toHaveAttribute(
    'data-screen',
    'sc-17-session-running',
  );
  await expect(device.getByRole('region', { name: 'Test app' })).toContainText('No action yet.');
});
