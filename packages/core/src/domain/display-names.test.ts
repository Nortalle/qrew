import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { DisplayNames } from './display-names.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';

function member(id: number, name: string): Participant {
  const displayName = DisplayName.of(name);
  if (displayName === undefined) throw new Error(`expected a valid name: ${name}`);
  return new Participant(new ParticipantId(new Uint8Array(16).fill(id)), displayName, 'connected');
}

describe('DisplayNames.defaultDisplayName', () => {
  it('I-03: names a creator who chose no name "Participant 1"', () => {
    expect(DisplayNames.defaultDisplayName([])).toEqual(DisplayName.of('Participant 1'));
  });

  it("SC-05: takes the lowest number that no member's name has", () => {
    const members = [member(1, 'Participant 1'), member(2, 'Ana'), member(3, 'Participant 3')];
    expect(DisplayNames.defaultDisplayName(members)).toEqual(DisplayName.of('Participant 2'));
  });
});
