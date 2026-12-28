import { describe, expect, it } from 'vitest';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import type { Applied, Refusal } from './applied.ts';
import { DisplayName } from './display-name.ts';
import { Epoch } from './epoch.ts';
import { LogPoint } from './log-point.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';
import { Replica } from './replica.ts';
import { Session } from './session.ts';
import { SessionId } from './session-id.ts';

const ana = new ParticipantId(new Uint8Array(16).fill(1));
const ben = new ParticipantId(new Uint8Array(16).fill(2));

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

const app: AppStep = {
  initialState: () => [],
  validate: () => true,
  apply: (state, { payload }) => (Array.isArray(state) ? [...state, payload] : state),
  participantsChanged: (state) => state,
};

const name = (text: string) => DisplayName.of(text) ?? fail('a name');

/** What Session.create takes for Ana's session of the test app, alone. */
function anaAlone(): Parameters<typeof Session.create> {
  return [
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(1, 8),
    new Participant(ana, name('Ana'), 'connected'),
    app,
  ];
}

/** Ana's session, once Ben is admitted, and Ben's replica of it. */
function bensReplica(): { leader: Session; replica: Replica } {
  const created = Session.create(...anaAlone()).session;
  const admitted = created.admit(ben, name('Ben'), false, app);
  if (typeof admitted === 'string') return fail('an admission');
  return { leader: admitted.session, replica: Replica.welcome(ben, admitted.session) };
}

function numbered(session: Session, proposer: ParticipantId, counter: number) {
  const result = session.number({ proposer, counter, payload: counter }, app);
  return typeof result === 'string' ? fail(`a numbered action, not ${result}`) : result;
}

/** The leader's refusal of a counter of the replica, sent in the replica's epoch. */
function refusal(replica: Replica, counter: number, reason: Refusal = 'rules'): Applied {
  const result = replica.refused(counter, reason, replica.session.epoch);
  return typeof result === 'string' ? fail(`a refusal taken, not ${result}`) : result;
}

/** The counters of the proposals that the replica keeps, in order. */
function kept(replica: Replica): number[] {
  return replica.proposals.map(({ counter }) => counter);
}

describe('Replica, proposals', () => {
  it('SC-17, DR-03: proposes under its next counter, one more for each, and keeps them in order', () => {
    const { replica } = bensReplica();
    expect(replica.nextCounter).toBe(1);
    expect(replica.pending).toBeUndefined();
    const proposed = replica.propose('first').propose('second');
    expect(proposed.proposals).toEqual([
      { proposer: ben, counter: 1, payload: 'first' },
      { proposer: ben, counter: 2, payload: 'second' },
    ]);
    expect(proposed.pending).toEqual(proposed.proposals[0]);
    expect(proposed.nextCounter).toBe(3);
    expect(proposed.session).toBe(replica.session);
  });

  it('SC-17, DR-03: keeps its proposals until an entry numbers the pending one, the next one then pending', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica.propose(1).propose(2);
    // Another proposer's action leaves Ben's proposals kept.
    const anas = numbered(leader, ana, 1);
    const afterAnas = proposed.record(anas);
    expect(kept(afterAnas)).toEqual([1, 2]);
    expect(afterAnas.session).toBe(anas.session);
    // So does a newcomer's entry.
    const chloe = new ParticipantId(new Uint8Array(16).fill(3));
    const joined = anas.session.admit(chloe, undefined, false, app);
    if (typeof joined === 'string') fail('an admission');
    const afterChloe = afterAnas.record(joined);
    expect(kept(afterChloe)).toEqual([1, 2]);
    const bens = afterChloe.record(numbered(joined.session, ben, 1));
    expect(kept(bens)).toEqual([2]);
    expect(bens.pending?.counter).toBe(2);
    expect(bens.nextCounter).toBe(3);
    // Nothing kept, nothing to drop.
    expect(kept(replica.record(anas))).toEqual([]);
  });

  it('SC-17, DR-03: drops every kept proposal that its last numbered counter shows numbered', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica.propose(1).propose(2).propose(3);
    // A session in which the leader numbered Ben's first two, as a snapshot gives it.
    const both = numbered(numbered(leader, ben, 1).session, ben, 2);
    expect(kept(proposed.record(both))).toEqual([3]);
    // A session that does not name it, such as one it has left, numbered none of them.
    const without = numbered(Session.create(...anaAlone()).session, ana, 1);
    expect(kept(proposed.record(without))).toEqual([1, 2, 3]);
  });

  it('SC-17, DR-03: keeps its proposals through an entry that numbers an older action of its own', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica
      .propose(1)
      .record(numbered(leader, ben, 1))
      .propose(2);
    const older = numbered(leader, ben, 1);
    expect(proposed.record(older).proposals).toEqual([{ proposer: ben, counter: 2, payload: 2 }]);
  });

  it('SC-18: forgets its proposal when the leader refuses it, and raises actionRefused', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('refused');
    const refused = refusal(proposed, 1);
    expect(refused.session).toBe(proposed.session);
    expect(refused.events).toHaveLength(1);
    expect(refused.events[0]).toMatchObject({ kind: 'actionRefused', reason: 'rules' });
    expect(refused.events[0]?.participant.compare(ben)).toBe(0);
    expect(kept(proposed.record(refused))).toEqual([]);
  });

  it('SC-17, DR-03: once the leader refuses the pending proposal, the next one is pending', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('refused').propose('next');
    const afterRefusal = proposed.record(refusal(proposed, 1));
    expect(afterRefusal.pending).toEqual({ proposer: ben, counter: 2, payload: 'next' });
  });

  it('SC-18: keeps its proposal when the refusal names another counter', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('first').propose('second');
    // A refusal of a kept proposal that is not under way, or of none, refuses nothing.
    for (const counter of [2, 7]) {
      const stale = refusal(proposed, counter);
      expect(stale.events).toEqual([]);
      expect(kept(proposed.record(stale))).toEqual([1, 2]);
    }
    expect(refusal(replica, 1).events).toEqual([]);
  });
});

