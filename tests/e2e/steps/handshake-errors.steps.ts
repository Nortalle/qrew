import { expect } from '@playwright/test';
import { CODE_NOT_READ_HINT, LINK_OPEN_TIMEOUT } from '@qrew/core';
import { Given, type Harness, Then, When } from './fixtures.ts';
import { checkChangedFrames } from './screen-checks.ts';
import {
  aimAtAnswer,
  CONTROLS,
  createSession,
  join,
  openOffer,
  reach,
  readCode,
  scanOffer,
  screenOf,
  SESSION_SCREENS,
  showAnswer,
  showOffer,
} from './handshake.ts';

/** What a failure screen shows, word for word from the mockups (Failure texts, sc-15-network-failure). */
interface Explained {
  readonly screen: string;
  readonly heading: string;
  readonly status: string;
  readonly why: string;
}

/** By the explanation that a scenario names. */
const EXPLAINED: Record<string, Explained> = {
  'the camera is needed to read the codes': {
    screen: 'sc-14-handshake-failure',
    heading: 'The camera is needed',
    status: 'Camera access was refused.',
    why: 'Qrew reads the codes with the camera.',
  },
  'a device without a usable camera cannot join': {
    screen: 'sc-14-handshake-failure',
    heading: 'A camera is needed to join',
    status: 'No usable camera was found on this device.',
    why: 'A device without a usable camera cannot join.',
  },
  'Qrew needs local network access to link devices': {
    screen: 'sc-14-handshake-failure',
    heading: 'Local network access is needed',
    status: 'Local network access was refused.',
    why: 'Qrew needs local network access to link devices.',
  },
  'the link closed before Ben could join': {
    screen: 'sc-14-handshake-failure',
    heading: 'The link closed',
    status: 'The link closed before you joined the session.',
    why: 'The other person may have cancelled or closed Qrew, or the network dropped.',
  },
  'nobody can join through a device without a usable camera': {
    screen: 'sc-14-handshake-failure',
    heading: 'Nobody can join through this device',
    status: 'This device has no usable camera.',
    why: 'Nobody can join through a device without a usable camera.',
  },
};

/** The guidance of a camera view whose code stays unread (SC-14, DR-05). */
const MOVE_CLOSER = 'Code in view but not read: move the devices closer and hold still.';

/** A next action: what the screen tells to do, its button, and the screen that button leads to. */
interface NextAction {
  readonly text: string;
  readonly button: RegExp;
  readonly leadsTo: string | RegExp;
}

const TRY_AGAIN = /^(Try again|Réessayer)$/u;
const BACK_HOME = /^(Back to the home screen|Retour à l’écran d’accueil)$/u;
const BACK_TO_SESSION = /^(Back to the session|Retour à la session)$/u;
const START_AGAIN = /^(Start again|Recommencer)$/u;

/** By the next action that a scenario names. */
const NEXT_ACTIONS: Record<string, NextAction> = {
  'allowing the camera in the browser settings': {
    text: 'Allow the camera for this site in your browser settings, then try again.',
    button: TRY_AGAIN,
    leadsTo: 'sc-07-scanning',
  },
  'joining from a device with a usable camera': {
    text: 'Join from a device with a usable camera.',
    button: BACK_HOME,
    leadsTo: 'sc-32-home',
  },
  'allowing local network access in the browser settings': {
    text: 'Allow local network access for this site in your browser settings, then try again.',
    button: TRY_AGAIN,
    leadsTo: 'sc-07-scanning',
  },
  'trying again': {
    text: 'Ask the other person to show the code again, then try again.',
    button: TRY_AGAIN,
    leadsTo: 'sc-07-scanning',
  },
  'creating the session again from a device with a usable camera': {
    text: 'Create the session again from a device with a usable camera.',
    button: BACK_HOME,
    leadsTo: 'sc-32-home',
  },
  'letting the newcomer join through Ben': {
    text: 'Let the newcomer join through another participant.',
    button: BACK_TO_SESSION,
    leadsTo: SESSION_SCREENS,
  },
};

