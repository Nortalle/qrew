import { describe, expect, it } from 'vitest';
import { decodeUtf8, encodeUtf8 } from './utf8.ts';

describe('UTF-8', () => {
  it.each([
    ['', []],
    ['Ana', [0x41, 0x6e, 0x61]],
    ['é', [0xc3, 0xa9]],
    ['€', [0xe2, 0x82, 0xac]],
    ['中', [0xe4, 0xb8, 0xad]],
    ['😀', [0xf0, 0x9f, 0x98, 0x80]],
    [
      '\u0000\u007f\u0080\u07ff\u0800\uffff',
      [0x00, 0x7f, 0xc2, 0x80, 0xdf, 0xbf, 0xe0, 0xa0, 0x80, 0xef, 0xbf, 0xbf],
    ],
  ])('encodes %j as its UTF-8 bytes, and decodes them back', (text, bytes) => {
    expect(Array.from(encodeUtf8(text))).toEqual(bytes);
    expect(decodeUtf8(Uint8Array.from(bytes))).toBe(text);
  });

  it('encodes a lone surrogate as U+FFFD, as TextEncoder does', () => {
    expect(Array.from(encodeUtf8('\ud800'))).toEqual([0xef, 0xbf, 0xbd]);
  });

  it.each([
    ['a continuation byte first', [0x80]],
    ['a lead byte without its continuation', [0xc3]],
    ['a lead byte followed by an ASCII byte', [0xe2, 0x41, 0x41]],
    ['an overlong encoding', [0xc0, 0xaf]],
    ['an overlong three-byte encoding', [0xe0, 0x80, 0xaf]],
    ['an overlong four-byte encoding', [0xf0, 0x80, 0x80, 0xaf]],
    ['an encoded surrogate', [0xed, 0xa0, 0x80]],
    ['a code point above U+10FFFF', [0xf4, 0x90, 0x80, 0x80]],
    ['a byte that never appears in UTF-8', [0xff]],
  ])('refuses %s', (_, bytes) => {
    expect(decodeUtf8(Uint8Array.from(bytes))).toBeUndefined();
  });
});
