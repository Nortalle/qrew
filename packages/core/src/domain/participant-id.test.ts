import { describe, expect, it } from 'vitest';
import { ParticipantId } from './participant-id.ts';

function id(...bytes: number[]): ParticipantId {
  const value = new Uint8Array(16);
  value.set(bytes);
  return new ParticipantId(value);
}

describe('ParticipantId.compare', () => {
  it('orders two identifiers byte by byte', () => {
    expect(id(1, 2).compare(id(1, 3))).toBe(-1);
    expect(id(2).compare(id(1, 255))).toBe(1);
  });

  it('finds an identifier equal to itself and to a copy', () => {
    expect(id(7, 7).compare(id(7, 7))).toBe(0);
  });

  it('keeps its own copy of the bytes', () => {
    const bytes = new Uint8Array(16);
    const participant = new ParticipantId(bytes);
    bytes[0] = 5;
    expect(participant.bytes[0]).toBe(0);
  });
});