function shownText(harness: Harness, name: string) {
  return harness.device(name).getByRole('status').filter({ hasText: /\S/u });
}

/** The device's camera does not start, for this reason, once its person starts reading a code. */
async function cameraFails(
  harness: Harness,
  name: string,
  reason: 'denied' | 'missing',
): Promise<void> {
  const device = harness.device(name);
  await harness.failCamera(name, reason);
  await device.getByRole('button', { name: CONTROLS.join }).click();
  await reach(harness.page, harness, name, 'sc-14-handshake-failure');
}

/** A code stays in the camera's view without being read, past CODE_NOT_READ_HINT on the shared FakeClock. */
async function codeStaysUnread(harness: Harness, reader: string): Promise<void> {
  await harness.play(reader, [{ kind: 'codeInViewNotRead' }]);
  await harness.pass(CODE_NOT_READ_HINT);
  await harness.play(reader, [{ kind: 'codeInViewNotRead' }]);
  harness.scanner = reader;
}

// "Ben is joining Ana's session through a QR handshake": accessibility.steps.ts, Ben on the home screen.

When('Ben refuses camera access', async ({ harness }) => {
  await cameraFails(harness, 'Ben', 'denied');
});

When("Ben's device has no camera", async ({ harness }) => {
  await cameraFails(harness, 'Ben', 'missing');
});

When("Ben's in-page scanner cannot read the offer", async ({ page, harness }) => {
  await harness.device('Ben').getByRole('button', { name: CONTROLS.join }).click();
  await reach(page, harness, 'Ben', 'sc-07-scanning');
  await codeStaysUnread(harness, 'Ben');
});

When("Ana's camera cannot read the answer", async ({ page, harness }) => {
  await scanOffer(page, harness, 'Ben', 'Ana');
  await showAnswer(page, harness, 'Ben', 'Ben');
  await aimAtAnswer(page, harness, 'Ana');
  await codeStaysUnread(harness, 'Ana');
});

When("Ben's browser denies access to the local network", async ({ page, harness }) => {
  await scanOffer(page, harness, 'Ben', 'Ana');
  await showAnswer(page, harness, 'Ben', 'Ben');
  await harness.failNextLink('Ben', 'localNetworkDenied');
  await aimAtAnswer(page, harness, 'Ana');
  await readCode(harness, 'Ana', 'Ben');
  await reach(page, harness, 'Ana', 'sc-07-linking');
  await harness.pass(LINK_OPEN_TIMEOUT);
  await reach(page, harness, 'Ben', 'sc-14-handshake-failure');
});

When('the link closes before Ben has joined the session', async ({ page, harness }) => {
  await scanOffer(page, harness, 'Ben', 'Ana');
  await showAnswer(page, harness, 'Ben', 'Ben');
  // Ana's link opens, and Ben's request to join never reaches her: Ana cancels.
  await harness.silence('Ana');
  await aimAtAnswer(page, harness, 'Ana');
  await readCode(harness, 'Ana', 'Ben');
  await reach(page, harness, 'Ana', 'sc-07-linking');
  await expect.poll(() => harness.openLinks('Ben')).toBe(1);
  await harness.device('Ana').getByRole('button', { name: CONTROLS.cancel }).click();
  await reach(page, harness, 'Ben', 'sc-14-handshake-failure');
});

/** The explanation of a code that stays unread: guidance in the camera view, not a failure (SC-14). */
const NOT_READ = 'a code is in view but not read';
/** Its next action, in the same guidance. */
const MOVE_CLOSER_ACTION = 'moving the devices closer and holding still';

