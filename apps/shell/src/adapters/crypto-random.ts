import type { Random } from '@qrew/core';

/** Random port over the Web Crypto API. */
export class CryptoRandom implements Random {
  bytes(count: number): Uint8Array {
    return crypto.getRandomValues(new Uint8Array(count));
  }
}
