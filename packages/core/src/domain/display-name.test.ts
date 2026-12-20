import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';

describe('SC-04: DisplayName', () => {
  it('keeps a name as typed', () => {
    expect(DisplayName.of('Ana')?.text).toBe('Ana');
  });

  it('trims the spaces around a name', () => {
    expect(DisplayName.of('  Ana  ')?.text).toBe('Ana');
  });

  it('refuses an empty name and a name of spaces only', () => {
    expect(DisplayName.of('')).toBeUndefined();
    expect(DisplayName.of('   ')).toBeUndefined();
  });

  it('accepts at most 32 code points, an emoji counting as one', () => {
    expect(DisplayName.MAX_LENGTH).toBe(32);
    expect(DisplayName.of('a'.repeat(32))?.text).toBe('a'.repeat(32));
    expect(DisplayName.of('🙂'.repeat(32))?.text).toBe('🙂'.repeat(32));
    expect(DisplayName.of('a'.repeat(33))).toBeUndefined();
    expect(DisplayName.of('🙂'.repeat(33))).toBeUndefined();
  });
});
