import { expect, type Page } from '@playwright/test';
import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '@qrew/core';
import { appArea, listedActions, proposeAtOnce } from './actions.ts';
import { Given, type Harness, Then, test, When } from './fixtures.ts';
import { checkChangedFrames, forgetFrame } from './screen-checks.ts';
import {
  aimAtAnswer,
  CONTROLS,
  createSession,
  listedNames,
  readAnswer,
  readCode,
  reach,
  scanOffer,
  showAnswer,
  SESSION_SCREENS,
  showOffer,
} from './handshake.ts';

/** "Read a code", the primary action of a disconnected device (sc-23-disconnected). */
const READ_A_CODE = /^(Read a code|Lire un code)$/u;

/** The device's status texts, one per message shown. */
const statusesOf = (harness: Harness, name: string) =>
  harness.device(name).getByRole('status').filter({ hasText: /\S/u });

/** The participants that the device lists, each with its status, the list opened (sc-17-session-running). */
async function listedItems(harness: Harness, name: string): Promise<string[]> {
  const device = harness.device(name);
  const summary = device.getByRole('button', { name: /^Participants \(\d+\)/u });
  if ((await summary.getAttribute('aria-expanded')) !== 'true') await summary.click();
  return device.getByRole('listitem').allTextContents();
}

/** Every link of the device closes, and the others mark it disconnected once it is silent (SC-22). */
async function disconnect(harness: Harness, name: string): Promise<void> {
  await harness.disconnect(name);
  // The FakeClock moves past the silence that marks a participant disconnected, at once.
  await harness.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}

When('{word} is disconnected', async ({ harness }, name: string) => {
  await disconnect(harness, name);
});

Given('{word} was disconnected', async ({ page, harness }, name: string) => {
  await disconnect(harness, name);
  await reach(page, harness, name, 'sc-23-disconnected');
});

Given("{word}'s page was reloaded", async ({ page, harness }, name: string) => {
  harness.selfBefore.set(name, (await harness.state(name)).self);
  await harness.reload(name);
  // A new page: its next check is that of a new screen (strategy, End-to-end harness).
  forgetFrame(page, name);
  // The others hear it no more until it comes back (SC-24).
  harness.silenced.push(name);
  // It hears no member since its page loaded: disconnected from the others at once (SC-23).
  await reach(page, harness, name, 'sc-23-disconnected');
});

Then('{word} is the same participant as before the reload', async ({ harness }, name: string) => {
  const self = harness.selfBefore.get(name);
  expect(self).toBeDefined();
  expect((await harness.state(name)).self).toBe(self);
  for (const each of harness.names) {
    const { participants } = await harness.state(each);
    expect(
      participants.filter(({ id }) => id === self).map(({ displayName }) => displayName),
    ).toEqual([name]);
    expect(await listedItems(harness, each)).toContain(
      each === name ? `${name} (you)connected` : `${name}connected`,
    );
  }
});

Then(
  "{word}'s and {word}'s devices show that {word} is disconnected",
  async ({ page, harness }, one: string, other: string, name: string) => {
    for (const each of [one, other]) {
      await reach(page, harness, each, 'sc-17-session-running');
      await expect(statusesOf(harness, each)).toHaveText(`${name} is disconnected`);
      const device = harness.device(each);
      await expect(
        device.getByRole('button', { name: 'Participants (3) 1 disconnected', exact: true }),
      ).toBeVisible();
      expect(await listedItems(harness, each)).toContain(`${name}disconnected`);
    }
  },
);

Then(
  "{word}'s device shows that it is disconnected from {word} and {word}",
  async ({ page, harness }, name: string, one: string, other: string) => {
    await reach(page, harness, name, 'sc-23-disconnected');
    const device = harness.device(name);
    // The status stays first while the state lasts; an earlier message shows below it.
    await expect(statusesOf(harness, name).first()).toHaveText('Disconnected from the others');
    await expect(
      device.getByText(
        'Everyone keeps their place. To link again, read another participant’s code, or show yours: Session, then Invite someone.',
      ),
    ).toBeVisible();
    // A device cannot tell which side lost the network: its own entry has no status.
    await expect(
      device.getByRole('button', { name: 'Participants (3) 2 disconnected', exact: true }),
    ).toBeVisible();
    const listed = await listedItems(harness, name);
    expect(listed.toSorted()).toEqual(
      [`${name} (you)`, `${one}disconnected`, `${other}disconnected`].toSorted(),
    );
    await expect(device.getByRole('button', { name: READ_A_CODE })).toBeVisible();
    expect(await device.locator('html').evaluate(() => document.title)).toBe('Disconnected – Qrew');
    // An action tried meanwhile is not kept: "Paused until the connection is back" below the
    // status, announced again at each try, a new text in the same region (sc-23-disconnected, I-14).
    const add = appArea(device).getByRole('button', { name: 'Add an action' });
    const paused = device
      .getByRole('status')
      .filter({ hasText: 'Paused until the connection is back' })
      .locator('span');
    await add.click();
    await expect(paused).toHaveCount(1);
    await expect(add).toBeFocused();
    await checkChangedFrames(page, harness, { focusCheckedOn: name });
    const first = await paused.evaluateHandle((span) => span.firstChild);
    await add.click();
    await expect
      .poll(() => paused.evaluate((span, before) => span.firstChild !== before, first))
      .toBe(true);
    // The hook's check: a change, announced without moving the focus.
    await checkChangedFrames(page, harness);
    await expect(listedActions(device)).resolves.toEqual([]);
  },
);

