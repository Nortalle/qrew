import { describe, expect, it } from 'vitest';
import { Epoch } from './epoch.ts';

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
});
