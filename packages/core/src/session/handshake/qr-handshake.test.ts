import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import { fromBase64Url, toBase64Url } from '../../protocol/base64url.ts';
import { decodeConnectionData, encodeRefusal } from '../../protocol/connection-data.ts';
import type { LinkId } from '../../ports/transport.ts';
import { decodeUtf8 } from '../../protocol/utf8.ts';
import {
  ELECTION_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LEAVE_GRACE,
  LINK_OPEN_TIMEOUT,
  OLDEST_COMPATIBLE,
  PROTOCOL_VERSION,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import { FakeWorld, TEST_OFFER_PREFIX } from '../../testing/fake-world.ts';
import {
  codeOf,
  deviceIn,
  fragmentOf,
  joinThrough,
  listApp,
  read,
  reloadIn,
  type TestDevice,
} from '../../testing/test-device.ts';

import { encodedId, sentBy, sentTo, typesOf } from '../../testing/envelopes.ts';
import { epochOf, fail, follows } from '../../testing/session-queries.ts';
import { carryAgain, comeBack, cutOff, sessionWith, split } from '../../testing/scenarios.ts';

const screens = (...devices: TestDevice[]) => devices.map((device) => device.shown()?.screen);
const names = (device: TestDevice) =>
  device.shown()?.participants.map((participant) => participant.displayName);

const MINUTE = 60_000;
const pairApp: AppContract<Json> = {
  ...listApp,
  id: 'pair',
  minParticipants: 2,
  maxParticipants: 4,
};

/** Ana's session, on a device of this world. */
async function anasSession(world: FakeWorld, app = listApp): Promise<TestDevice> {
  const ana = deviceIn(world, 'Ana', 1, [app]);
  ana.logic.createSession(app.id);
  ana.logic.setDisplayName('Ana');
  await world.settle();
  return ana;
}

/** Ana shows the offer; Ben opens it with his phone's camera app and shows his answer. */
async function answerShown(world: FakeWorld, ana: TestDevice, ben: TestDevice, name = 'Ben') {
  ana.logic.inviteSomeone();
  await world.settle();
  ben.logic.joinFromOffer(fragmentOf(codeOf(ana)));
  ben.logic.setDisplayName(name);
  await world.settle();
}

async function anaReadsTheAnswer(world: FakeWorld, ana: TestDevice, ben: TestDevice) {
  ana.logic.readACode();
  await read(world, ana, codeOf(ben));
}

async function twoDevices(app = listApp) {
  const world = new FakeWorld();
  const ana = await anasSession(world, app);
  const ben = deviceIn(world, 'Ben', 2, [app]);
  return { world, ana, ben };
}

describe('SessionLogic, the QR handshake', () => {
  it('SC-06, DR-01: shows the offer only once the camera runs', async () => {
    const { world, ana } = await twoDevices();
    const cameraRan: boolean[] = [];
    const createOffer = ana.transport.createOffer.bind(ana.transport);
    vi.spyOn(ana.transport, 'createOffer').mockImplementation(() => {
      cameraRan.push(ana.camera.isRunning);
      return createOffer();
    });
    ana.logic.inviteSomeone();
    expect(ana.shown()).toMatchObject({
      screen: 'startingCamera',
      handshake: { side: 'participant' },
    });
    expect(ana.shown()?.code).toBeUndefined();
    await world.settle();
    expect(cameraRan).toEqual([true]);
    expect(ana.shown()?.screen).toBe('offerShown');
    expect(codeOf(ana).startsWith(TEST_OFFER_PREFIX)).toBe(true);
  });

  it('DR-01: creates no offer when the camera does not start', async () => {
    const { world, ana } = await twoDevices();
    const createOffer = vi.spyOn(ana.transport, 'createOffer');
    ana.camera.fail('denied');
    ana.logic.inviteSomeone();
    await world.settle();
    expect(createOffer).not.toHaveBeenCalled();
    // From step 5b, the refused camera is explained (SC-14).
    expect(ana.shown()?.screen).toBe('explained');
  });

  it("SC-07: a newcomer joins through a QR handshake, with his phone's camera app", async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    expect(ben.shown()).toMatchObject({ screen: 'displayName', handshake: { side: 'newcomer' } });
    ben.logic.setDisplayName('Ben');
    await world.settle();
    expect(ben.shown()?.screen).toBe('answerShown');
    ana.logic.readACode();
    expect(ana.shown()?.screen).toBe('scanning');
    await read(world, ana, codeOf(ben));
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(names(ana)).toEqual(['Ana', 'Ben']);
    expect(names(ben)).toEqual(['Ana', 'Ben']);
    expect(ben.shown()?.participants.map((participant) => participant.isLocal)).toEqual([
      false,
      true,
    ]);
    expect(
      ben.logic.replica?.session.leader.compare(
        ana.logic.replica?.session.leader ?? ben.logic.replica.self,
      ),
    ).toBe(0);
    expect(ana.shown()?.messages).toMatchObject([
      { code: 'participantJoined', values: { name: 'Ben' } },
    ]);
    expect(ben.shown()?.messages).toMatchObject([{ code: 'youJoined' }]);
  });

  it("SC-07: a newcomer joins through a QR handshake, with Qrew's in-page scanner", async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.readACode();
    await world.settle();
    expect(ben.shown()).toMatchObject({
      screen: 'scanning',
      handshake: { side: 'newcomer', rolesSwapped: false },
    });
    expect(ben.shown()?.cameraPreview).toBeDefined();
    await read(world, ben, codeOf(ana));
    expect(ben.camera.isRunning).toBe(false);
    ben.logic.setDisplayName('Ben');
    await world.settle();
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(names(ben)).toEqual(['Ana', 'Ben']);
  });

  it('SC-05: a newcomer who chose no display name gets a default one from the leader', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben, '  ');
    await anaReadsTheAnswer(world, ana, ben);
    expect(names(ana)).toEqual(['Ana', 'Participant 1']);
    expect(names(ben)).toEqual(['Ana', 'Participant 1']);
  });

  it('SC-03: starts the app on both devices once its minimum is reached', async () => {
    const { world, ana, ben } = await twoDevices(pairApp);
    expect(ana.shown()?.appState).toBeUndefined();
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(ana.shown()?.appState).toEqual({ names: ['Ana', 'Ben'] });
    expect(ben.shown()?.appState).toEqual({ names: ['Ana', 'Ben'] });
  });

  it('shows both devices linking once the answer is read, and the newcomer its answer until then', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['offerShown', 'answerShown']);
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
  });

  it('DR-04: waits without a time limit while a code is shown or read', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    const answer = codeOf(ben);
    await world.pass(30 * MINUTE);
    // Past LINK_OPEN_TIMEOUT with no check, the answer stays, beside the offer to swap roles.
    expect(screens(ana, ben)).toEqual(['offerShown', 'answerSwapOffered']);
    ana.logic.readACode();
    await world.pass(30 * MINUTE);
    expect(screens(ana, ben)).toEqual(['scanning', 'answerSwapOffered']);
    expect(codeOf(ben)).toBe(answer);
    await read(world, ana, answer);
    expect(screens(ana, ben)).toEqual(['session', 'session']);
  });

  it('SC-10, DR-04: keeps the answer of a device that no check reaches, and offers to swap roles beside it', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.cutOff('Ben');
    await answerShown(world, ana, ben);
    const answer = codeOf(ben);
    await world.pass(LINK_OPEN_TIMEOUT / 3);
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['linking', 'answerShown']);
    await world.pass(LINK_OPEN_TIMEOUT - LINK_OPEN_TIMEOUT / 3 - 1);
    expect(screens(ana, ben)).toEqual(['linking', 'answerShown']);
    await world.pass(1);
    expect(ben.shown()).toMatchObject({
      screen: 'answerSwapOffered',
      code: answer,
      handshake: { side: 'newcomer' },
    });
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['swapOffered', 'answerSwapOffered']);
    world.network.stopHolding('Ben');
    ben.logic.swapRoles();
    await world.settle();
    expect(ben.shown()).toMatchObject({ screen: 'offerShown', handshake: { rolesSwapped: true } });
  });

  it('DR-04: goes on to link when a check reaches the answer after the offer to swap roles', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['offerShown', 'answerSwapOffered']);
    await anaReadsTheAnswer(world, ana, ben);
    await world.settle();
    expect(screens(ana, ben)).toEqual(['session', 'session']);
  });

  it('DR-04: counts LINK_OPEN_TIMEOUT from the checks once they start, not from the answer shown', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT / 2);
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
    await world.pass(LINK_OPEN_TIMEOUT / 2 + 1);
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
  });

  it('DR-04: shows the linking screen when a check reaches the answer after the offer to swap roles', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['offerShown', 'answerSwapOffered']);
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
  });

  it("DR-04, SC-11: takes the other device's fresh offer, read where its answer is awaited, as its role swap", async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['offerShown', 'answerSwapOffered']);
    ana.logic.readACode();
    ben.logic.swapRoles();
    await world.settle();
    const close = vi.spyOn(ana.transport, 'close');
    ana.camera.play([{ kind: 'codeRead', text: codeOf(ben) }]);
    world.clock.advance(0);
    // While the answer is made, the camera view tells that the code was read.
    expect(ana.shown()).toMatchObject({
      screen: 'scanning',
      scanGuidance: 'codeRead',
      handshake: { side: 'participant', rolesSwapped: true },
    });
    await world.settle();
    expect(close).toHaveBeenCalledOnce();
    expect(ana.camera.isRunning).toBe(false);
    expect(ana.shown()).toMatchObject({
      screen: 'answerShown',
      scanGuidance: 'codeRead',
      handshake: { side: 'participant', rolesSwapped: true },
    });
    ben.logic.readACode();
    await read(world, ben, codeOf(ana));
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(names(ben)).toEqual(['Ana', 'Ben']);
  });

  it('DR-04: a newcomer that awaits the answer after a role swap does not take an offer as a role swap', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    const firstOffer = codeOf(ana);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    world.network.stopHolding('Ben');
    ben.logic.swapRoles();
    ana.logic.swapRoles();
    await world.settle();
    await read(world, ana, codeOf(ben));
    ben.logic.readACode();
    await read(world, ben, firstOffer);
    expect(ben.shown()).toMatchObject({
      screen: 'scanning',
      handshake: { side: 'newcomer', rolesSwapped: true },
    });
    await read(world, ben, codeOf(ana));
    expect(screens(ana, ben)).toEqual(['session', 'session']);
  });

  it('DR-04: ignores an answer read where an offer is awaited, and keeps reading', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.cutOff('Ben');
    await answerShown(world, ana, ben);
    const answer = codeOf(ben);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['swapOffered', 'answerSwapOffered']);
    world.network.stopHolding('Ben');
    ana.logic.swapRoles();
    await world.settle();
    await read(world, ana, answer);
    expect(ana.shown()).toMatchObject({ screen: 'scanning', handshake: { rolesSwapped: true } });
    expect(ana.camera.isRunning).toBe(true);
    ben.logic.swapRoles();
    await world.settle();
    await read(world, ana, codeOf(ben));
    expect(ana.shown()?.screen).toBe('answerShown');
  });

  it('SC-10: offers to swap roles on both devices when the link does not open within LINK_OPEN_TIMEOUT', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT - 1);
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
    await world.pass(1);
    expect(ana.shown()).toMatchObject({
      screen: 'swapOffered',
      handshake: { side: 'participant' },
    });
    expect(ben.shown()).toMatchObject({ screen: 'swapOffered', handshake: { side: 'newcomer' } });
  });

  it('SC-11: swapping roles makes the newcomer show a fresh offer once its camera runs, and they link', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    const firstOffer = codeOf(ana);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    world.network.stopHolding('Ben');

    const cameraRan: boolean[] = [];
    const createOffer = ben.transport.createOffer.bind(ben.transport);
    vi.spyOn(ben.transport, 'createOffer').mockImplementation(() => {
      cameraRan.push(ben.camera.isRunning);
      return createOffer();
    });
    ben.logic.swapRoles();
    expect(ben.shown()).toMatchObject({
      screen: 'startingCamera',
      handshake: { rolesSwapped: true },
    });
    await world.settle();
    expect(cameraRan).toEqual([true]);
    expect(ben.shown()).toMatchObject({
      screen: 'offerShown',
      handshake: { side: 'newcomer', rolesSwapped: true },
    });
    expect(codeOf(ben)).not.toBe(firstOffer);

    ana.logic.swapRoles();
    await world.settle();
    expect(ana.shown()).toMatchObject({
      screen: 'scanning',
      handshake: { side: 'participant', rolesSwapped: true },
    });
    await read(world, ana, codeOf(ben));
    expect(ana.shown()?.screen).toBe('answerShown');
    ben.logic.readACode();
    await read(world, ben, codeOf(ana));
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(names(ben)).toEqual(['Ana', 'Ben']);
  });

  it('sends JoinRequest again after JOIN_RETRY when it gets no answer, and the leader admits once', async () => {
    const { world, ana, ben } = await twoDevices();
    const send = ana.transport.send.bind(ana.transport);
    let lost = false;
    vi.spyOn(ana.transport, 'send').mockImplementation((link, bytes) => {
      // The leader's first Welcome is lost.
      if (!lost && String.fromCharCode(...bytes).includes('"t":"Welcome"')) lost = true;
      else send(link, bytes);
    });
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['session', 'linking']);
    await world.pass(JOIN_RETRY);
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(names(ana)).toEqual(['Ana', 'Ben']);
    expect(names(ben)).toEqual(['Ana', 'Ben']);
    await world.pass(10 * JOIN_RETRY);
    expect(names(ana)).toEqual(['Ana', 'Ben']);
  });

  it('DR-16: saves the newcomer in its record once welcomed', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    const saved = await ben.ports.storage.load();
    expect(saved?.session).toContain('"members"');
  });

  it('goes back to where it was when a device cancels, with its camera off and its link closed', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    const close = vi.spyOn(ana.transport, 'close');
    ana.logic.cancelHandshake();
    ben.logic.cancelHandshake();
    await world.settle();
    expect(screens(ana, ben)).toEqual(['session', 'shell']);
    expect(ana.camera.isRunning).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
    expect(ana.shown()?.code).toBeUndefined();
  });

  it('goes back to the offer from the camera view, and ignores its own offer and what is not a code', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    const offer = codeOf(ana);
    ana.logic.readACode();
    expect(ana.shown()?.code).toBeUndefined();
    await read(world, ana, offer);
    await read(world, ana, 'not a code');
    expect(ana.shown()?.screen).toBe('scanning');
    ana.logic.showMyCodeAgain();
    expect(ana.shown()?.screen).toBe('offerShown');
  });

  it('ignores an offer that cannot be read; SC-24: a device with a saved session that opens an offer answers it at once as a returner, with no display name step', async () => {
    const { world, ana, ben } = await twoDevices();
    ben.logic.joinFromOffer('o=!!!');
    expect(ben.shown()?.screen).toBe('shell');
    ana.logic.inviteSomeone();
    await world.settle();
    const other = await anasSession(world);
    other.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    await world.settle();
    expect(other.shown()?.screen).toBe('answerShown');
  });

  it("SC-24: opens the camera view from a session's screen, where a member comes back through the code it reads", async () => {
    const { ana } = await twoDevices();
    ana.logic.readACode();
    await ana.settle();
    expect(ana.shown()?.screen).toBe('scanning');
  });
});

