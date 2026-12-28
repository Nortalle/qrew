import { expect } from '@playwright/test';
import { AfterStep, Given, type Harness, Then, When } from './fixtures.ts';
import {
  aimAtAnswer,
  CONTROLS,
  codeOf,
  createSession,
  reach,
  scanOffer,
  showAnswer,
  showOffer,
} from './handshake.ts';
import { appArea } from './actions.ts';
import { checkChangedFrames, focusMovedBy, focusOf } from './screen-checks.ts';

/** After each step, every frame whose screen or status changed is checked (strategy, End-to-end harness). */
AfterStep(async ({ page, harness }) => {
  await checkChangedFrames(page, harness);
});

/** The scan guidance's interval: a new message at most every 2 s (DR-05). */
const GUIDANCE_INTERVAL = 2000;

Given("{word} uses a screen reader, with nobody's help", () => {
  // The announcements are the status regions, which the steps read; what a
  // screen reader says of them is checked by hand (M-11).
});

Given(
  "{word} is joining {word}'s session through a QR handshake",
  async ({ page, harness }, newcomer: string, participant: string) => {
    await createSession(page, harness, participant);
    await showOffer(page, harness, participant);
    await harness.open(newcomer);
  },
);

When('{word} aims {} toward the offer', async ({ page, harness }, scanner: string) => {
  harness.scanner = scanner;
  await harness.device(scanner).getByRole('button', { name: CONTROLS.join }).click();
  await reach(page, harness, scanner, 'sc-07-scanning');
});

When('{word} aims {} toward the answer', async ({ page, harness }, scanner: string) => {
  harness.scanner = scanner;
  const newcomer = harness.names.find((name) => name !== scanner) ?? '';
  await scanOffer(page, harness, newcomer, scanner);
  await showAnswer(page, harness, newcomer, newcomer);
  // The linking screen stays, to read what it says of the code (sc-07-linking).
  await harness.holdInChecks(newcomer);
  await aimAtAnswer(page, harness, scanner);
});

const status = (name: string, harness: Harness) =>
  harness.device(name).getByRole('status').filter({ hasText: /\S/u });

Then(
  "{word}'s device gives an announcement of whether {} is in view",
  async ({ page, harness }, scanner: string) => {
    await harness.play(scanner, [{ kind: 'noCode' }]);
    await expect(status(scanner, harness)).toHaveText(
      'No code in view yet. Move the code or the camera slowly.',
    );
    // Announced without moving the focus (I-14).
    await checkChangedFrames(page, harness);
    await harness.pass(GUIDANCE_INTERVAL);
    await harness.play(scanner, [{ kind: 'codeInViewNotRead' }]);
    await expect(status(scanner, harness)).toHaveText('Code in view, hold still.');
    await checkChangedFrames(page, harness);
    expect(await harness.feedback(scanner)).toEqual(['tone codeInView']);
  },
);

Then('it gives an announcement when {} is read', async ({ page, harness }) => {
  const scanner = harness.scanner ?? '';
  const shower = harness.names.find((name) => name !== scanner) ?? '';
  await harness.play(scanner, [{ kind: 'codeRead', text: await codeOf(harness, shower) }]);
  // The next screen says it, read on arrival after its h1 (sc-04-display-name, sc-07-linking).
  await expect(harness.device(scanner).getByText(/^Code read\./u)).toBeVisible();
  await checkChangedFrames(page, harness);
  expect(await harness.feedback(scanner)).toEqual([
    'tone codeInView',
    'tone codeRead',
    'vibrate codeRead',
  ]);
});

Given('{word} uses a screen reader', async ({ page, harness }, name: string) => {
  // What a screen reader says of the status regions is checked by hand (M-11); the steps read
  // the regions and where the focus is: on a control of the app's view, not the h1.
  await appArea(harness.device(name)).getByRole('button', { name: 'Add an action' }).focus();
  harness.focusBefore.set(name, await focusMovedBy(page, name));
});

/**
 * The status text that tells the device's participant the message: of its own
 * disconnection a device is never told, and says "Disconnected from the others"
 * (sc-23-disconnected, SC-23); otherwise the message itself (sc-17-session-running).
 */
function statusText(listener: string, message: string): string {
  return message === `${listener} is disconnected` ? 'Disconnected from the others' : message;
}

Then(
  "{word}'s screen reader gives an announcement that {}",
  async ({ page, harness }, listener: string, message: string) => {
    // Announced: the text is in a status region (I-14), the first while disconnected.
    await expect(status(listener, harness).first()).toHaveText(statusText(listener, message));
    await checkChangedFrames(page, harness);
  },
);

Then(
  "the announcement does not move {word}'s focus",
  async ({ page, harness }, listener: string) => {
    const before = harness.focusBefore.get(listener);
    expect(before).toMatch(/^BUTTON#/u);
    expect(await focusOf(page, listener)).toBe(before);
  },
);
