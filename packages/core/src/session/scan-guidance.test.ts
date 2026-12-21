import { describe, expect, it } from 'vitest';
import type { Frame } from '../ports/camera.ts';
import { FakeClock } from '../testing/fake-clock.ts';
import { FakeFeedback } from '../testing/fake-feedback.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { deviceIn, listApp, sessionOf } from '../testing/test-device.ts';
import { ScanGuidance } from './scan-guidance.ts';

const NO_CODE: Frame = { kind: 'noCode' };
const IN_VIEW: Frame = { kind: 'codeInViewNotRead' };
const READ: Frame = { kind: 'codeRead', text: 'AgIB' };
// DR-05's values, written out so that a change of the code's constants fails here.
const TWO_SECONDS = 2000;
const HALF_A_SECOND = 500;

function guidance(vibrates = true) {
  const clock = new FakeClock();
  const feedback = new FakeFeedback(vibrates);
  return { clock, feedback, guidance: new ScanGuidance(feedback, clock) };
}

describe('SC-36, DR-05: ScanGuidance', () => {
  it('gives the message of the first frame at once', () => {
    expect(guidance().guidance.frame(NO_CODE, true)).toBe('noCodeInView');
  });

  it('gives a new message at most every 2 seconds', () => {
    const { clock, guidance: scan } = guidance();
    expect(scan.frame(NO_CODE, true)).toBe('noCodeInView');
    clock.advance(TWO_SECONDS - 1);
    expect(scan.frame(IN_VIEW, true)).toBeUndefined();
    clock.advance(1);
    expect(scan.frame(IN_VIEW, true)).toBe('codeInViewHoldStill');
  });

  it('does not repeat the message shown', () => {
    const { clock, guidance: scan } = guidance();
    scan.frame(NO_CODE, true);
    clock.advance(10 * TWO_SECONDS);
    expect(scan.frame(NO_CODE, true)).toBeUndefined();
  });

  it('tells at once that the code was read, whatever the time since the last message', () => {
    const { guidance: scan } = guidance();
    scan.frame(IN_VIEW, true);
    expect(scan.frame(READ, true)).toBe('codeRead');
  });

  it('gives the first message again for a new scan', () => {
    const { guidance: scan } = guidance();
    scan.frame(NO_CODE, true);
    scan.restart();
    expect(scan.frame(NO_CODE, true)).toBe('noCodeInView');
  });

  it('gives a tone while a code is in view, at most every half second', () => {
    const { clock, feedback, guidance: scan } = guidance();
    scan.frame(NO_CODE, true);
    scan.frame(IN_VIEW, true);
    clock.advance(HALF_A_SECOND - 1);
    scan.frame(IN_VIEW, true);
    expect(feedback.given).toEqual(['tone codeInView']);
    clock.advance(1);
    scan.frame(IN_VIEW, true);
    expect(feedback.given).toEqual(['tone codeInView', 'tone codeInView']);
  });

  it('gives a tone and a vibration when the code is read', () => {
    const { feedback, guidance: scan } = guidance();
    scan.frame(READ, true);
    expect(feedback.given).toEqual(['tone codeRead', 'vibrate codeRead']);
  });

  it('gives no vibration where the device cannot vibrate', () => {
    const { feedback, guidance: scan } = guidance(false);
    scan.frame(READ, true);
    expect(feedback.given).toEqual(['tone codeRead']);
  });

  it('gives neither tone nor vibration once sound and vibration are switched off, but still its messages', () => {
    const { feedback, guidance: scan } = guidance();
    expect(scan.frame(IN_VIEW, false)).toBe('codeInViewHoldStill');
    expect(scan.frame(READ, false)).toBe('codeRead');
    expect(feedback.given).toEqual([]);
  });
});

/** Ben's camera view reads codes, Ana's offer shown. */
async function scanning() {
  const world = new FakeWorld();
  const ana = await sessionOf(deviceIn(world, 'Ana', 1, [listApp]), 'Ana');
  ana.logic.inviteSomeone();
  await world.settle();
  const ben = deviceIn(world, 'Ben', 2, [listApp]);
  ben.logic.readACode();
  await world.settle();
  const offer = ana.shown()?.code ?? '';
  const read = async (text: string) => {
    ben.camera.play([{ kind: 'codeRead', text }]);
    await world.settle();
  };
  return { world, ben, offer, read };
}

describe('DR-05: SessionLogic, the codes that the camera view does not take', () => {
  it.each([
    ['digits', '1234567890'],
    ['a word', 'hello'],
    ['a short token', 'AgIB'],
  ])('ignores %s as no code, and keeps reading', async (_, text) => {
    const { ben, read } = await scanning();
    await read(text);
    expect(ben.shown()?.screen).toBe('scanning');
    expect(ben.camera.isRunning).toBe(true);
  });

  it('takes an offer only with its #o= mark', async () => {
    const { ben, offer, read } = await scanning();
    await read(offer.slice(offer.indexOf('#o=') + 3));
    expect(ben.shown()?.screen).toBe('scanning');
    await read(offer);
    expect(ben.shown()?.screen).toBe('displayName');
  });
});

describe('SC-36, DR-05: SessionLogic, the guidance for a code that the handshake ignores', () => {
  it('gives no "Code read.", no tone and no vibration, and counts it as no code in view', async () => {
    const { world, ben, offer, read } = await scanning();
    ben.camera.play([{ kind: 'codeInViewNotRead' }]);
    await world.settle();
    expect(ben.shown()?.scanGuidance).toBe('codeInViewHoldStill');
    await world.pass(2000);
    const given = ben.feedback.given.length;
    // A foreign code, then the newcomer's own kind of code, an answer, where an offer is awaited.
    await read('hello');
    expect(ben.shown()?.scanGuidance).toBe('noCodeInView');
    await read(offer.slice(offer.indexOf('#o=') + 3));
    expect(ben.shown()?.scanGuidance).toBe('noCodeInView');
    expect(ben.feedback.given.slice(given)).toEqual([]);
    await read(offer);
    expect(ben.shown()).toMatchObject({ screen: 'displayName', scanGuidance: 'codeRead' });
    expect(ben.feedback.given.slice(given)).toEqual(['tone codeRead', 'vibrate codeRead']);
  });
});