/** A build whose version is below this build's oldest compatible one. */
const OLDER = [OLDEST_COMPATIBLE - 1, OLDEST_COMPATIBLE - 1];
/** A build whose oldest compatible version is above this build's version. */
const NEWER = [PROTOCOL_VERSION + 1, PROTOCOL_VERSION + 1];

/** The same connection data, or offer URL, as a build of these versions makes it. */
function at(versions: number[], text: string): string {
  const mark = text.indexOf('#o=');
  const data = mark === -1 ? text : text.slice(mark + 3);
  const bytes = fromBase64Url(data) ?? new Uint8Array();
  const changed = toBase64Url(Uint8Array.from([...versions, ...bytes.subarray(2)]));
  return mark === -1 ? changed : `${text.slice(0, mark + 3)}${changed}`;
}

/** The same code as a build of these versions might lay it out: its bytes after the third replaced, which this build cannot decode. */
function unknownLayout(versions: number[], text: string): string {
  const mark = text.indexOf('#o=');
  const data = mark === -1 ? text : text.slice(mark + 3);
  const bytes = fromBase64Url(data) ?? new Uint8Array();
  const third = bytes[2] ?? 1;
  const rest = Array.from({ length: bytes.length - 3 }, () => 0xff);
  const changed = toBase64Url(Uint8Array.from([...versions, third, ...rest]));
  return mark === -1 ? changed : `${text.slice(0, mark + 3)}${changed}`;
}

