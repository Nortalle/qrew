import { describe, expect, it } from 'vitest';
import { Branches } from './branches.ts';
import { DisplayName } from './display-name.ts';
import { EntryEpoch } from './entry-epoch.ts';
import type { EpochStart } from './entry.ts';
import { Epoch } from './epoch.ts';
import type { GroupSummary } from './group-summary.ts';
import { LogPoint } from './log-point.ts';
import { ParticipantId } from './participant-id.ts';
import { MAX_HISTORY } from './session.ts';

const id = (fill: number) => new ParticipantId(new Uint8Array(16).fill(fill));
const [ana, ben, chloe] = [id(1), id(2), id(3)];
const epoch = (number: number) => Epoch.of(number) ?? Epoch.FIRST;
const start = (number: number, leader: ParticipantId, from: number): EpochStart => ({
  entryEpoch: new EntryEpoch(epoch(number), leader),
  from,
});

const NAME = DisplayName.of('Participant 1');
if (NAME === undefined) throw new Error('expected a display name');
const member = (participant: ParticipantId) => ({
  participant,
  displayName: NAME,
  realAddress: false,
});

function summary(
  size: number,
  number: number,
  leader: ParticipantId,
  lastAction?: LogPoint,
): GroupSummary {
  return {
    members: [leader, ana, ben, chloe, id(4), id(5), id(6), id(7)]
      .filter((one, at, all) => all.findIndex((other) => other.equals(one)) === at)
      .slice(0, size)
      .map(member),
    epoch: epoch(number),
    leader,
    lastSequence: 0,
    history: [],
    ...(lastAction === undefined ? {} : { lastAction }),
    left: [],
  };
}

const action = (n: number, number: number, leader: ParticipantId) =>
  new LogPoint(n, new EntryEpoch(epoch(number), leader));

