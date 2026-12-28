import { describe, expect, it } from 'vitest';
import { DisplayName } from './display-name.ts';
import { Epoch } from './epoch.ts';
import { type GroupSummary, lists, sameGroup } from './group-summary.ts';
import { ParticipantId } from './participant-id.ts';

const id = (fill: number) => new ParticipantId(new Uint8Array(16).fill(fill));
const [ana, ben, chloe] = [id(1), id(2), id(3)];
function displayName(): DisplayName {
  const name = DisplayName.of('Participant 1');
  if (name === undefined) throw new Error('expected a display name');
  return name;
}
const NAME = displayName();

function summary(leader: ParticipantId, number: number, lastSequence: number): GroupSummary {
  return {
    members: [leader, ben].map((participant) => ({
      participant,
      displayName: NAME,
      realAddress: false,
    })),
    epoch: Epoch.of(number) ?? Epoch.FIRST,
    leader,
    lastSequence,
    history: [],
    left: [],
  };
}

describe('SC-28: a group summary', () => {
  it('lists its members only', () => {
    const anas = summary(ana, 2, 4);
    expect(lists(anas, ana)).toBe(true);
    expect(lists(anas, ben)).toBe(true);
    expect(lists(anas, chloe)).toBe(false);
  });

  it.each([
    ['the same epoch, leader and last sequence number', summary(ana, 2, 4), true],
    ['another epoch', summary(ana, 3, 4), false],
    ['another leader', summary(chloe, 2, 4), false],
    ['a higher last sequence number', summary(ana, 2, 5), false],
    ['a lower last sequence number', summary(ana, 2, 3), false],
  ])('is the same group as one with %s: %s', (_, other, same) => {
    expect(sameGroup(summary(ana, 2, 4), other)).toBe(same);
  });
});