describe('SC-13: SessionLogic, a QR handshake between incompatible versions', () => {
  it.each([
    ['an older build', OLDER, 'otherMustUpdate'],
    ['a newer build', NEWER, 'ownMustUpdate'],
  ])(
    'the newcomer that reads the offer of %s with the in-page scanner shows its refusal code, keeps the screen on and opens no link',
    async (_, versions, failure) => {
      const { world, ana, ben } = await twoDevices();
      ana.logic.inviteSomeone();
      await world.settle();
      const accepts = vi.spyOn(ben.transport, 'acceptOffer');
      ben.logic.readACode();
      await world.settle();
      await read(world, ben, at(versions, codeOf(ana)));
      expect(ben.shown()).toMatchObject({
        screen: 'explained',
        handshake: { side: 'newcomer', failure },
        code: encodeRefusal(),
      });
      // No "Code read.": the screen says what the code held (DR-05).
      expect(ben.shown()?.scanGuidance).toBeUndefined();
      expect(ben.camera.isRunning).toBe(false);
      expect(ben.wakeLock.held).toBe(true);
      expect(accepts).not.toHaveBeenCalled();
      ben.logic.cancelHandshake();
      expect(ben.shown()?.screen).toBe('shell');
      expect(ben.wakeLock.held).toBe(false);
    },
  );

  it("the newcomer that opens an incompatible offer's URL shows its refusal code", async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(at(OLDER, codeOf(ana))));
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure: 'otherMustUpdate' },
      code: encodeRefusal(),
    });
  });

  it.each([
    ['an older build', OLDER, 'otherMustUpdate'],
    ['a newer build', NEWER, 'ownMustUpdate'],
  ])(
    'the participant that reads the refusal code of %s tells which device must update, closes its link and stays in the session',
    async (_, versions, failure) => {
      const { world, ana, ben } = await twoDevices();
      await answerShown(world, ana, ben);
      const closes = vi.spyOn(ana.transport, 'close');
      const refusal = toBase64Url(Uint8Array.from([...versions, 3]));
      expect(decodeConnectionData(refusal)).toMatchObject({ kind: 'refusal' });
      ana.logic.readACode();
      await read(world, ana, refusal);
      expect(ana.shown()).toMatchObject({
        screen: 'explained',
        handshake: { side: 'participant', failure },
      });
      expect(ana.shown()?.code).toBeUndefined();
      expect(ana.shown()?.scanGuidance).toBeUndefined();
      expect(ana.camera.isRunning).toBe(false);
      expect(ana.wakeLock.held).toBe(false);
      expect(closes).toHaveBeenCalledTimes(1);
      ana.logic.cancelHandshake();
      expect(ana.shown()?.screen).toBe('session');
      expect(names(ana)).toEqual(['Ana']);
    },
  );

  it('the newcomer that reads an offer of a newer build, its bytes after the second in an unknown layout, shows the refusal', async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.readACode();
    await world.settle();
    await read(world, ben, unknownLayout(NEWER, codeOf(ana)));
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure: 'ownMustUpdate' },
      code: encodeRefusal(),
    });
  });

  it('the participant that reads an answer of a newer build, in an unknown layout, shows the refusal', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    ana.logic.readACode();
    await read(world, ana, unknownLayout(NEWER, codeOf(ben)));
    expect(ana.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'participant', failure: 'ownMustUpdate' },
    });
  });

  it("the participant that reads an older build's answer tells that the newcomer's device must update", async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    const accepts = vi.spyOn(ana.transport, 'acceptAnswer');
    ana.logic.readACode();
    await read(world, ana, at(OLDER, codeOf(ben)));
    expect(ana.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'participant', failure: 'otherMustUpdate' },
    });
    expect(accepts).not.toHaveBeenCalled();
  });
});