describe('Replica, while the app is paused', () => {
  it('DR-17: keeps its pending proposal when the leader refuses it with paused while the app is paused, and forgets it with paused before the app starts', () => {
    const pausing = new AppLimits(2, 8);
    const [id, appId, , creator] = anaAlone();
    const notStarted = Session.create(id, appId, pausing, creator, app).session;
    const admitted = notStarted.admit(ben, name('Ben'), false, app);
    if (typeof admitted === 'string') return fail('an admission');
    const alone = admitted.session.disconnect(ana, app).session;
    expect(alone.isPaused()).toBe(true);
    const paused = Replica.welcome(ben, alone).propose('while paused');
    const keptRefusal = refusal(paused, 1, 'paused');
    expect(keptRefusal.events).toEqual([]);
    expect(kept(paused.record(keptRefusal))).toEqual([1]);
    const early = Replica.welcome(ben, notStarted).propose('too early');
    expect(kept(early.record(refusal(early, 1, 'paused')))).toEqual([]);
    return undefined;
  });
});

describe('Replica, with failover', () => {
  it('SC-20: a refusal from an older epoch is dropped', () => {
    const { leader } = bensReplica();
    // Ben follows Chloe's epoch 2 (as startEpoch gives it); Ana's refusal from epoch 1 refuses nothing.
    const chloe = new ParticipantId(new Uint8Array(16).fill(3));
    const following = Replica.welcome(ben, leader.startEpoch(chloe, Epoch.FIRST).session).propose(
      'first',
    );
    expect(following.refused(1, 'rules', Epoch.FIRST)).toBe('olderEpoch');
    expect(kept(following)).toEqual([1]);
  });

  it('SC-25: a refusal from a newer epoch is dropped, the proposal kept pending (P-FILTER-03)', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('first');
    expect(proposed.refused(1, 'rules', proposed.session.epoch.next())).toBe('newerEpoch');
    expect(kept(proposed)).toEqual([1]);
  });

  it('DR-03: a snapshot (adopt) that shows a kept proposal numbered drops it', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica.propose(1).propose(2);
    // The leader numbered Ben's first proposal; its entry did not reach Ben, its snapshot does.
    const snapshot = numbered(leader, ben, 1).session;
    const adopted = proposed.session.adopt(snapshot, snapshot.epoch);
    if (typeof adopted === 'string') throw new Error(`refused: ${adopted}`);
    const after = proposed.record(adopted);
    expect(after.session).toBe(snapshot);
    expect(kept(after)).toEqual([2]);
    expect(after.pending?.counter).toBe(2);
  });

  it("SC-22, DR-03: `adoptAfterResync` gives `actionsLost` only when the log holds an action of this device's own after the fork point, and keeps the proposals as `record` does", () => {
    const { leader, replica } = bensReplica();
    const apply = (to: Replica, entry: Applied['entry']) => {
      const applied = to.session.applyEntry(entry ?? fail('an entry'), leader.epoch, app);
      return typeof applied === 'string'
        ? fail(`an entry applied, not ${applied}`)
        : to.record(applied);
    };
    // Ben's first action numbered at 2, then the leader's log went another way after 1.
    const bens = apply(replica.propose(1).propose(2).propose(3), numbered(leader, ben, 1).entry);
    expect(kept(bens)).toEqual([2, 3]);
    const snapshot = numbered(leader, ben, 2).session;
    const resynced = bens.adoptAfterResync(snapshot, snapshot.epoch, 1);
    if (typeof resynced === 'string') return fail(`a snapshot adopted, not ${resynced}`);
    expect(resynced.events).toEqual([{ kind: 'actionsLost', participant: ben }]);
    expect(resynced.session).toBe(snapshot);
    // Its kept proposals follow the snapshot: 2, numbered there, is dropped.
    expect(kept(bens.record(resynced))).toEqual([3]);
    const before = bens.adoptAfterResync(snapshot, snapshot.epoch, 2);
    expect(typeof before === 'string' ? before : before.events).toEqual([]);
    // Another participant's action replaced: nothing to tell.
    const anas = apply(replica, numbered(leader, ana, 1).entry);
    const others = anas.adoptAfterResync(snapshot, snapshot.epoch, 1);
    expect(typeof others === 'string' ? others : others.events).toEqual([]);
    const later = leader.startEpoch(ana, leader.epoch).session;
    expect(Replica.welcome(ben, later).adoptAfterResync(snapshot, Epoch.FIRST, 1)).toBe(
      'olderEpoch',
    );
    return undefined;
  });
});

