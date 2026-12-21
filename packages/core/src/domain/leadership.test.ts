import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { Leadership } from './leadership.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';

function member(byte: number, name: string): Participant {
  const displayName = DisplayName.of(name);
  if (displayName === undefined) throw new Error('expected a display name');
  return new Participant(
    new ParticipantId(new Uint8Array(16).fill(byte)),
    displayName,
    'connected',
  );
}

describe('Leadership.chooseLeader', () => {
  it("SC-19, SC-21: chooses the present participant with the highest seniority, the first in the members' order", () => {
    // Chloe ranks before Ben here, whatever their identifiers.
    const chloe = member(3, 'Chloe');
    const ben = member(2, 'Ben');
    expect(Leadership.chooseLeader([chloe, ben]).compare(chloe.id)).toBe(0);
    expect(Leadership.chooseLeader([ben]).compare(ben.id)).toBe(0);
  });
});