describe('DR-05, SC-36: SessionLogic, the scan guidance', () => {
  it('shows the guidance in the camera view, with a tone while a code is in view', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    ana.logic.readACode();
    ana.camera.play([{ kind: 'noCode' }]);
    await world.settle();
    expect(ana.shown()?.scanGuidance).toBe('noCodeInView');
    await world.pass(2000);
    ana.camera.play([{ kind: 'codeInViewNotRead' }]);
    await world.settle();
    expect(ana.shown()?.scanGuidance).toBe('codeInViewHoldStill');
    expect(ana.feedback.given).toEqual(['tone codeInView']);
  });

  it('tells the newcomer that the offer was read, on the display name screen that follows', async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.readACode();
    await world.settle();
    await read(world, ben, codeOf(ana));
    expect(ben.shown()).toMatchObject({ screen: 'displayName', scanGuidance: 'codeRead' });
    expect(ben.feedback.given).toEqual(['tone codeRead', 'vibrate codeRead']);
    const opened = deviceIn(world, 'Chloe', 3);
    opened.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    expect(opened.shown()?.scanGuidance).toBeUndefined();
    ben.logic.setDisplayName('Ben');
    await world.settle();
    expect(ben.shown()).toMatchObject({ screen: 'answerShown' });
    expect(ben.shown()?.scanGuidance).toBeUndefined();
  });

  it('tells the participant that the fresh offer was read, on the answer screen that follows', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ben');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    ben.logic.swapRoles();
    ana.logic.swapRoles();
    await world.settle();
    await read(world, ana, codeOf(ben));
    expect(ana.shown()).toMatchObject({ screen: 'answerShown', scanGuidance: 'codeRead' });
  });

  it('gives no tone once sound and vibration are switched off, and saves the choice', async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.setFeedback(false);
    expect(ana.shown()?.feedback).toBe(false);
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(ana.feedback.given).toEqual([]);
    expect((await ana.ports.storage.load())?.feedback).toBe(false);
  });
});

/** An app of one participant at most: a session of one is full (SC-12). */
const soloApp: AppContract<Json> = {
  ...listApp,
  id: 'solo',
  minParticipants: 1,
  maxParticipants: 1,
};

/** Holds the messages of this type that arrive at the device, until released. */
function hold(device: TestDevice, type: string) {
  const held: [LinkId, Uint8Array][] = [];
  const receive = device.logic.message.bind(device.logic);
  const spy = vi.spyOn(device.logic, 'message').mockImplementation((link, bytes) => {
    const { t }: { t?: unknown } = JSON.parse(decodeUtf8(bytes) ?? '');
    if (t === type) held.push([link, bytes]);
    else receive(link, bytes);
  });
  const release = () => {
    spy.mockRestore();
    for (const [link, bytes] of held.splice(0)) receive(link, bytes);
  };
  return { held, release };
}

const statuses = (device: TestDevice) =>
  device.shown()?.messages.map(({ code, values }) => ({ code, values }));

/** Ana's session of the solo app, full, and Ben who tries to join it. */
async function fullSession() {
  const world = new FakeWorld();
  const ana = await anasSession(world, soloApp);
  const ben = deviceIn(world, 'Ben', 2, [soloApp]);
  return { world, ana, ben };
}

describe('SC-12: SessionLogic, the participant whose QR handshake brought a refused newcomer', () => {
  it('goes back to the session with newcomerRefusedFull and the maximum, without closing the link, and closes one still open LEAVE_GRACE later', async () => {
    const { world, ana, ben } = await fullSession();
    // Ben's device does not close its link, as a page that hangs.
    vi.spyOn(ben.transport, 'close').mockImplementation(() => undefined);
    const closes = vi.spyOn(ana.transport, 'close');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(ana.shown()?.screen).toBe('session');
    expect(statuses(ana)).toEqual([{ code: 'newcomerRefusedFull', values: { max: '1' } }]);
    expect(ben.shown()?.handshake).toMatchObject({ failure: 'sessionFull', max: 1 });
    expect(closes).not.toHaveBeenCalled();
    await world.pass(LEAVE_GRACE - 1);
    expect(closes).not.toHaveBeenCalled();
    await world.pass(1);
    expect(closes).toHaveBeenCalledTimes(1);
  });

  it('changes nothing when the newcomer closes the link after the refusal', async () => {
    const { world, ana, ben } = await fullSession();
    const closes = vi.spyOn(ana.transport, 'close');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(world.network.openLinks('Ana')).toHaveLength(0);
    expect(statuses(ana)).toEqual([{ code: 'newcomerRefusedFull', values: { max: '1' } }]);
    await world.pass(LEAVE_GRACE);
    expect(closes).not.toHaveBeenCalled();
    expect(ana.shown()?.screen).toBe('session');
  });

  it('gives no status and no flow back to a participant that cancelled before the refusal', async () => {
    const { world, ana, ben } = await fullSession();
    const request = hold(ana, 'JoinRequest');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(request.held.length).toBeGreaterThan(0);
    ana.logic.cancelHandshake();
    request.release();
    await world.settle();
    expect(ana.shown()?.screen).toBe('session');
    expect(statuses(ana)).toEqual([]);
  });

  it('leaves newcomerLinkClosed when the refusal comes after the link closed', async () => {
    const { world, ana, ben } = await fullSession();
    const request = hold(ana, 'JoinRequest');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    ben.logic.cancelHandshake();
    await world.settle();
    request.release();
    await world.settle();
    expect(ana.shown()?.screen).toBe('session');
    expect(statuses(ana)).toEqual([{ code: 'newcomerLinkClosed', values: {} }]);
  });
});

