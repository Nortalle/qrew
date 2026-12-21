import { describe, expect, it } from 'vitest';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import { DisplayName } from './display-name.ts';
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
};

/** Ana's session, once Ben is admitted, and Ben's replica of it. */
function bensReplica(): { leader: Session; replica: Replica } {
  const name = (text: string) => DisplayName.of(text) ?? fail('a name');
  const created = Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(1, 8),
    new Participant(ana, name('Ana'), 'connected'),
    app,
  ).session;
  const admitted = created.admit(ben, name('Ben'), false, app);
  if (typeof admitted === 'string') return fail('an admission');
  return { leader: admitted.session, replica: Replica.welcome(ben, admitted.session) };
}

function numbered(session: Session, proposer: ParticipantId, counter: number) {
  const result = session.number({ proposer, counter, payload: counter }, app);
  return typeof result === 'string' ? fail(`a numbered action, not ${result}`) : result;
}

describe('Replica, proposals', () => {
  it('DR-03: proposes under its next counter, one more for each proposal', () => {
    const { replica } = bensReplica();
    expect(replica.nextCounter).toBe(1);
    expect(replica.pending).toBeUndefined();
    const proposed = replica.propose('first');
    expect(proposed.pending).toEqual({ proposer: ben, counter: 1, payload: 'first' });
    expect(proposed.nextCounter).toBe(2);
    expect(proposed.session).toBe(replica.session);
  });

  it('DR-03: keeps its proposal until the entry that numbers it, then forgets it', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica.propose(1);
    // Another proposer's action leaves Ben's proposal pending.
    const anas = numbered(leader, ana, 1);
    const afterAnas = proposed.record(anas);
    expect(afterAnas.pending).toEqual(proposed.pending);
    expect(afterAnas.session).toBe(anas.session);
    // So does a newcomer's entry.
    const chloe = new ParticipantId(new Uint8Array(16).fill(3));
    const joined = anas.session.admit(chloe, undefined, false, app);
    if (typeof joined === 'string') fail('an admission');
    const afterChloe = afterAnas.record(joined);
    expect(afterChloe.pending).toEqual(proposed.pending);
    const bens = numbered(joined.session, ben, 1);
    expect(afterChloe.record(bens).pending).toBeUndefined();
    expect(afterChloe.record(bens).nextCounter).toBe(2);
    // Nothing pending, nothing to forget.
    expect(replica.record(anas).pending).toBeUndefined();
  });

  it('DR-03: keeps its proposal through an entry that numbers an older action of its own', () => {
    const { leader, replica } = bensReplica();
    const proposed = replica
      .propose(1)
      .record(numbered(leader, ben, 1))
      .propose(2);
    const older = numbered(leader, ben, 1);
    expect(proposed.record(older).pending).toEqual({ proposer: ben, counter: 2, payload: 2 });
  });

  it('SC-18: forgets its proposal when the leader refuses it, and tells it', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('refused');
    const refused = proposed.refused(1, 'rules');
    expect(refused.session).toBe(proposed.session);
    expect(refused.events).toHaveLength(1);
    expect(refused.events[0]).toMatchObject({ kind: 'actionRefused', reason: 'rules' });
    expect(refused.events[0]?.participant.compare(ben)).toBe(0);
    expect(proposed.record(refused).pending).toBeUndefined();
  });

  it('SC-18: keeps its proposal when the refusal names another counter', () => {
    const { replica } = bensReplica();
    const proposed = replica.propose('second');
    const stale = proposed.refused(7, 'rules');
    expect(stale.events).toEqual([]);
    expect(proposed.record(stale).pending).toEqual(proposed.pending);
    expect(replica.refused(1, 'rules').events).toEqual([]);
  });
});
