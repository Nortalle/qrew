import { describe, expect, it } from 'vitest';
import { isAmong, ParticipantId, ParticipantMap, ParticipantSet } from './participant-id.ts';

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

describe('ParticipantId.equals and key', () => {
  it('equals a copy and no other identifier, and shares its key only with an equal one', () => {
    expect(id(7, 7).equals(id(7, 7))).toBe(true);
    expect(id(7, 7).equals(id(7, 8))).toBe(false);
    expect(id(7, 7).key).toBe(id(7, 7).key);
    expect(id(7, 7).key).not.toBe(id(7, 8).key);
    expect(id(255).key).toBe(`ff${'00'.repeat(15)}`);
  });

  it('isAmong finds an equal identifier in a list', () => {
    expect(isAmong([id(1), id(2)], id(2))).toBe(true);
    expect(isAmong([id(1), id(2)], id(3))).toBe(false);
    expect(isAmong([], id(1))).toBe(false);
  });
});

describe('ParticipantSet', () => {
  it('holds equal identifiers once, and deletes and clears them', () => {
    const set = new ParticipantSet([id(1), id(1), id(2)]);
    expect(set.size).toBe(2);
    expect(set.has(id(1))).toBe(true);
    expect(set.delete(id(1))).toBe(true);
    expect(set.has(id(1))).toBe(false);
    expect([...set].map((one) => one.bytes[0])).toEqual([2]);
    set.clear();
    expect(set.size).toBe(0);
  });
});

describe('ParticipantMap', () => {
  it('keys its values by equal identifiers, and gives them back with their identifiers', () => {
    const map = new ParticipantMap<string>();
    map.set(id(1), 'one').set(id(2), 'two').set(id(1), 'uno');
    expect(map.size).toBe(2);
    expect(map.get(id(1))).toBe('uno');
    expect(map.has(id(3))).toBe(false);
    expect([...map.values()]).toEqual(['uno', 'two']);
    expect([...map.keys()].map((one) => one.bytes[0])).toEqual([1, 2]);
    expect(map.delete(id(2))).toBe(true);
    expect([...map].map(([one, value]) => [one.bytes[0], value])).toEqual([[1, 'uno']]);
    map.clear();
    expect(map.get(id(1))).toBeUndefined();
  });
});