describe('SessionLogic, the participant whose QR link closes before admission', () => {
  it('ends the flow with newcomerLinkClosed', async () => {
    const { world, ana, ben } = await twoDevices();
    const request = hold(ana, 'JoinRequest');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(request.held.length).toBeGreaterThan(0);
    ben.logic.cancelHandshake();
    await world.settle();
    expect(ana.shown()?.screen).toBe('session');
    expect(statuses(ana)).toEqual([{ code: 'newcomerLinkClosed', values: {} }]);
  });

  it('tells nothing after a cancel, a role swap or LINK_OPEN_TIMEOUT, which close the link themselves', async () => {
    const { world, ana, ben } = await twoDevices();
    world.network.holdInChecks('Ana');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(ana.shown()?.screen).toBe('swapOffered');
    ana.logic.swapRoles();
    await world.settle();
    ana.logic.cancelHandshake();
    await world.settle();
    expect(ana.shown()?.screen).toBe('session');
    expect(statuses(ana)).toEqual([]);
  });

  it('tells newcomerLinkClosed, then that the newcomer joined, when the entry comes after the link closed', async () => {
    const { world, ana, ben } = await twoDevices();
    const chloe = deviceIn(world, 'Chloe', 3, [listApp]);
    await joinThrough(ana, chloe, 'Chloe');
    // Ben joins through Chloe; Ana's entry reaches Chloe after Ben's link with her closed.
    const entry = hold(chloe, 'Entry');
    const welcome = hold(ben, 'Welcome');
    chloe.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(chloe)));
    ben.logic.setDisplayName('Ben');
    await world.settle();
    chloe.logic.readACode();
    await read(world, chloe, codeOf(ben));
    expect(entry.held.length).toBeGreaterThan(0);
    ben.logic.cancelHandshake();
    await world.settle();
    expect(statuses(chloe)).toEqual([{ code: 'newcomerLinkClosed', values: {} }]);
    entry.release();
    await world.settle();
    expect(statuses(chloe)).toEqual([{ code: 'participantJoined', values: { name: 'Ben' } }]);
    welcome.release();
  });
});

describe('SC-14: SessionLogic, the newcomer whose QR link closes before Welcome', () => {
  it('stops JOIN_RETRY and explains linkClosedBeforeJoining', async () => {
    const { world, ana, ben } = await twoDevices();
    const request = hold(ana, 'JoinRequest');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    expect(request.held.length).toBeGreaterThan(0);
    ana.logic.cancelHandshake();
    await world.settle();
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure: 'linkClosedBeforeJoining' },
    });
    expect(ben.shown()?.code).toBeUndefined();
    const sends = vi.spyOn(ben.transport, 'send');
    await world.pass(10 * JOIN_RETRY);
    expect(sends).not.toHaveBeenCalled();
  });

  it('starts again as "Join a session": Try again opens the camera view reading the offer', async () => {
    const { world, ana, ben } = await twoDevices();
    hold(ana, 'JoinRequest');
    await answerShown(world, ana, ben);
    await anaReadsTheAnswer(world, ana, ben);
    ana.logic.cancelHandshake();
    await world.settle();
    ben.logic.cancelHandshake();
    ben.logic.readACode();
    await world.settle();
    expect(ben.shown()).toMatchObject({ screen: 'scanning', handshake: { side: 'newcomer' } });
  });
});

describe('SC-14, SC-16: SessionLogic, a camera that does not start', () => {
  it.each([
    ['denied', 'cameraDenied'],
    ['missing', 'cameraMissing'],
    ['inAppBrowser', 'inAppBrowser'],
  ] as const)('explains a newcomer camera %s as %s', async (reason, failure) => {
    const world = new FakeWorld();
    const ben = deviceIn(world, 'Ben', 2, [listApp]);
    ben.camera.fail(reason);
    ben.logic.readACode();
    await world.settle();
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure },
    });
  });

  it.each([
    ['denied', 'cameraDenied'],
    ['missing', 'cameraMissing'],
    ['inAppBrowser', 'inAppBrowser'],
  ] as const)(
    "explains a participant's camera %s as %s, showing no offer, the session kept",
    async (reason, failure) => {
      const { world, ana } = await twoDevices();
      ana.camera.fail(reason);
      const offers = vi.spyOn(ana.transport, 'createOffer');
      ana.logic.inviteSomeone();
      await world.settle();
      expect(ana.shown()).toMatchObject({
        screen: 'explained',
        handshake: { side: 'participant', failure },
      });
      expect(offers).not.toHaveBeenCalled();
      expect(ana.shown()?.participants).toHaveLength(1);
    },
  );

  it('starts a new invitation when the participant tries again, the session kept', async () => {
    const { world, ana } = await twoDevices();
    ana.camera.fail('denied');
    ana.logic.inviteSomeone();
    await world.settle();
    ana.camera.fail(undefined);
    ana.logic.inviteSomeone();
    await world.settle();
    expect(ana.shown()).toMatchObject({ screen: 'offerShown', handshake: { side: 'participant' } });
  });

  it.each(['newcomer', 'participant'] as const)(
    "ends the %s's handshake when its camera fails at a role swap",
    async (side) => {
      const { world, ana, ben } = await twoDevices();
      world.network.holdInChecks('Ben');
      await answerShown(world, ana, ben);
      await anaReadsTheAnswer(world, ana, ben);
      await world.pass(LINK_OPEN_TIMEOUT);
      expect(screens(ana, ben)).toEqual(['swapOffered', 'swapOffered']);
      const device = side === 'newcomer' ? ben : ana;
      device.camera.fail('denied');
      device.logic.swapRoles();
      await world.settle();
      expect(device.shown()).toMatchObject({
        screen: 'explained',
        handshake: { side, rolesSwapped: true, failure: 'cameraDenied' },
      });
      expect(world.network.openLinks(device === ben ? 'Ben' : 'Ana')).toEqual([]);
    },
  );
});

