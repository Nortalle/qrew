import { describe, expect, it } from 'vitest';
import { SeededRandom } from './seeded-random.ts';

describe('SeededRandom', () => {
  it('gives the same bytes for the same seed, and others for another seed', () => {
    expect(new SeededRandom(1).bytes(16)).toEqual(new SeededRandom(1).bytes(16));
    expect(new SeededRandom(1).bytes(16)).not.toEqual(new SeededRandom(2).bytes(16));
  });

  it('gives the number of bytes asked', () => {
    expect(new SeededRandom(1).bytes(5)).toHaveLength(5);
  });
});
