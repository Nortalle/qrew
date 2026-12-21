import { describe, expect, it } from 'vitest';
import type { Frame } from '../ports/camera.ts';
import { FakeClock } from '../testing/fake-clock.ts';
import { FakeFeedback } from '../testing/fake-feedback.ts';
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