/** Ana reads Ben's answer; Ben's link fails with this reason and never opens. */
async function failing(reason: 'localNetworkDenied' | 'checksFailed') {
  const { world, ana, ben } = await twoDevices();
  world.network.failNext('Ben', reason);
  await answerShown(world, ana, ben);
  await anaReadsTheAnswer(world, ana, ben);
  expect(screens(ana, ben)).toEqual(['linking', 'linking']);
  return { world, ana, ben };
}

describe('SC-14, R-15: SessionLogic, a local network denied', () => {
  it('explains it at LINK_OPEN_TIMEOUT in place of the swap, on the device whose local network is denied', async () => {
    const { world, ana, ben } = await failing('localNetworkDenied');
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure: 'localNetworkDenied' },
    });
    expect(ana.shown()?.screen).toBe('swapOffered');
  });

  it('offers the swap at LINK_OPEN_TIMEOUT when the checks failed otherwise', async () => {
    const { world, ana, ben } = await failing('checksFailed');
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(screens(ana, ben)).toEqual(['swapOffered', 'swapOffered']);
  });

  it('explains it at once when the link fails earlier with a denied local network', async () => {
    const { ben } = await failing('checksFailed');
    ben.logic.linkFailed({ value: 1 }, 'localNetworkDenied');
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { failure: 'localNetworkDenied' },
    });
  });

  it('offers the swap at once when the link fails earlier otherwise', async () => {
    const { ben } = await failing('checksFailed');
    ben.logic.linkFailed({ value: 1 }, 'checksFailed');
    expect(ben.shown()?.screen).toBe('swapOffered');
  });

  it('changes nothing shown on a later failure of the link', async () => {
    const { world, ben } = await failing('checksFailed');
    await world.pass(LINK_OPEN_TIMEOUT);
    ben.logic.linkFailed({ value: 1 }, 'localNetworkDenied');
    expect(ben.shown()?.screen).toBe('swapOffered');
  });

  it('keeps a device showing its answer waiting on failed checks, and explains a denied local network', async () => {
    const { world, ana, ben } = await twoDevices();
    await answerShown(world, ana, ben);
    ben.logic.linkFailed({ value: 1 }, 'checksFailed');
    expect(ben.shown()?.screen).toBe('answerShown');
    ben.logic.linkFailed({ value: 1 }, 'localNetworkDenied');
    expect(ben.shown()).toMatchObject({
      screen: 'explained',
      handshake: { failure: 'localNetworkDenied' },
    });
  });
});

/** Ana and Ben swapped roles after a link that did not open: Ben shows a fresh offer, Ana reads it. */
async function swapped() {
  const { world, ana, ben } = await twoDevices();
  world.network.holdInChecks('Ben');
  await answerShown(world, ana, ben);
  await anaReadsTheAnswer(world, ana, ben);
  await world.pass(LINK_OPEN_TIMEOUT);
  ben.logic.swapRoles();
  ana.logic.swapRoles();
  await world.settle();
  return { world, ana, ben };
}

describe('SC-15: SessionLogic, a link that does not open after swapping roles', () => {
  it('explains linkFailedAfterSwap on each device whose checks time out', async () => {
    const { world, ana, ben } = await swapped();
    await read(world, ana, codeOf(ben));
    ben.logic.readACode();
    await read(world, ben, codeOf(ana));
    expect(screens(ana, ben)).toEqual(['linking', 'linking']);
    await world.pass(LINK_OPEN_TIMEOUT);
    for (const [device, side] of [
      [ana, 'participant'],
      [ben, 'newcomer'],
    ] as const) {
      expect(device.shown()).toMatchObject({
        screen: 'explained',
        handshake: { side, rolesSwapped: true, failure: 'linkFailedAfterSwap' },
      });
    }
    expect(world.network.openLinks('Ana')).toEqual([]);
  });

  it('keeps the answer of a device that no check reaches, beside the explanation (answerExplained)', async () => {
    const { world, ana, ben } = await swapped();
    await read(world, ana, codeOf(ben));
    const answer = codeOf(ana);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(ana.shown()).toMatchObject({
      screen: 'answerExplained',
      code: answer,
      handshake: { side: 'participant', rolesSwapped: true },
    });
    ana.logic.swapRoles();
    expect(ana.shown()?.screen).toBe('answerExplained');
  });

  it('goes on to link when a check reaches the answer after the explanation', async () => {
    const { world, ana, ben } = await swapped();
    world.network.stopHolding('Ben');
    await read(world, ana, codeOf(ben));
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(ana.shown()?.screen).toBe('answerExplained');
    ben.logic.readACode();
    await read(world, ben, codeOf(ana));
    expect(screens(ana, ben)).toEqual(['session', 'session']);
  });

  it('starts a new handshake from its first step on Start again', async () => {
    const { world, ana, ben } = await swapped();
    await read(world, ana, codeOf(ben));
    ben.logic.readACode();
    await read(world, ben, codeOf(ana));
    await world.pass(LINK_OPEN_TIMEOUT);
    world.network.stopHolding('Ben');
    ana.logic.inviteSomeone();
    ben.logic.cancelHandshake();
    ben.logic.readACode();
    await world.settle();
    expect(ana.shown()).toMatchObject({
      screen: 'offerShown',
      handshake: { side: 'participant', rolesSwapped: false },
    });
    expect(ben.shown()).toMatchObject({
      screen: 'scanning',
      handshake: { side: 'newcomer', rolesSwapped: false },
    });
  });
});

