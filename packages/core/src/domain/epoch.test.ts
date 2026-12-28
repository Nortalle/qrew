import { describe, expect, it } from 'vitest';
import { Epoch } from './epoch.ts';

const epoch = (number: number) => Epoch.of(number) ?? Epoch.FIRST;

describe('Epoch', () => {
  it('is an integer from 1 to 2^31 − 1 (message protocol, Identifiers and values)', () => {
    expect(Epoch.of(1)?.number).toBe(1);
    expect(Epoch.of(2 ** 31 - 1)?.number).toBe(2 ** 31 - 1);
    for (const outside of [0, -1, 2 ** 31, 1.5, Number.NaN])
      expect(Epoch.of(outside)).toBeUndefined();
  });

  it('starts at 1 for the creator (SC-01)', () => {
    expect(Epoch.FIRST.number).toBe(1);
  });

  it('SC-19: is followed by the epoch one higher, which a new leader starts', () => {
    expect(Epoch.FIRST.next().number).toBe(2);
    expect(epoch(7).next().number).toBe(8);
  });

  it('SC-20: is older than an epoch of a higher number only', () => {
    expect(Epoch.FIRST.isOlderThan(epoch(2))).toBe(true);
    expect(epoch(2).isOlderThan(Epoch.FIRST)).toBe(false);
    expect(epoch(2).isOlderThan(epoch(2))).toBe(false);
  });

  it('SC-28: the higher of two epochs is the one of the higher number, the first on a tie', () => {
    expect(Epoch.max(epoch(2), epoch(5)).number).toBe(5);
    expect(Epoch.max(epoch(5), epoch(2)).number).toBe(5);
    const first = epoch(3);
    expect(Epoch.max(first, epoch(3))).toBe(first);
  });
});