Then("{word}'s device explains that {}", async ({ harness }, name: string, about: string) => {
  harness.explainer = name;
  if (about === NOT_READ) {
    await expect(screenOf(harness.device(name))).toHaveAttribute('data-screen', 'sc-07-scanning');
    await expect(shownText(harness, name)).toHaveText(MOVE_CLOSER);
    return;
  }
  const explained = EXPLAINED[about];
  if (explained === undefined) throw new Error(`No failure explains that ${about}`);
  const device = harness.device(name);
  await expect(screenOf(device)).toHaveAttribute('data-screen', explained.screen);
  await expect(device.getByRole('heading', { level: 1 })).toHaveText(explained.heading);
  await expect(shownText(harness, name)).toHaveText(explained.status);
  await expect(device.getByText(explained.why, { exact: true })).toBeVisible();
  // The camera stops with the handshake that failed (D-10).
  expect(await harness.cameraRunning(name)).toBe(false);
});

Then('it proposes {}', async ({ page, harness }, next: string) => {
  const name = harness.explainer ?? '';
  if (next === MOVE_CLOSER_ACTION) {
    // The advice stays in the camera view, which keeps reading (SC-14, DR-04).
    await expect(shownText(harness, name)).toContainText('move the devices closer and hold still');
    expect(await harness.cameraRunning(name)).toBe(true);
    return;
  }
  const action = NEXT_ACTIONS[next];
  if (action === undefined) throw new Error(`No failure screen proposes ${next}`);
  const device = harness.device(name);
  await expect(device.getByRole('heading', { level: 2, name: 'What to do' })).toBeVisible();
  await expect(device.getByText(action.text, { exact: true })).toBeVisible();
  // The person did what the screen tells: the camera now starts.
  if (harness.cameraFailures.get(name) === 'denied') await harness.failCamera(name, undefined);
  await device.getByRole('button', { name: action.button }).click();
  await reach(page, harness, name, action.leadsTo);
  if (next === 'trying again') await keepsTheName(harness, name);
});

/** A newcomer who tries again finds the display name already chosen (mockups, Failure texts). */
async function keepsTheName(harness: Harness, newcomer: string): Promise<void> {
  // Ana, back in her session, shows a new offer.
  const ana = harness.device('Ana');
  await ana.getByRole('button', { name: CONTROLS.session }).click();
  await ana.getByRole('menuitem', { name: CONTROLS.invite }).click();
  await reach(harness.page, harness, 'Ana', 'sc-06-offer-shown');
  await readCode(harness, newcomer, 'Ana');
  await reach(harness.page, harness, newcomer, 'sc-04-display-name');
  await expect(harness.device(newcomer).getByRole('textbox', { name: CONTROLS.name })).toHaveValue(
    newcomer,
  );
}

Given(
  'Ana and Ben have swapped roles after a link that did not open',
  async ({ page, harness }) => {
    await createSession(page, harness, 'Ana');
    await showOffer(page, harness, 'Ana');
    await openOffer(page, harness, 'Ben', 'Ana');
    await showAnswer(page, harness, 'Ben', 'Ben');
    await harness.holdInChecks('Ben');
    await aimAtAnswer(page, harness, 'Ana');
    await readCode(harness, 'Ana', 'Ben');
    await harness.pass(LINK_OPEN_TIMEOUT);
    await reach(page, harness, 'Ana', 'sc-10-swap-offered-participant');
    await reach(page, harness, 'Ben', 'sc-10-swap-offered-newcomer');
    for (const name of ['Ana', 'Ben']) {
      await harness.device(name).getByRole('button', { name: CONTROLS.swap }).click();
    }
    await reach(page, harness, 'Ben', 'sc-11-fresh-offer-shown');
    await reach(page, harness, 'Ana', 'sc-07-scanning');
  },
);

