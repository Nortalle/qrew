import { expect } from '@playwright/test';
import { LINK_OPEN_TIMEOUT } from '@qrew/core';
import { Given, Then, When } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';
import {
  CONTROLS,
  codeOf,
  createSession,
  invite,
  listedNames,
  openOffer,
  reach,
  readAnswer,
  scanOffer,
  screenOf,
  showAnswer,
  showOffer,
} from './handshake.ts';

/** How long the camera takes to start, so that the steps see it starting (SC-06, SC-11). */
const CAMERA_START = 1000;

Given('{word} has created a session', async ({ page, harness }, name: string) => {
  await createSession(page, harness, name);
});

When('{word} starts a QR handshake', async ({ page, harness }, name: string) => {
  await harness.slowCameraStart(name, CAMERA_START);
  await invite(page, harness, name);
  await reach(page, harness, name, 'sc-06-camera-starting');
});

Then(
  "{word}'s device shows the offer only once {word} camera is running",
  async ({ page, harness }, name: string) => {
    const device = harness.device(name);
    // Starting: no code yet, and the camera does not run (D-10).
    await expect(device.getByRole('img')).toHaveCount(0);
    expect(await harness.cameraRunning(name)).toBe(false);
    await harness.pass(CAMERA_START);
    await reach(page, harness, name, 'sc-06-offer-shown');
    await expect(device.getByRole('img', { name: 'QR code to join the session' })).toBeVisible();
    expect(await harness.cameraRunning(name)).toBe(true);
  },
);

Given(
  "{word}'s device shows the offer with {word} camera running",
  async ({ page, harness }, name: string) => {
    await showOffer(page, harness, name);
    expect(await harness.cameraRunning(name)).toBe(true);
  },
);

Given(
  "{word} has read the offer with his phone's camera app",
  async ({ page, harness }, newcomer: string) => {
    await openOffer(page, harness, newcomer, 'Ana');
    await showAnswer(page, harness, newcomer, newcomer);
  },
);

Given(
  "{word} has read the offer with Qrew's in-page scanner",
  async ({ page, harness }, newcomer: string) => {
    await scanOffer(page, harness, newcomer, 'Ana');
    await showAnswer(page, harness, newcomer, newcomer);
  },
);

When(
  "{word}'s camera reads the answer shown by {word}'s device",
  async ({ page, harness }, participant: string, newcomer: string) => {
    await readAnswer(page, harness, participant, newcomer);
  },
);

Then('{word} and {word} have a link', async ({ harness }, one: string, other: string) => {
  // The links are what no screen shows: the parent page gives them (strategy, End-to-end harness).
  await expect.poll(() => harness.openLinks(one)).toBe(1);
  await expect.poll(() => harness.openLinks(other)).toBe(1);
});

Then('{word} is a participant of the session', async ({ page, harness }, name: string) => {
  await reach(page, harness, name, 'sc-17-session-running');
  await expect(harness.device(name).getByRole('status').filter({ hasText: /\S/u })).toHaveText(
    'You joined the session',
  );
  for (const other of harness.names.filter((each) => each !== name)) {
    await reach(page, harness, other, 'sc-17-session-running');
    expect(await listedNames(harness.device(other))).toContain(name);
  }
  expect(await listedNames(harness.device(name))).toContain(`${name} (you)`);
});

Given(
  "{word} has read the offer shown by {word}'s device",
  async ({ page, harness }, newcomer: string, participant: string) => {
    await showOffer(page, harness, participant);
    await openOffer(page, harness, newcomer, participant);
    await showAnswer(page, harness, newcomer, newcomer);
  },
);

Given(
  "{word}'s camera has read the answer shown by {word}'s device",
  async ({ page, harness }, participant: string, newcomer: string) => {
    // Nothing passes between the devices (R-03): the participant's checks
    // start, and none reaches the newcomer, which keeps showing its answer.
    // SC-11's steps hold the link in its checks instead.
    await harness.cutOff(newcomer);
    await readAnswer(page, harness, participant, newcomer);
    await reach(page, harness, participant, 'sc-07-linking');
    await expect(screenOf(harness.device(newcomer))).toHaveAttribute(
      'data-screen',
      'sc-07-answer-shown',
    );
  },
);

When(
  'the link between {word} and {word} does not open',
  async ({ page, harness }, one: string, other: string) => {
    await harness.pass(LINK_OPEN_TIMEOUT);
    for (const name of [one, other]) {
      await expect(harness.device(name).getByRole('button', { name: CONTROLS.swap })).toBeVisible();
    }
    await checkChangedFrames(page, harness);
  },
);

Then(
  "{word}'s and {word}'s devices offer to swap roles",
  async ({ harness }, participant: string, newcomer: string) => {
    // The newcomer's device, which no check reached, keeps its answer beside the offer (DR-04).
    for (const [name, screen, status] of [
      [participant, 'sc-10-swap-offered-participant', 'The link did not open.'],
      [
        newcomer,
        'sc-07-answer-shown',
        'Not linked yet. If the other device says the link did not open, both of you tap Swap roles.',
      ],
    ] as const) {
      const device = harness.device(name);
      await expect(screenOf(device)).toHaveAttribute('data-screen', screen);
      await expect(device.getByRole('status').filter({ hasText: /\S/u })).toHaveText(status);
      await expect(device.getByRole('button', { name: CONTROLS.swap })).toBeVisible();
      // At 360 × 640 every screen fits with its English texts (mockups, Short windows).
      const overflow = await device
        .locator('html')
        .evaluate((html) => html.scrollHeight - html.clientHeight);
      expect(overflow).toBe(0);
    }
    await expect(
      harness.device(newcomer).getByRole('img', { name: 'QR code with your answer' }),
    ).toBeVisible();
  },
);

Given(
  "the link between {word} and {word} did not open after a QR handshake with {word}'s offer",
  async ({ page, harness }, participant: string, newcomer: string) => {
    await showOffer(page, harness, participant);
    await openOffer(page, harness, newcomer, participant);
    await showAnswer(page, harness, newcomer, newcomer);
    await harness.holdInChecks(newcomer);
    await readAnswer(page, harness, participant, newcomer);
    await harness.pass(LINK_OPEN_TIMEOUT);
    await reach(page, harness, participant, 'sc-10-swap-offered-participant');
    await reach(page, harness, newcomer, 'sc-10-swap-offered-newcomer');
  },
);

When('{word} chooses to swap roles', async ({ page, harness }, name: string) => {
  await harness.slowCameraStart(name, CAMERA_START);
  await harness.device(name).getByRole('button', { name: CONTROLS.swap }).click();
  await reach(page, harness, name, 'sc-06-camera-starting');
});

Then(
  "{word}'s device shows a fresh offer for {word} to read only once {word} camera is running",
  async ({ page, harness }, newcomer: string) => {
    const device = harness.device(newcomer);
    await expect(device.getByText('Roles swapped: step 1 of 2')).toBeVisible();
    await expect(device.getByRole('img')).toHaveCount(0);
    expect(await harness.cameraRunning(newcomer)).toBe(false);
    await harness.pass(CAMERA_START);
    await reach(page, harness, newcomer, 'sc-11-fresh-offer-shown');
    await expect(device.getByRole('img', { name: 'QR code with a fresh offer' })).toBeVisible();
    expect(await harness.cameraRunning(newcomer)).toBe(true);
    // Fresh: no camera has read this offer before.
    expect(harness.codes).not.toContain(await codeOf(harness, newcomer));
  },
);