/** Ben's replica whose log holds, after the fork point 1, the entry that this command numbers. */
function bensLogWith(
  command: (session: Session) => Applied,
  proposals: readonly number[],
): Replica {
  const { replica } = bensReplica();
  const applied = command(replica.session);
  let proposed = Replica.welcome(ben, applied.session);
  for (const payload of proposals) proposed = proposed.propose(payload);
  return proposed;
}

describe('Replica, after a merge', () => {
  it("SC-28: a merge that discards this device's actions drops every kept proposal and gives `actionsDiscarded`, also when only proposals are kept, if its log holds an action entry after the fork point", () => {
    const { leader } = bensReplica();
    const snapshot = numbered(leader, ana, 2).session;
    const own = bensLogWith((session) => numbered(session, ben, 1), [5, 6]);
    const adopted = own.adoptAfterMerge(snapshot, snapshot.epoch, 1);
    if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
    expect(adopted.applied.events).toEqual([{ kind: 'actionsDiscarded', participant: ben }]);
    expect(adopted.replica.session).toBe(snapshot);
    expect(kept(adopted.replica)).toEqual([]);
    // Another participant's action after the fork point, while Ben keeps a proposal.
    const others = bensLogWith((session) => numbered(session, ana, 1), [5]);
    const withProposal = others.adoptAfterMerge(snapshot, snapshot.epoch, 1);
    if (typeof withProposal === 'string') return fail('a snapshot adopted');
    expect(withProposal.applied.events).toEqual([{ kind: 'actionsDiscarded', participant: ben }]);
    expect(kept(withProposal.replica)).toEqual([]);
    // The same with no proposal kept: nothing of Ben's is discarded.
    const none = bensLogWith((session) => numbered(session, ana, 1), []);
    const silent = none.adoptAfterMerge(snapshot, snapshot.epoch, 1);
    expect(typeof silent === 'string' ? silent : silent.applied.events).toEqual([]);
    const later = leader.startEpoch(ana, leader.epoch).session;
    expect(Replica.welcome(ben, later).adoptAfterMerge(snapshot, Epoch.FIRST, 1)).toBe(
      'olderEpoch',
    );
    return undefined;
  });

  it('SC-24, SC-25: with only membership entries after the fork point, discarded silently, or none, `adoptAfterMerge` keeps the proposals as `adoptAfterResync` does, with no `actionsDiscarded`', () => {
    const { leader } = bensReplica();
    const snapshot = numbered(leader, ben, 1).session;
    const membership = bensLogWith((session) => session.disconnect(ana, app), [1, 2]);
    const adopted = membership.adoptAfterMerge(snapshot, snapshot.epoch, 1);
    if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
    expect(adopted.applied.events).toEqual([]);
    expect(adopted.replica.session).toBe(snapshot);
    // 1, numbered in the snapshot, is dropped; 2 stays.
    expect(kept(adopted.replica)).toEqual([2]);
    const nothing = bensLogWith((session) => ({ session, events: [] }), [1, 2]);
    const same = nothing.adoptAfterMerge(snapshot, snapshot.epoch, 1);
    if (typeof same === 'string') return fail('a snapshot adopted');
    expect(kept(same.replica)).toEqual([2]);
    return undefined;
  });
});