/** Ana's session, which Chloe joins; Dan's, which Ben joins, then Ben cut off from it. */
async function twoSessions() {
  const world = new FakeWorld();
  const ana = await anasSession(world);
  const chloe = deviceIn(world, 'Chloe', 3, [listApp]);
  await joinThrough(ana, chloe, 'Chloe');
  const dan = deviceIn(world, 'Dan', 4, [listApp]);
  dan.logic.createSession(listApp.id);
  dan.logic.setDisplayName('Dan');
  await world.settle();
  const ben = deviceIn(world, 'Ben', 2, [listApp]);
  await joinThrough(dan, ben, 'Ben');
  for (const link of world.network.openLinks('Ben')) ben.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
  return { world, ana, ben, chloe };
}

/** The types that the device sends from now on, on each link. */
function sentOn(device: TestDevice): () => { link: LinkId; t: string }[] {
  const send = vi.spyOn(device.transport, 'send');
  const from = send.mock.calls.length;
  return () =>
    send.mock.calls.slice(from).map(([link, bytes]) => ({
      link,
      t: String(JSON.parse(decodeUtf8(bytes) ?? '{}').t),
    }));
}

describe('SC-24: SessionLogic, a return through another session’s code', () => {
  it.each(['a follower', 'the leader'] as const)(
    'the QR handshake participant, %s, answers a JoinRequest whose rejoin names another session with JoinRefused otherSession before it identifies the link, sends LinkState or relays anything on it; the returner’s flow goes to explained with otherSession, JOIN_RETRY stopped and the link closed, and Back to the session shows sc-23-disconnected',
    async (who) => {
      const { world, ana, ben, chloe } = await twoSessions();
      const participant = who === 'the leader' ? ana : chloe;
      const bens = sentOn(ben);
      participant.logic.inviteSomeone();
      await world.settle();
      ben.logic.readACode();
      await world.settle();
      await read(world, ben, codeOf(participant));
      // From the answer read on, the participant sends nothing but the refusal, heartbeats aside.
      const sent = sentOn(participant);
      participant.logic.readACode();
      await read(world, participant, codeOf(ben));
      expect(sent().flatMap(({ t }) => (t === 'Heartbeat' ? [] : [t]))).toEqual(['JoinRefused']);
      expect(ben.shown()?.screen).toBe('explained');
      expect(ben.shown()?.handshake?.failure).toBe('otherSession');
      expect(world.network.openLinks('Ben')).toHaveLength(0);
      await world.pass(JOIN_RETRY * 2);
      expect(bens().filter(({ t }) => t === 'JoinRequest')).toHaveLength(1);
      ben.logic.cancelHandshake();
      expect(ben.shown()?.screen).toBe('session');
      expect(ben.shown()?.disconnected).toBe(true);
    },
  );
});

/** The JoinRequests that the device sends from now on, as JSON. */
function joinRequestsOf(device: TestDevice): () => { body: Record<string, unknown> }[] {
  const send = vi.spyOn(device.transport, 'send');
  return () =>
    send.mock.calls.flatMap(([, bytes]) => {
      const message = JSON.parse(decodeUtf8(bytes) ?? '{}');
      return message.t === 'JoinRequest' ? [message] : [];
    });
}

/** The session identifier of the device's saved record. */
async function savedSession(device: TestDevice): Promise<unknown> {
  const saved = (await device.ports.storage.load())?.session;
  return saved === undefined ? undefined : JSON.parse(saved).session;
}

/** Ana's session, which Ben joined, then Ben's page reloaded; Dan alone in a session of his own. */
async function bensPageReloaded() {
  const world = new FakeWorld();
  const ana = await anasSession(world);
  const before = deviceIn(world, 'Ben', 2, [listApp]);
  await joinThrough(ana, before, 'Ben');
  const ben = reloadIn(world, before, 12);
  await ben.logic.resumeAfterReload();
  const dan = deviceIn(world, 'Dan', 4, [listApp]);
  dan.logic.createSession(listApp.id);
  dan.logic.setDisplayName('Dan');
  await world.settle();
  return { world, ana, ben, dan, self: before.logic.replica?.self };
}

describe('SC-25: SessionLogic, an offer opened by a device with a saved session', () => {
  it('a device with a saved session that opens an offer’s link (`joinFromOffer`) sends a `JoinRequest` with `rejoin` and `group`, as "Read a code" does, not a newcomer’s, and comes back', async () => {
    const { world, ana, ben, self } = await bensPageReloaded();
    const sessionId = await savedSession(ana);
    const requests = joinRequestsOf(ben);
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    await world.settle();
    // No display name is asked: it answers at once, under its own name.
    expect(ben.shown()?.screen).toBe('answerShown');
    ana.logic.readACode();
    await read(world, ana, codeOf(ben));
    await world.pass(HEARTBEAT_INTERVAL);
    const [request] = requests();
    expect(request?.body).toMatchObject({
      participant: self === undefined ? '' : toBase64Url(self.bytes),
      displayName: 'Ben',
      rejoin: { session: sessionId },
      group: {
        members: [{ participant: self === undefined ? '' : toBase64Url(self.bytes) }],
        leader: self === undefined ? '' : toBase64Url(self.bytes),
      },
    });
    expect(ben.shown()).toMatchObject({ screen: 'session', disconnected: false });
    expect(ben.logic.replica?.self).toEqual(self);
    // With no action numbered, D-15 keeps the reloaded device's higher epoch: Ana comes last.
    expect(names(ana)).toEqual(['Ben', 'Ana']);
    expect(names(ben)).toEqual(names(ana));
  });

  it('another session’s offer gives `otherSession`, the record kept; after Leave, the same offer joins as a newcomer and replaces the record', async () => {
    const { world, ana, ben, dan } = await bensPageReloaded();
    const own = await savedSession(ana);
    dan.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(dan)));
    await world.settle();
    dan.logic.readACode();
    await read(world, dan, codeOf(ben));
    expect(ben.shown()?.handshake?.failure).toBe('otherSession');
    expect(await savedSession(ben)).toBe(own);
    ben.logic.cancelHandshake();
    expect(ben.shown()).toMatchObject({ screen: 'session', disconnected: true });

    ben.logic.leave();
    await world.pass(LEAVE_GRACE);
    dan.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(dan)));
    expect(ben.shown()?.screen).toBe('displayName');
    ben.logic.setDisplayName('Ben');
    await world.settle();
    dan.logic.readACode();
    await read(world, dan, codeOf(ben));
    expect(names(ben)).toEqual(['Dan', 'Ben']);
    expect(await savedSession(ben)).toBe(await savedSession(dan));
    expect(await savedSession(ben)).not.toBe(own);
  });
});

