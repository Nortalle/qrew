import { afterEach, describe, expect, it, vi } from 'vitest';
import { CryptoRandom } from './crypto-random.ts';

describe('CryptoRandom', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives the bytes asked, drawn by crypto.getRandomValues', () => {
    const draw = vi.spyOn(crypto, 'getRandomValues');
    const bytes = new CryptoRandom().bytes(16);
    expect(bytes).toHaveLength(16);
    expect(draw).toHaveBeenCalledOnce();
    expect(draw.mock.results[0]?.value).toBe(bytes);
  });
});