describe('Replica, after a merge, with a log that keeps its latest entries (P-FORK-04, P-DISCARD-05)', () => {
  it('SC-28: `adoptAfterMerge` with a fork point of 0 counts every entry of the log as replaced', () => {
    const { leader } = bensReplica();
    const snapshot = numbered(leader, ana, 2).session;
    const own = bensLogWith((session) => numbered(session, ben, 1), []);
    const adopted = own.adoptAfterMerge(snapshot, snapshot.epoch, 0);
    if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
    expect(adopted.applied.events).toEqual([{ kind: 'actionsDiscarded', participant: ben }]);
    return undefined;
  });

  it('SC-28: a log whose own history starts after the fork loses nothing it did not number after it: membership entries only, at a fork point of 0', () => {
    const { leader } = bensReplica();
    const snapshot = numbered(leader, ana, 2).session;
    const membership = bensLogWith((session) => session.disconnect(ana, app), [1]);
    const adopted = membership.adoptAfterMerge(snapshot, snapshot.epoch, 0);
    if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
    expect(adopted.applied.events).toEqual([]);
    expect(kept(adopted.replica)).toEqual([1]);
    return undefined;
  });

  it.each([
    ['one below the action kept with the base', 4, true],
    ['before the action kept with the base', 3, true],
    ['at the action kept with the base', 5, false],
    ['at the base', 6, false],
  ] as const)(
    'SC-28: a fork point %s: the action kept there counts as a discarded one of its own, %s (P-DISCARD-05)',
    (_case, forkPoint, discarded) => {
      const { leader } = bensReplica();
      let played = leader;
      for (let counter = 1; counter <= 5; counter += 1)
        played = numbered(played, ana, counter).session;
      const { id, appId, limits, epoch, members, last, history, appState } = played;
      const baseLastAction = new LogPoint(5, last.entryEpoch);
      const parts = { id, appId, limits, epoch, leader: ana, members, last, history, appState };
      const restored = Session.restore({ ...parts, baseLastAction });
      const snapshot = numbered(leader, ana, 1).session;
      const adopted = Replica.welcome(ben, restored).adoptAfterMerge(
        snapshot,
        snapshot.epoch,
        forkPoint,
      );
      if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
      expect(adopted.applied.events.length > 0).toBe(discarded);
      return undefined;
    },
  );

  it('SC-28: a fork point before a base that keeps no action counts nothing as discarded, and a proposal kept is kept (P-DISCARD-05)', () => {
    const { leader } = bensReplica();
    const { id, appId, limits, epoch, members, last, history, appState } = leader;
    const parts = { id, appId, limits, epoch, leader: ana, members, last, history, appState };
    const restored = Session.restore(parts);
    expect(restored.baseLastAction).toBeUndefined();
    expect(restored.base.n).toBeGreaterThan(0);
    const snapshot = numbered(leader, ana, 1).session;
    const replica = Replica.welcome(ben, restored).propose(7);
    const adopted = replica.adoptAfterMerge(snapshot, snapshot.epoch, 0);
    if (typeof adopted === 'string') return fail(`a snapshot adopted, not ${adopted}`);
    expect(adopted.applied.events).toEqual([]);
    expect(kept(adopted.replica)).toEqual([1]);
    return undefined;
  });
});
