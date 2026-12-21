import { describe, expect, it } from 'vitest';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import { DisplayName } from './display-name.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';
import { Session } from './session.ts';
import { SessionId } from './session-id.ts';

const ana = new Participant(
  new ParticipantId(new Uint8Array(16).fill(1)),
  DisplayName.of('Ana') ?? fail('a valid name'),
  'connected',
);

const app: AppStep = {
  initialState: (members) => ({ members: members.map((member) => member.displayName.text) }),
};

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

describe('SC-01: Session.create', () => {
  const { session, events } = Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(1, 8),
    ana,
    app,
  );

  it('makes its creator the only member and the leader', () => {
    expect(session.members).toEqual([ana]);
    expect(session.leader.compare(ana.id)).toBe(0);
  });

  it('keeps the app and its limits', () => {
    expect(session.appId).toBe('test-app');
    expect(session.limits).toEqual(new AppLimits(1, 8));
  });

  it('starts the app with its creator', () => {
    expect(session.appState).toEqual({ members: ['Ana'] });
    expect(session.started).toBe(true);
  });

  it('tells no domain event', () => {
    expect(events).toEqual([]);
  });
});

describe('SC-02: Session.create below the minimum', () => {
  const { session } = Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(2, 4),
    ana,
    app,
  );

  it('leaves the app not started', () => {
    expect(session.appState).toBeUndefined();
    expect(session.started).toBe(false);
  });

  it('still makes its creator the only member and the leader', () => {
    expect(session.members).toEqual([ana]);
    expect(session.leader.compare(ana.id)).toBe(0);
  });
});

const ben = new ParticipantId(new Uint8Array(16).fill(2));
const name = (text: string) => DisplayName.of(text) ?? fail(`"${text}" as a display name`);

function created(min: number, max: number): Session {
  return Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(min, max),
    ana,
    app,
  ).session;
}

function admitted(session: Session, id: ParticipantId, chosen?: DisplayName) {
  const result = session.admit(id, chosen, false, app);
  if (typeof result === 'string') throw new Error(`refused: ${result}`);
  return result;
}

describe('Session.admit', () => {
  it('SC-04: appends the newcomer under the display name it chose, connected', () => {
    const { session } = admitted(created(1, 8), ben, name('Ben'));
    expect(session.members.map((member) => member.displayName.text)).toEqual(['Ana', 'Ben']);
    expect(session.members[1]?.status).toBe('connected');
  });

  it('SC-05: gives a newcomer without a display name "Participant" and a number no member has', () => {
    const named = created(1, 8);
    const { session } = admitted(named, ben);
    expect(session.members[1]?.displayName.text).toBe('Participant 1');
    const third = new ParticipantId(new Uint8Array(16).fill(3));
    const again = admitted(session, third);
    expect(again.session.members[2]?.displayName.text).toBe('Participant 2');
  });

  it('numbers a participant-joined entry after the last one, in the current epoch', () => {
    const first = admitted(created(1, 8), ben, name('Ben'));
    expect(first.entry).toMatchObject({
      n: 1,
      kind: 'participantJoined',
      displayName: name('Ben'),
    });
    expect(first.entry?.subject.compare(ben)).toBe(0);
    expect(first.entry?.epoch.number).toBe(1);
    expect(first.session.last).toMatchObject({ n: 1 });
    const third = new ParticipantId(new Uint8Array(16).fill(3));
    expect(admitted(first.session, third).entry?.n).toBe(2);
  });

  it('records where the current epoch started numbering, once', () => {
    const first = admitted(created(1, 8), ben);
    const second = admitted(first.session, new ParticipantId(new Uint8Array(16).fill(3)));
    expect(second.session.history.map(({ epoch, from }) => [epoch.number, from])).toEqual([[1, 1]]);
  });

  it('tells that the newcomer joined', () => {
    const { events } = admitted(created(1, 8), ben);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('participantJoined');
    expect(events[0]?.participant.compare(ben)).toBe(0);
  });

  it('SC-03: starts the app once its minimum is reached', () => {
    const waiting = created(2, 4);
    const { session } = admitted(waiting, ben, name('Ben'));
    expect(session.started).toBe(true);
    expect(session.appState).toEqual({ members: ['Ana', 'Ben'] });
  });

  it('leaves a started app as it is', () => {
    const { session } = admitted(created(1, 4), ben, name('Ben'));
    expect(session.appState).toEqual({ members: ['Ana'] });
  });

  it('SC-12: refuses a newcomer when the session is full', () => {
    expect(created(1, 1).admit(ben, undefined, false, app)).toBe('full');
  });

  it('keeps whether the newcomer publishes its real address (DR-02)', () => {
    const result = created(1, 8).admit(ben, undefined, true, app);
    if (typeof result === 'string') throw new Error(result);
    expect(result.session.members[1]?.realAddress).toBe(true);
    expect(result.entry?.realAddress).toBe(true);
  });
});