Given(
  '{word} and {word} applied new actions since then',
  async ({ page, harness }, one: string, other: string) => {
    await proposeAtOnce(page, harness, [one, other]);
    for (const name of [one, other]) {
      await expect(appArea(harness.device(name)).getByRole('listitem')).toHaveCount(2);
    }
  },
);

/** The returner reads the participant's code with "Read a code", and the participant reads its answer (SC-24). */
async function comeBack(
  page: Page,
  harness: Harness,
  returner: string,
  participant: string,
): Promise<void> {
  await harness.meetAcrossSplit(returner, participant);
  await showOffer(page, harness, participant);
  const device = harness.device(returner);
  const primary = device.getByRole('button', { name: READ_A_CODE });
  if (await primary.isVisible()) {
    await primary.click();
  } else {
    // Not disconnected itself, but others are: "Read a code" is in the Session menu (SC-28).
    await device.getByRole('button', { name: CONTROLS.session }).click();
    await device.getByRole('menuitem', { name: READ_A_CODE }).click();
  }
  await reach(page, harness, returner, 'sc-07-scanning');
  await readCode(harness, returner, participant);
  await reach(page, harness, returner, 'sc-07-answer-shown');
  await aimAtAnswer(page, harness, participant);
  await readCode(harness, participant, returner);
  await reach(page, harness, participant, SESSION_SCREENS);
  await reach(page, harness, returner, 'sc-17-session-running');
  harness.cameBack(returner);
}

When(
  '{word} comes back through a reconnection with {word}',
  async ({ page, harness }, returner: string, participant: string) => {
    const cutOff = harness.silenced.includes(returner);
    await comeBack(page, harness, returner, participant);
    if (cutOff) {
      await expect(statusesOf(harness, returner)).toHaveText('Connected to the others again');
      return;
    }
    // A leader of the other group of a split: the merge ends once the kept leader caught up and numbered it (SC-28).
    for (let second = 0; second < 6; second += 1) await harness.pass(HEARTBEAT_INTERVAL);
  },
);

Then(
  '{word} has a link with {word} and with {word}',
  async ({ harness }, name: string, one: string, other: string) => {
    // The links are what no screen shows: the parent page gives them (strategy, End-to-end harness).
    await expect.poll(() => harness.openLinks(name)).toBe(2);
    for (const each of [one, other]) await expect.poll(() => harness.openLinks(each)).toBe(2);
  },
);

Then("{word}'s device shows the current app state", async ({ harness }, name: string) => {
  const others = harness.heard.filter((each) => each !== name);
  const [first] = others;
  if (first === undefined) throw new Error('expected another participant');
  const current = await listedActions(harness.device(first));
  expect(current.length).toBeGreaterThan(0);
  for (const each of [name, ...others]) {
    await expect(appArea(harness.device(each)).getByRole('listitem')).toHaveText(current);
  }
});

Then(
  'every participant sees {word} under the same display name as before the disconnection',
  async ({ harness }, name: string) => {
    for (const each of harness.names) {
      const expected = each === name ? `${name} (you)` : name;
      expect(await listedNames(harness.device(each))).toContain(expected);
    }
  },
);

Given(
  'the session runs an app that accepts at most {int} participants',
  async ({ page, harness }, limit: number) => {
    // The Background's session ends: its participants leave, then join again one of this maximum.
    const members = [...harness.names];
    // Each device that leaves and joins again adds its time, as in "the session has {int} participants".
    test.info().setTimeout(test.info().timeout + members.length * 15_000);
    for (const name of members) {
      const device = harness.device(name);
      await device.getByRole('button', { name: CONTROLS.session }).click();
      await device.getByRole('menuitem', { name: CONTROLS.leave }).click();
      await reach(page, harness, name, 'sc-32-home');
    }
    harness.setup = { minParticipants: 1, maxParticipants: limit };
    for (const name of members) await harness.useApp(name, harness.setup);
    const [creator, ...others] = members;
    if (creator === undefined) throw new Error('expected a session');
    await createSession(page, harness, creator);
    // The devices are open already: each reads the offer with Qrew's in-page scanner (I-15).
    for (const name of others) {
      await showOffer(page, harness, creator);
      await scanOffer(page, harness, name, creator);
      await showAnswer(page, harness, name, name);
      await readAnswer(page, harness, creator, name);
      await reach(page, harness, name, SESSION_SCREENS);
    }
  },
);

Then('{word} is still a participant of the session', async ({ harness }, name: string) => {
  for (const each of harness.heard) {
    const { participants } = await harness.state(each);
    expect(participants.map(({ displayName }) => displayName)).toContain(name);
    expect(await listedItems(harness, each)).toContain(`${name}disconnected`);
  }
});
