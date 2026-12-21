import { describe, expect, it } from 'vitest';
import { Branches } from './branches.ts';
import { EntryEpoch } from './entry-epoch.ts';
import type { EpochStart } from './entry.ts';
import { Epoch } from './epoch.ts';
import type { GroupSummary } from './group-summary.ts';
import { ParticipantId } from './participant-id.ts';

const id = (fill: number) => new ParticipantId(new Uint8Array(16).fill(fill));
const [ana, ben, chloe] = [id(1), id(2), id(3)];
const epoch = (number: number) => Epoch.of(number) ?? Epoch.FIRST;
const start = (number: number, leader: ParticipantId, from: number): EpochStart => ({
  entryEpoch: new EntryEpoch(epoch(number), leader),
  from,
});

function summary(size: number, number: number, leader: ParticipantId): GroupSummary {
  return {
    size,
    epoch: epoch(number),
    leader,
    lastSequence: 0,
    history: [],
    left: [],
  };
}

describe('SC-28, DR-15: Branches.chooseKeptBranch', () => {
  it('keeps the group with more participants, whatever its epoch and leader', () => {
    const larger = summary(3, 2, chloe);
    const smaller = summary(2, 5, ana);
    expect(Branches.chooseKeptBranch(larger, smaller)).toBe(larger);
    expect(Branches.chooseKeptBranch(smaller, larger)).toBe(larger);
  });

  it('keeps the higher epoch on a tie of participants', () => {
    const later = summary(2, 4, chloe);
    const earlier = summary(2, 3, ana);
    expect(Branches.chooseKeptBranch(later, earlier)).toBe(later);
    expect(Branches.chooseKeptBranch(earlier, later)).toBe(later);
  });

  it('keeps the leader with the smaller identifier on a further tie', () => {
    const anas = summary(2, 3, ana);
    const bens = summary(2, 3, ben);
    expect(Branches.chooseKeptBranch(anas, bens)).toBe(anas);
    expect(Branches.chooseKeptBranch(bens, anas)).toBe(anas);
  });
});

describe('SC-28, DR-15: Branches.forkPoint', () => {
  const shared = [start(1, ana, 1), start(2, ben, 4)];

  it('is the number before the first entry epoch that the two histories do not share', () => {
    expect(Branches.forkPoint([...shared, start(3, ben, 9)], [...shared, start(3, chloe, 7)])).toBe(
      6,
    );
    expect(Branches.forkPoint([...shared, start(3, chloe, 7)], [...shared])).toBe(6);
  });

  it('stops before an entry epoch whose number the two histories give different leaders', () => {
    const bens = [start(1, ana, 1), start(2, ben, 4)];
    const chloes = [start(1, ana, 1), start(2, chloe, 5)];
    expect(Branches.forkPoint(bens, chloes)).toBe(3);
    expect(Branches.forkPoint(chloes, bens)).toBe(3);
  });

  it('is 0 when the histories share no entry epoch, and unbounded when they end in the same one', () => {
    expect(Branches.forkPoint([start(2, ben, 1)], [start(2, chloe, 1)])).toBe(0);
    expect(Branches.forkPoint([], shared)).toBe(0);
    expect(Branches.forkPoint(shared, shared)).toBe(Number.POSITIVE_INFINITY);
  });
});