/**
 * Dan cut off; Ana and Ben split from Chloe; Ben numbers an action, so that
 * the merge keeps Ana's branch (D-15); the links carry messages again with
 * Ben's EpochAck to Ana lost: Ana, the kept leader, has started the merge's
 * epoch and still catches up, waiting `ELECTION_WAIT` for Ben's EpochAck.
 */
async function anaKeptCatchingUp() {
  const devices = await sessionWith(4);
  const { world, ana, ben, dan } = devices;
  await cutOff(world, dan);
  split(world, ['Ana', 'Ben'], ['Chloe']);
  await world.pass(10_000);
  ben.logic.proposeAction('by Ben');
  await world.settle();
  const summaries = epochOf(ana) ?? fail('expected an epoch');
  world.network.drop('Ben', 'Ana', ['EpochAck']);
  carryAgain(world, ['Ana', 'Ben'], ['Chloe']);
  while ((epochOf(ana) ?? 0) <= summaries) await world.pass(50);
  const anas = sentBy(ana);
  const requests = () =>
    anas().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(ana));
  return { ...devices, anas, requests, mergeEpoch: epochOf(ana) ?? fail('expected an epoch') };
}

describe('SessionLogic, a kept leader still catching up that reads a code as a returner', () => {
  it("SC-24, SC-28: a kept leader whose merge is still under way, its catching up waiting for an `EpochAck`, that reads the code of a member cut off as a returner, sends no `JoinRequest` and keeps its merge, which goes on to its merge `Snapshot`; its first `JoinRequest`, at `JOIN_RETRY`, carries its group's summary as it stands after the merge, and the outcome of the merge that it starts ends the handshake's screens (P-KEPTLEADER-08)", async () => {
    const { world, ana, ben, chloe, dan, anas, requests, mergeEpoch } = await anaKeptCatchingUp();
    await comeBack(world, ana, dan);
    expect(requests()).toEqual([]);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(requests()).toEqual([]);
    expect(sentTo(anas(), 'Snapshot')).toContain(encodedId(chloe));
    await world.pass(JOIN_RETRY - ELECTION_WAIT - HEARTBEAT_INTERVAL);
    const [request] = requests();
    // Its group as it stands after the merge: Chloe a follower, the merge's epoch, no partner.
    const group: unknown = request?.body['group'];
    expect(group).toMatchObject({
      members: [ana, ben, chloe].map((d) => ({ participant: encodedId(d) })),
      epoch: mergeEpoch,
    });
    expect(group).not.toHaveProperty('to');
    // That return's merge, once it reaches its outcome, ends the handshake's screens (SC-24).
    await world.pass(10_000);
    expect(screens(ana, dan)).toEqual(['session', 'session']);
  });

  it("SC-24, SC-28: a kept leader whose merge is still under way that reads the code of a member of that merge's other group sends its `JoinRequest` once the merge has ended; that member, now its follower, answers with its leader's summary, which ends the leader's handshake screens on both devices, with no other `JoinRequest` (P-KEPTLEADER-08, P-SUMMARY-14)", async () => {
    const { world, ana, chloe, requests } = await anaKeptCatchingUp();
    await comeBack(world, ana, chloe);
    expect(requests()).toEqual([]);
    // Dan, cut off, may start another merge meanwhile: the JoinRequest waits for its end too.
    for (let wait = 0; wait < 4 && requests().length === 0; wait++) await world.pass(JOIN_RETRY);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(screens(ana, chloe)).toEqual(['session', 'session']);
    await world.pass(2 * JOIN_RETRY);
    expect(requests()).toHaveLength(1);
  });
});

describe("SessionLogic, a leader that reads its own follower's code", () => {
  it("SC-24: a leader with no merge under way that reads the code of a participant that follows it gets that follower's answer on their link, a summary of the leader and that follower with no `to`, and its `JoinRequest` is not forwarded back: no merge, the handshake screens end on both devices with nothing announced, and a returner right after starts a merge with no `busy` (P-SUMMARY-14, P-ORDER-53)", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    await cutOff(world, chloe);
    const anas = sentBy(ana);
    const bens = sentBy(ben);
    const told = ana.shown()?.messages.length;
    await comeBack(world, ana, ben);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(typesOf(anas())).not.toContain('EpochStarted');
    expect(
      anas().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(ana)),
    ).toHaveLength(1);
    expect(sentTo(bens(), 'JoinRequest')).toEqual([]);
    const answers = bens().filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(ben));
    expect(answers.map(({ to, body }) => [to, body['to'], body['leader']])).toEqual([
      [encodedId(ana), undefined, encodedId(ana)],
    ]);
    expect(answers[0]?.body).toMatchObject({
      members: [ana, ben].map((d) => ({ participant: encodedId(d) })),
    });
    expect(ana.shown()?.messages.length).toBe(told);
    // Ana's merge for that read has ended: Chloe's return is not refused busy.
    await comeBack(world, chloe, ana);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(typesOf(anas())).not.toContain('JoinRefused');
    expect(follows(chloe, ana)).toBe(true);
  });

  it("SC-24, SC-22: a leader that lists its follower disconnected, the follower still following it, reads that follower's code: the follower's first answer ends the handshake (P-SUMMARY-14)", async () => {
    const { world, ana, ben } = await sessionWith(2);
    // Ben's Heartbeats no longer reach Ana: she numbers him disconnected, he keeps following her.
    world.network.drop('Ben', 'Ana', ['Heartbeat']);
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(true);
    const anas = sentBy(ana);
    await comeBack(world, ana, ben);
    expect(screens(ana, ben)).toEqual(['session', 'session']);
    expect(
      anas().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(ana)),
    ).toHaveLength(1);
  });

  it('SC-24: a follower that reads the code of another follower of the same leader gets no answer from it: that follower forwards its `JoinRequest` to their leader, which answers (P-SUMMARY-14, SC-08)', async () => {
    const { world, ben, chloe, dan, ana } = await sessionWith(4);
    await cutOff(world, dan);
    const chloes = sentBy(chloe);
    await comeBack(world, ben, chloe);
    expect(sentTo(chloes(), 'JoinRequest')).toContain(encodedId(ana));
    // Ana's answer, which Chloe relays, is the only GroupSummary that reaches Ben.
    const own = chloes().filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(chloe));
    expect(own).toEqual([]);
    expect(ben.shown()?.screen).toBe('session');
  });
});
