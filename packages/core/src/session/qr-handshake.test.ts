import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import { JOIN_RETRY, LINK_OPEN_TIMEOUT } from '../protocol/constants.ts';
import { FakeWorld, TEST_OFFER_PREFIX } from '../testing/fake-world.ts';
import { deviceIn, listApp, type TestDevice } from '../testing/test-device.ts';

const MINUTE = 60_000;
const pairApp: AppContract<Json> = {
  ...listApp,
  id: 'pair',
  minParticipants: 2,
  maxParticipants: 4,
};

function codeOf(device: TestDevice): string {
  const code = device.shown()?.code;
  if (code === undefined) throw new Error(`expected a code, on ${String(device.shown()?.screen)}`);
  return code;
}

const fragmentOf = (url: string) => url.slice(url.indexOf('#') + 1);
const screens = (...devices: TestDevice[]) => devices.map((device) => device.shown()?.screen);
const names = (device: TestDevice) =>
  device.shown()?.participants.map((participant) => participant.displayName);

async function read(world: FakeWorld, reader: TestDevice, code: string): Promise<void> {
  reader.camera.play([{ kind: 'codeRead', text: code }]);
  await world.settle();
}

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
    expect(ana.shown()?.screen).toBe('session');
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

  it('ignores an offer that cannot be read, and one opened by a participant', async () => {
    const { world, ana, ben } = await twoDevices();
    ben.logic.joinFromOffer('o=!!!');
    expect(ben.shown()?.screen).toBe('shell');
    ana.logic.inviteSomeone();
    await world.settle();
    const other = await anasSession(new FakeWorld());
    other.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    expect(other.shown()?.screen).toBe('session');
  });

  it("does not open the camera view from a session's screen", async () => {
    const { ana } = await twoDevices();
    ana.logic.readACode();
    expect(ana.shown()?.screen).toBe('session');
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
