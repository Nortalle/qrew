import { describe, expect, it } from 'vitest';
import { fromBase64Url, toBase64Url } from './base64url.ts';

const bytes = (...values: number[]) => Uint8Array.from(values);

describe('base64url', () => {
  it('writes the RFC 4648 test vectors without padding', () => {
    const text = (value: string) => toBase64Url(Uint8Array.from(value, (c) => c.charCodeAt(0)));
    expect(['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar'].map(text)).toEqual([
      '',
      'Zg',
      'Zm8',
      'Zm9v',
      'Zm9vYg',
      'Zm9vYmE',
      'Zm9vYmFy',
    ]);
  });

  it('uses the URL-safe digits', () => {
    expect(toBase64Url(bytes(0xfb, 0xff))).toBe('-_8');
  });

  it('writes a 16-byte identifier in 22 characters', () => {
    expect(toBase64Url(new Uint8Array(16).fill(255))).toHaveLength(22);
  });

  it('reads back what it writes', () => {
    const all = Uint8Array.from({ length: 256 }, (_, value) => value);
    for (let length = 0; length <= 5; length += 1) {
      expect(fromBase64Url(toBase64Url(all.subarray(0, length)))).toEqual(all.subarray(0, length));
    }
    expect(fromBase64Url(toBase64Url(all))).toEqual(all);
  });

  it('refuses a text that is not base64url', () => {
    expect(fromBase64Url('Zm9+')).toBeUndefined();
    expect(fromBase64Url('Zm8=')).toBeUndefined();
    expect(fromBase64Url('Zm9vY')).toBeUndefined();
  });
});