describe('Session.restore', () => {
  it('rebuilds a session from a snapshot, its log empty from the snapshot point (Welcome)', () => {
    const { session: source } = admitted(created(2, 4), ben, name('Ben'));
    const restored = Session.restore({
      id: source.id,
      appId: source.appId,
      limits: source.limits,
      epoch: source.epoch,
      leader: source.leader,
      members: source.members,
      last: source.last,
      history: source.history,
      appState: source.appState,
    });
    expect(restored.members).toEqual(source.members);
    expect(restored.last).toEqual(source.last);
    expect(restored.log).toEqual([]);
    expect(restored.started).toBe(true);
    expect(restored.history).toEqual(source.history);
  });
});

/** A follower's copy of the session, as the leader's Welcome gives it before any entry. */
function followerOf(leader: Session): Session {
  const { id, appId, limits, epoch, members, last, history, appState } = leader;
  return Session.restore({
    id,
    appId,
    limits,
    epoch,
    leader: leader.leader,
    members,
    last,
    history,
    appState,
  });
}

describe('Session.applyEntry', () => {
  const chloe = new ParticipantId(new Uint8Array(16).fill(3));

  it("SC-04: appends the member that the leader's participant-joined entry names, as the leader did", () => {
    const leader = admitted(created(1, 8), ben, name('Ben')).session;
    const follower = followerOf(leader);
    const { entry, session: expected } = admitted(leader, chloe, name('Chloe'));
    if (entry === undefined) throw new Error('expected an entry');
    const applied = follower.applyEntry({ ...entry, realAddress: true }, app);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.members.map((member) => member.displayName.text)).toEqual(
      expected.members.map((member) => member.displayName.text),
    );
    expect(applied.session.members[2]?.realAddress).toBe(true);
    expect(applied.session.last).toEqual(expected.last);
    expect(applied.session.log).toEqual([{ ...entry, realAddress: true }]);
    expect(applied.events.map(({ kind }) => kind)).toEqual(['participantJoined']);
  });

  it('SC-03: starts the app once the entry reaches its minimum', () => {
    const waiting = created(2, 4);
    const { entry } = admitted(waiting, ben, name('Ben'));
    if (entry === undefined) throw new Error('expected an entry');
    const applied = followerOf(waiting).applyEntry(entry, app);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.appState).toEqual({ members: ['Ana', 'Ben'] });
  });

  it('refuses an entry already applied, and one that comes after a gap', () => {
    const first = admitted(created(1, 8), ben, name('Ben'));
    const second = admitted(first.session, chloe, name('Chloe'));
    if (first.entry === undefined || second.entry === undefined)
      throw new Error('expected entries');
    expect(followerOf(first.session).applyEntry(first.entry, app)).toBe('duplicate');
    expect(followerOf(created(1, 8)).applyEntry(second.entry, app)).toBe('gap');
  });
});
