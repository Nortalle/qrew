import { expect, type Page } from '@playwright/test';
import { LINK_OPEN_TIMEOUT } from '@qrew/core';
import { Given, type Harness, Then, test, When } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';
import {
  aimAtAnswer,
  CONTROLS,
  codeOf,
  createSession,
  invite,
  join,
  listedNames,
  openOffer,
  reach,
  readAnswer,
  readCode,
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
  // A camera that fails does not start: its failure is explained (SC-16).
  const screen = harness.cameraFailures.has(name)
    ? 'sc-14-handshake-failure'
    : 'sc-06-camera-starting';
  await reach(page, harness, name, screen);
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

/** The members that join Ana's session, in order, before the newcomer who is refused (SC-12). */
const MEMBERS = ['Ben', 'Chloe', 'Dan', 'Fay', 'Gus', 'Hal', 'Ivy'];

Given(
  "the session's app accepts at most {int} participants",
  async ({ page, harness }, limit: number) => {
    // Ana's session of the Background ends: she creates one with an app of this maximum.
    const ana = harness.device('Ana');
    await ana.getByRole('button', { name: CONTROLS.session }).click();
    await ana.getByRole('menuitem', { name: CONTROLS.leave }).click();
    await reach(page, harness, 'Ana', 'sc-32-home');
    harness.setup = { minParticipants: 1, maxParticipants: limit };
    await harness.useApp('Ana', harness.setup);
    await createSession(page, harness, 'Ana');
  },
);

Given('the session has {int} participants', async ({ page, harness }, count: number) => {
  // Each QR handshake crosses a dozen screens checked by axe-core: eight devices
  // take Firefox past the scenario's minute (playwright.config.ts).
  test.info().setTimeout(test.info().timeout + count * 15_000);
  for (const member of MEMBERS.slice(0, count - 1)) {
    await join(page, harness, 'Ana', member, member);
  }
  expect((await harness.state('Ana')).participants).toHaveLength(count);
});

Given("{word}'s Qrew version is incompatible with {word}'s", async ({ harness }, name: string) => {
  harness.incompatible.push(name);
});

/**
 * The offer's URL as a newer build makes it: its version and oldest
 * compatible version one above this build's, so that this build must
 * update (SC-13; message protocol, Versioning).
 */
function asNewerBuild(url: string): string {
  const mark = url.indexOf('#o=') + 3;
  const bytes = Buffer.from(url.slice(mark), 'base64url');
  const newer = (bytes[0] ?? 0) + 1;
  bytes[0] = newer;
  bytes[1] = newer;
  return `${url.slice(0, mark)}${bytes.toString('base64url')}`;
}

When(
  '{word} tries to join the session through a QR handshake with {word}',
  async ({ page, harness }, newcomer: string, participant: string) => {
    await showOffer(page, harness, participant);
    if (!harness.incompatible.includes(newcomer)) {
      await openOffer(page, harness, newcomer, participant);
      await showAnswer(page, harness, newcomer, newcomer);
      await readAnswer(page, harness, participant, newcomer);
      return;
    }
    // The newcomer's build opens the offer of a build it cannot work with, and refuses it.
    const url = asNewerBuild(await codeOf(harness, participant));
    harness.codes.push(url);
    await harness.open(newcomer, url);
    await reach(page, harness, newcomer, 'sc-13-versions-newcomer');
    // The participant's camera reads the refusal code that the newcomer's device shows.
    await aimAtAnswer(page, harness, participant);
    await readCode(harness, participant, newcomer);
    await reach(page, harness, participant, 'sc-13-versions-participant');
  },
);

/** The device's status text. */
const statusOf = (harness: Harness, name: string) =>
  harness.device(name).getByRole('status').filter({ hasText: /\S/u });

Then("{word}'s device tells her that the session is full", sessionFull);

Then("{word}'s device tells him that the session is full", sessionFull);

/** The newcomer's device says that the session is full, with the app's maximum (sc-12-refused-newcomer). */
async function sessionFull(
  { page, harness }: { readonly page: Page; readonly harness: Harness },
  name: string,
): Promise<void> {
  await reach(page, harness, name, 'sc-12-refused-newcomer');
  harness.refused.push(name);
  const device = harness.device(name);
  const { maxParticipants } = harness.setup;
  await expect(device.getByRole('heading', { level: 1 })).toHaveText(
    'You cannot join this session',
  );
  await expect(statusOf(harness, name)).toHaveText(
    `The session is full: ${maxParticipants} of ${maxParticipants} participants.`,
  );
  await expect(
    device.getByText('Disconnected participants keep their place, so they can come back.'),
  ).toBeVisible();
  await expect(device.getByRole('button', { name: 'Back to the home screen' })).toBeVisible();
  expect(await device.locator('html').evaluate(() => document.title)).toBe('Cannot join – Qrew');
}

Then(
  "{word}'s and {word}'s devices tell them that their Qrew versions are incompatible",
  async ({ harness }, participant: string, newcomer: string) => {
    harness.refused.push(newcomer);
    for (const [name, screen, heading] of [
      [participant, 'sc-13-versions-participant', 'The newcomer cannot join'],
      [newcomer, 'sc-13-versions-newcomer', 'You cannot join this session'],
    ] as const) {
      const device = harness.device(name);
      await expect(screenOf(device)).toHaveAttribute('data-screen', screen);
      await expect(device.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expect(statusOf(harness, name)).toContainText('Your Qrew versions are incompatible: ');
      expect(await device.locator('html').evaluate(() => document.title)).toBe(
        'Cannot join – Qrew',
      );
    }
    await expect(
      harness.device(newcomer).getByRole('img', {
        name: 'QR code telling the other device that the versions are incompatible',
      }),
    ).toBeVisible();
    await expect(
      harness.device(participant).getByRole('button', { name: 'Back to the session' }),
    ).toBeVisible();
    await expect(
      harness.device(newcomer).getByRole('button', { name: 'Back to the home screen' }),
    ).toBeVisible();
  },
);

Then('they say which device must update Qrew', async ({ harness }) => {
  // Both name the newcomer's device, whose build is the older one.
  const [newcomer] = harness.incompatible;
  const participant = harness.names.find((name) => name !== newcomer);
  if (newcomer === undefined || participant === undefined) throw new Error('expected two devices');
  await expect(statusOf(harness, newcomer)).toHaveText(
    'Your Qrew versions are incompatible: update Qrew on this device. Turn your screen toward the camera of the device that showed the code, so that it explains this too.',
  );
  await expect(
    harness
      .device(newcomer)
      .getByText(
        'To update it, close Qrew in every tab on this device, open it again, then try again.',
      ),
  ).toBeVisible();
  await expect(statusOf(harness, participant)).toHaveText(
    'Your Qrew versions are incompatible: update Qrew on the newcomer’s device.',
  );
  await expect(
    harness
      .device(participant)
      .getByText(
        'To update it, close Qrew in every tab on the newcomer’s device, open it again, then try again.',
      ),
  ).toBeVisible();
});

Then(
  "{word}'s device says that the newcomer could not join because the session is full",
  async ({ page, harness }, name: string) => {
    await reach(page, harness, name, 'sc-17-session-running');
    const { maxParticipants } = harness.setup;
    await expect(statusOf(harness, name)).toHaveText(
      `The newcomer could not join: the session is full, ${maxParticipants} of ${maxParticipants} participants.`,
    );
  },
);