When('the link between Ana and Ben does not open again', async ({ page, harness }) => {
  // Ana's camera reads Ben's fresh offer, then nothing passes between the
  // devices (R-03): no check reaches Ana's answer, and Ben's checks time out.
  await readCode(harness, 'Ana', 'Ben');
  await reach(page, harness, 'Ana', 'sc-07-answer-shown');
  await harness.cutOff('Ana');
  await aimAtAnswer(page, harness, 'Ben');
  await readCode(harness, 'Ben', 'Ana');
  await reach(page, harness, 'Ben', 'sc-07-linking');
  await harness.pass(LINK_OPEN_TIMEOUT);
  await reach(page, harness, 'Ben', 'sc-15-network-failure');
  await expect(harness.device('Ana').getByRole('button', { name: START_AGAIN })).toBeVisible();
  await checkChangedFrames(page, harness);
});

Then(
  "Ana's and Ben's devices explain that this network may not let devices reach each other",
  async ({ harness }) => {
    const ben = harness.device('Ben');
    await expect(screenOf(ben)).toHaveAttribute('data-screen', 'sc-15-network-failure');
    await expect(ben.getByRole('heading', { level: 1 })).toHaveText(
      'These devices cannot reach each other',
    );
    await expect(shownText(harness, 'Ben')).toHaveText(
      'The link did not open, even with the roles swapped.',
    );
    await expect(
      ben.getByText('This Wi-Fi network may not let devices reach each other.', { exact: true }),
    ).toBeVisible();
    // Ana's device, which no check reached, keeps its answer beside what to do (sc-15-network-failure-answer-shown).
    const ana = harness.device('Ana');
    await expect(screenOf(ana)).toHaveAttribute('data-screen', 'sc-07-answer-shown');
    await expect(shownText(harness, 'Ana')).toHaveText(
      'Not linked yet. If the other device says these devices cannot reach each other, join another Wi-Fi network on both, then start again.',
    );
    await expect(ana.getByRole('img', { name: 'QR code with your answer' })).toBeVisible();
    await fitsAtPhoneWidth(harness, 'Ana');
  },
);

/**
 * At 360 × 640 the answer with what to do may be taller than the window, which
 * the Short windows rule accepts: the page does not scroll sideways, and Start
 * again, reached by the keyboard, is scrolled into view.
 */
async function fitsAtPhoneWidth(harness: Harness, name: string): Promise<void> {
  const device = harness.device(name);
  const html = device.locator('html');
  expect(await html.evaluate((root) => root.scrollWidth - root.clientWidth)).toBe(0);
  const startAgain = device.getByRole('button', { name: START_AGAIN });
  // From the first control, Tab moves through the screen's controls to Start again.
  await device.getByRole('button', { name: CONTROLS.cancel }).focus();
  for (let presses = 0; presses < 5; presses += 1) {
    if (await startAgain.evaluate((button) => button === document.activeElement)) break;
    await harness.page.keyboard.press('Tab');
  }
  await expect(startAgain).toBeFocused();
  const inView = await startAgain.evaluate((button) => {
    const { top, bottom } = button.getBoundingClientRect();
    return top >= 0 && bottom <= window.innerHeight;
  });
  expect(inView).toBe(true);
}

Then('they propose joining another Wi-Fi network', async ({ page, harness }) => {
  await expect(
    harness
      .device('Ben')
      .getByText('Join another Wi-Fi network on both devices, then start again.', { exact: true }),
  ).toBeVisible();
  // Start again begins a new QR handshake from its first step on each device.
  for (const [name, screen] of [
    ['Ben', 'sc-07-scanning'],
    ['Ana', 'sc-06-offer-shown'],
  ] as const) {
    await harness.device(name).getByRole('button', { name: START_AGAIN }).click();
    await reach(page, harness, name, screen);
  }
});

Given(
  'Ana is the only participant of a session, on a device without a usable camera',
  async ({ page, harness }) => {
    await createSession(page, harness, 'Ana');
    await harness.failCamera('Ana', 'missing');
  },
);

Given(
  "Ana and Ben are participants of a session, and Ana's device has no usable camera",
  async ({ page, harness }) => {
    await createSession(page, harness, 'Ana');
    await join(page, harness, 'Ana', 'Ben', 'Ben');
    await harness.failCamera('Ana', 'missing');
  },
);