describe('SC-28, DR-15: Branches.chooseKeptBranch', () => {
  it('keeps the group with more participants, counting its `members`, whatever its epoch and leader', () => {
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

  it('keeps the later last action on a tie of participants, before the higher epoch: by epoch number, then sequence number, none last', () => {
    const laterEpoch = summary(1, 2, ana, action(5, 2, ana));
    const earlierEpoch = summary(1, 3, ben, action(9, 1, ana));
    expect(Branches.chooseKeptBranch(laterEpoch, earlierEpoch)).toBe(laterEpoch);
    expect(Branches.chooseKeptBranch(earlierEpoch, laterEpoch)).toBe(laterEpoch);
    const further = summary(1, 2, ben, action(6, 2, ana));
    expect(Branches.chooseKeptBranch(laterEpoch, further)).toBe(further);
    expect(Branches.chooseKeptBranch(further, laterEpoch)).toBe(further);
    const none = summary(1, 4, chloe);
    expect(Branches.chooseKeptBranch(none, laterEpoch)).toBe(laterEpoch);
    expect(Branches.chooseKeptBranch(laterEpoch, none)).toBe(laterEpoch);
  });

  it('SC-25: a group of one that reloaded, in a higher epoch with no action, does not discard the actions that the device that stayed numbered since the fork', () => {
    const stayed = summary(1, 1, ana, action(7, 1, ana));
    const reloaded = summary(1, 2, ben);
    expect(Branches.chooseKeptBranch(reloaded, stayed)).toBe(stayed);
    expect(Branches.chooseKeptBranch(stayed, reloaded)).toBe(stayed);
  });

  it("two summaries of one epoch and leader, which a reload's own epoch avoids, give the same branch whatever their order", () => {
    const one = summary(1, 2, ben, action(3, 2, ben));
    const other = summary(1, 2, ben, action(3, 2, ben));
    expect(Branches.chooseKeptBranch(one, other)).toBe(one);
    expect(Branches.chooseKeptBranch(other, one)).toBe(other);
    // Same last action number with another leader at one epoch number: the epoch, then the leader decide.
    const anas = summary(1, 2, ana, action(3, 2, ana));
    expect(Branches.chooseKeptBranch(one, anas)).toBe(anas);
    expect(Branches.chooseKeptBranch(anas, one)).toBe(anas);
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
    const fork = Branches.forkPoint(
      [...shared, start(3, ben, 9)],
      12,
      [...shared, start(3, chloe, 7)],
      8,
    );
    expect(fork).toBe(6);
    expect(Branches.forkPoint([...shared, start(3, chloe, 7)], 8, [...shared], 6)).toBe(6);
  });

  it('stops before an entry epoch whose number the two histories give different leaders', () => {
    const bens = [start(1, ana, 1), start(2, ben, 4)];
    const chloes = [start(1, ana, 1), start(2, chloe, 5)];
    expect(Branches.forkPoint(bens, 6, chloes, 7)).toBe(3);
    expect(Branches.forkPoint(chloes, 7, bens, 6)).toBe(3);
  });

  it('is 0 when the histories share no entry epoch', () => {
    expect(Branches.forkPoint([start(2, ben, 1)], 3, [start(2, chloe, 1)], 2)).toBe(0);
    expect(Branches.forkPoint([], 0, shared, 5)).toBe(0);
  });

  it("is the shorter log's last when both end in the same entry epoch, and never beyond either last", () => {
    expect(Branches.forkPoint(shared, 9, shared, 7)).toBe(7);
    expect(Branches.forkPoint(shared, 5, shared, 7)).toBe(5);
    expect(Branches.forkPoint([...shared, start(3, chloe, 7)], 8, [...shared], 5)).toBe(5);
  });
});

/** The summary of a group of these members in that order, led by the first, in that epoch, naming that partner. */
function group(
  members: readonly ParticipantId[],
  number: number,
  to?: ParticipantId,
): GroupSummary {
  const [leader] = members;
  if (leader === undefined) throw new Error('expected a leader');
  return {
    members: members.map(member),
    epoch: epoch(number),
    leader,
    ...(to === undefined ? {} : { to }),
    lastSequence: 0,
    history: [],
    left: [],
  };
}

describe('SC-28: Branches.partner', () => {
  const dan = id(4);
  const anasNamingNone = group([ana, ben], 2);
  const anasNamingChloe = group([ana, ben], 2, chloe);
  const chloesNamingAna = group([chloe], 3, ana);
  const chloesNamingNone = group([chloe], 3);
  const chloesNamingDan = group([chloe], 3, dan);
  const dansNamingAna = group([dan], 4, ana);
  it.each([
    [
      'one that names its leader, its own naming none',
      anasNamingNone,
      [anasNamingNone, chloesNamingAna],
      chloesNamingAna,
    ],
    [
      'none when no other names its leader, its own naming none',
      anasNamingNone,
      [anasNamingNone, chloesNamingNone],
      undefined,
    ],
    [
      'the partner it names, which names it',
      anasNamingChloe,
      [dansNamingAna, chloesNamingAna, anasNamingChloe],
      chloesNamingAna,
    ],
    [
      'the partner it names, which names none',
      anasNamingChloe,
      [chloesNamingNone, anasNamingChloe],
      chloesNamingNone,
    ],
    [
      'none when the partner it names names another',
      anasNamingChloe,
      [chloesNamingDan, dansNamingAna],
      undefined,
    ],
    [
      'the first of two that name its leader',
      anasNamingNone,
      [chloesNamingAna, dansNamingAna, anasNamingNone],
      chloesNamingAna,
    ],
    ['none from its own summary alone', anasNamingNone, [anasNamingNone], undefined],
  ])('pairs %s', (_, own, summaries, paired) => {
    expect(Branches.partner(own, summaries)).toBe(paired);
  });
});

describe('SC-28: Branches.decide', () => {
  const [dan, eve] = [id(4), id(5)];
  // Ana's group of three is kept over Dan's group of two.
  const anas = group([ana, ben, chloe], 2, dan);
  const dans = group([dan, eve], 4, ana);
  it.each([
    ['its own leader, the kept one', ana, anas, dans, { kind: 'keepOwnBranch' }],
    [
      'a follower of the kept leader',
      ben,
      anas,
      dans,
      { kind: 'followKeptOwnLeader', outsiders: [dan, eve] },
    ],
    [
      'a follower of the leader decided against',
      eve,
      dans,
      anas,
      { kind: 'decidedAgainst', keptLeader: ana },
    ],
    ['in neither summary', id(6), dans, anas, { kind: 'leadAlone' }],
    ['the leader decided against', dan, dans, anas, { kind: 'decidedAgainst', keptLeader: ana }],
    [
      'one absent from its own summary, listed in the kept one',
      chloe,
      dans,
      anas,
      { kind: 'inBoth', keptLeader: ana },
    ],
    [
      'one absent from its own summary, which is kept, listed in the other',
      eve,
      anas,
      dans,
      { kind: 'followKeptOwnLeader', outsiders: [dan, eve] },
    ],
  ])('decides for %s, above the higher epoch of the two', (_, self, own, other, outcome) => {
    expect(Branches.decide(own, other, self)).toEqual({ above: epoch(4), ...outcome });
  });

  it('decides in both summaries for a member that the kept summary also lists', () => {
    const both = group([dan, eve, chloe], 4, ana);
    const kept = group([ana, ben, chloe, id(6)], 3, dan);
    expect(Branches.decide(both, kept, chloe)).toEqual({
      kind: 'inBoth',
      above: epoch(4),
      keptLeader: ana,
    });
  });

  it('lists as outsiders only the members of the other summary that its own does not list', () => {
    const own = group([ana, ben, chloe], 2, dan);
    const other = group([dan, chloe], 5, ana);
    expect(Branches.decide(own, other, ben)).toEqual({
      kind: 'followKeptOwnLeader',
      above: epoch(5),
      outsiders: [dan],
    });
  });
});

describe('Branches.forkPoint on histories that keep their latest starts (P-FORK-04)', () => {
  const bens = [start(1, ana, 1), start(2, ben, 4), start(3, ben, 9), start(4, ben, 12)];
  const chloes = [start(1, ana, 1), start(2, ben, 4), start(3, chloe, 7)];

  it('SC-28, DR-15: finds the fork where both cover it, the same as on whole histories, whatever start each was cut at', () => {
    expect(Branches.forkPoint(bens, 14, chloes, 8)).toBe(6);
    expect(Branches.forkPoint(bens.slice(1), 14, chloes, 8)).toBe(6);
    expect(Branches.forkPoint(bens, 14, chloes.slice(1), 8)).toBe(6);
    expect(Branches.forkPoint(chloes.slice(1), 8, bens.slice(1), 14)).toBe(6);
    expect(Branches.forkPoint(bens.slice(1), 14, bens.slice(2), 12)).toBe(12);
  });

  it('SC-28, DR-15: is 0 when no number that both cover has the same entry epoch', () => {
    expect(Branches.forkPoint(bens.slice(2), 14, chloes, 8)).toBe(0);
    expect(Branches.forkPoint(chloes, 8, bens.slice(2), 14)).toBe(0);
    expect(Branches.forkPoint(bens.slice(3), 14, bens.slice(0, 2), 6)).toBe(0);
  });

  it('SC-28, DR-15: is 0 when both histories are cut and share no start, and 1 when they part after the first entry', () => {
    expect(Branches.forkPoint(bens.slice(3), 14, chloes.slice(2), 8)).toBe(0);
    expect(
      Branches.forkPoint(
        [start(1, ana, 1), start(2, ben, 2)],
        3,
        [start(1, ana, 1), start(2, chloe, 2)],
        4,
      ),
    ).toBe(1);
  });
});

/** A history as a Session keeps it: its latest `MAX_HISTORY` starts (L2). */
const kept = (history: readonly EpochStart[]) => history.slice(-MAX_HISTORY);

describe('Branches.forkPoint after a leader that adopted a merge Snapshot (L2, P-FORK-04)', () => {
  // Ana leads Chloe and Dan in epoch 1; Dan's phone locks after entry 10, the fork.
  const dans = [start(1, ana, 1)];
  // Ana numbers 11 to 15; Chloe reloads, leads epoch 2 alone, and comes back through Ana's
  // merge of epoch 3 from 16, adopting its Snapshot; Ana locks and Chloe leads epoch 4 from 20.
  const chloes = [start(1, ana, 1), start(3, ana, 16), start(4, chloe, 20)];

  it("SC-28, DR-15: three phones, Dan's locked at the fork, Chloe's history through her merge `Snapshot` and her own epoch: the fork point when Dan returns is the exact fork, entry 10, on histories that keep their latest `MAX_HISTORY` starts", () => {
    expect(Branches.forkPoint(kept(chloes), 25, kept(dans), 10)).toBe(10);
    expect(Branches.forkPoint(kept(dans), 10, kept(chloes), 25)).toBe(10);
    // A history cut at the merge's base, as before L2, lost the fork: 0.
    expect(Branches.forkPoint(chloes.slice(1), 25, dans, 10)).toBe(0);
  });

  it("SC-28, DR-15: the fork point falls back to 0 only once Chloe's branch started `MAX_HISTORY` entry epochs since the fork", () => {
    const since = (count: number) =>
      Array.from({ length: count }, (_, k) => start(k + 2, chloe, 11 + k));
    const almost = kept([start(1, ana, 1), ...since(MAX_HISTORY - 1)]);
    expect(almost).toHaveLength(MAX_HISTORY);
    expect(Branches.forkPoint(almost, 10 + MAX_HISTORY, dans, 10)).toBe(10);
    const past = kept([start(1, ana, 1), ...since(MAX_HISTORY)]);
    expect(Branches.forkPoint(past, 11 + MAX_HISTORY, dans, 10)).toBe(0);
  });
});
