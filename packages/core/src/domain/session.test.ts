import { describe, expect, it } from 'vitest';
import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import { DisplayName } from './display-name.ts';
import { EntryEpoch } from './entry-epoch.ts';
import { Epoch } from './epoch.ts';
import { LogPoint } from './log-point.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';
import { MAX_HISTORY, MAX_LOG, Session } from './session.ts';
import { SessionId } from './session-id.ts';

const ana = new Participant(
  new ParticipantId(new Uint8Array(16).fill(1)),
  DisplayName.of('Ana') ?? fail('a valid name'),
  'connected',
);

const app: AppStep = {
  initialState: (members) => ({ members: members.map((member) => member.displayName.text) }),
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (state) => state,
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
const chloe = new ParticipantId(new Uint8Array(16).fill(3));
const name = (text: string) => DisplayName.of(text) ?? fail(`"${text}" as a display name`);

function created(min: number, max: number, step: AppStep = app): Session {
  return Session.create(
    new SessionId(new Uint8Array(16).fill(9)),
    'test-app',
    new AppLimits(min, max),
    ana,
    step,
  ).session;
}

function admitted(session: Session, id: ParticipantId, chosen?: DisplayName, step = app) {
  const result = session.admit(id, chosen, false, step);
  if (typeof result === 'string') throw new Error(`refused: ${result}`);
  const { entry } = result;
  if (entry?.kind !== 'participantJoined') throw new Error('expected a participant-joined entry');
  return { ...result, entry };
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
    expect(first.entry?.entryEpoch.equals(new EntryEpoch(Epoch.FIRST, ana.id))).toBe(true);
    expect(first.session.last).toMatchObject({ n: 1 });
    const third = new ParticipantId(new Uint8Array(16).fill(3));
    expect(admitted(first.session, third).entry?.n).toBe(2);
  });

  it('records where the current epoch started numbering, once', () => {
    const first = admitted(created(1, 8), ben);
    const second = admitted(first.session, new ParticipantId(new Uint8Array(16).fill(3)));
    expect(second.session.history).toEqual([
      { entryEpoch: new EntryEpoch(Epoch.FIRST, ana.id), from: 1 },
    ]);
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

  it('SC-12, SC-26: a disconnected participant still counts, as it keeps its place', () => {
    const { session } = admitted(created(1, 2), ben, name('Ben'));
    const withBenAway = Session.restore({
      id: session.id,
      appId: session.appId,
      limits: session.limits,
      epoch: session.epoch,
      leader: session.leader,
      members: session.members.map((member) =>
        member.id === ben ? new Participant(member.id, member.displayName, 'disconnected') : member,
      ),
      last: session.last,
      history: session.history,
      appState: session.appState,
    });
    expect(withBenAway.members[1]?.status).toBe('disconnected');
    const eva = new ParticipantId(new Uint8Array(16).fill(5));
    expect(withBenAway.admit(eva, undefined, false, app)).toBe('full');
  });

  it('DR-02: keeps whether the newcomer publishes its real address', () => {
    const result = created(1, 8).admit(ben, undefined, true, app);
    if (typeof result === 'string') throw new Error(result);
    expect(result.session.members[1]?.realAddress).toBe(true);
    expect(result.entry).toMatchObject({ kind: 'participantJoined', realAddress: true });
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
  it("SC-04: appends the member that the leader's participant-joined entry names, as the leader did", () => {
    const leader = admitted(created(1, 8), ben, name('Ben')).session;
    const follower = followerOf(leader);
    const { entry, session: expected } = admitted(leader, chloe, name('Chloe'));
    if (entry === undefined) throw new Error('expected an entry');
    const applied = follower.applyEntry({ ...entry, realAddress: true }, Epoch.FIRST, app);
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
    const applied = followerOf(waiting).applyEntry(entry, Epoch.FIRST, app);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.appState).toEqual({ members: ['Ana', 'Ben'] });
  });

  it('refuses an entry already applied, and one that comes after a gap', () => {
    const first = admitted(created(1, 8), ben, name('Ben'));
    const second = admitted(first.session, chloe, name('Chloe'));
    if (first.entry === undefined || second.entry === undefined)
      throw new Error('expected entries');
    expect(followerOf(first.session).applyEntry(first.entry, Epoch.FIRST, app)).toBe('duplicate');
    expect(followerOf(created(1, 8)).applyEntry(second.entry, Epoch.FIRST, app)).toBe('gap');
  });
});

/** The actions that an app state of listApp holds, in order. */
function listed(state: AppJson | undefined): readonly AppJson[] {
  if (typeof state !== 'object' || state === null) return [];
  const actions = Object.entries(state).find(([key]) => key === 'actions')?.[1];
  return Array.isArray(actions) ? actions : [];
}

/** An app whose actions append to a list, and whose rules refuse the action "refused". */
const listApp: AppStep = {
  initialState: () => ({ actions: [] }),
  validate: (_state, { payload }) => payload !== 'refused',
  apply: (state, { payload }) => ({ actions: [...listed(state), payload] }),
  participantsChanged: (state) => state,
};

/** Ana's session of listApp, once Ben and Chloe are admitted. */
function anaBenChloe(min = 1): Session {
  const withBen = admitted(created(min, 8, listApp), ben, name('Ben'), listApp).session;
  return admitted(withBen, chloe, name('Chloe'), listApp).session;
}

const action = (proposer: ParticipantId, counter: number, payload: AppJson): Action => ({
  proposer,
  counter,
  payload,
});

function numbered(session: Session, proposed: Action) {
  const result = session.number(proposed, listApp);
  if (typeof result === 'string') throw new Error(`refused: ${result}`);
  return result;
}

/** listApp, whose state lists each participant change: its kind, the subject's name and status, and the members' names. */
const changesApp: AppStep = {
  ...listApp,
  participantsChanged: (state, { kind }, subject, members) => ({
    actions: [
      ...listed(state),
      [
        kind,
        `${subject.displayName.text} ${subject.status}`,
        ...members.map(({ displayName }) => displayName.text),
      ],
    ],
  }),
};

describe('participantsChanged', () => {
  it('SC-35: once the app has started, each membership entry tells the app its kind, the participant as it was before the entry, its status asserted (disconnected before `participantCameBack`, connected before `participantDisconnected`), and the members after it; the join that starts the app gives initialState only', () => {
    // Minimum 2: Ben's join starts the app, Chloe's is told.
    const started = admitted(created(2, 8, changesApp), ben, name('Ben'), changesApp).session;
    expect(listed(started.appState)).toEqual([]);
    const full = admitted(started, chloe, name('Chloe'), changesApp).session;
    const away = full.disconnect(ben, changesApp).session;
    const back = away.readmit(ben, false, changesApp).session;
    const gone = back.remove(chloe, changesApp).session;
    expect(listed(gone.appState)).toEqual([
      ['participantJoined', 'Chloe connected', 'Ana', 'Ben', 'Chloe'],
      ['participantDisconnected', 'Ben connected', 'Ana', 'Ben', 'Chloe'],
      ['participantCameBack', 'Ben disconnected', 'Ana', 'Chloe', 'Ben'],
      ['participantLeft', 'Chloe connected', 'Ana', 'Ben'],
    ]);
    // An entry about no member tells the app nothing.
    expect(gone.remove(chloe, changesApp).session.appState).toEqual(gone.appState);
  });
});

describe('Session.remove', () => {
  it('SC-29: numbers a participant-left entry after the last one, in the current epoch, which removes the member and tells that it left', () => {
    const joined = admitted(
      admitted(created(1, 8), ben, name('Ben')).session,
      chloe,
      name('Chloe'),
    );
    const { session, entry, events } = joined.session.remove(ben, app);
    const first = new EntryEpoch(Epoch.FIRST, ana.id);
    expect(entry).toEqual({
      n: 3,
      entryEpoch: first,
      previous: first,
      kind: 'participantLeft',
      subject: ben,
    });
    expect(session.members.map((member) => member.displayName.text)).toEqual(['Ana', 'Chloe']);
    expect(session.last).toEqual(new LogPoint(3, first));
    expect(session.appState).toEqual(joined.session.appState);
    expect(events).toEqual([{ kind: 'participantLeft', participant: ben }]);
  });

  it("SC-29: a follower applies the leader's participant-left entry as the leader did", () => {
    const leader = admitted(created(1, 8), ben, name('Ben')).session;
    const follower = followerOf(leader);
    const removed = leader.remove(ben, app);
    if (removed.entry === undefined) throw new Error('expected an entry');
    const applied = follower.applyEntry(removed.entry, Epoch.FIRST, app);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.members).toEqual(removed.session.members);
    expect(applied.session.last).toEqual(removed.session.last);
    expect(applied.events).toEqual(removed.events);
  });
});

describe('Session.number', () => {
  it('SC-17: numbers an action after the last entry, in the current epoch, and applies it', () => {
    const session = anaBenChloe();
    const { session: after, entry, events } = numbered(session, action(ben, 1, 'first'));
    expect(entry).toMatchObject({ n: 3, kind: 'action', action: { counter: 1, payload: 'first' } });
    expect(entry?.entryEpoch.epoch.number).toBe(1);
    expect(after.last).toMatchObject({ n: 3 });
    expect(after.log.at(-1)).toBe(entry);
    expect(listed(after.appState)).toEqual(['first']);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('actionNumbered');
    expect(events[0]?.participant.compare(ben)).toBe(0);
  });

  it('SC-17: numbers actions in the order it receives them, and applies them in that order', () => {
    const first = numbered(anaBenChloe(), action(chloe, 1, 'from Chloe'));
    const second = numbered(first.session, action(ben, 1, 'from Ben'));
    expect([first.entry?.n, second.entry?.n]).toEqual([3, 4]);
    expect(listed(second.session.appState)).toEqual(['from Chloe', 'from Ben']);
  });

  it("SC-18: refuses an action that the app's rules refuse, and numbers nothing", () => {
    const session = anaBenChloe();
    expect(session.number(action(ben, 1, 'refused'), listApp)).toBe('rules');
    expect(session.last).toMatchObject({ n: 2 });
    expect(listed(session.appState)).toEqual([]);
  });

  it("SC-18: asks the app's rules with the session's state and members", () => {
    const asked: [AppJson, Action, string[]][] = [];
    const watching: AppStep = {
      ...listApp,
      validate: (state, proposed, members) => {
        asked.push([state, proposed, members.map((member) => member.displayName.text)]);
        return true;
      },
    };
    const proposed = action(ben, 1, 'first');
    anaBenChloe().number(proposed, watching);
    expect(asked).toEqual([[{ actions: [] }, proposed, ['Ana', 'Ben', 'Chloe']]]);
  });

  it("DR-03: refuses as a repeat an action whose counter is not above its proposer's last numbered one", () => {
    const { session } = numbered(anaBenChloe(), action(ben, 2, 'first'));
    expect(session.number(action(ben, 2, 'first'), listApp)).toBe('repeat');
    expect(session.number(action(ben, 1, 'older'), listApp)).toBe('repeat');
    expect(numbered(session, action(ben, 3, 'next')).entry?.n).toBe(4);
    // Another proposer's counters are its own.
    expect(numbered(session, action(chloe, 1, 'from Chloe')).entry?.n).toBe(4);
  });

  it('DR-03: a follower that applied the entry refuses its repeat, so that a new leader numbers it at most once', () => {
    const leader = anaBenChloe();
    const follower = followerOf(leader);
    const { entry } = numbered(leader, action(ben, 1, 'first'));
    if (entry === undefined) throw new Error('expected an entry');
    const applied = follower.applyEntry(entry, Epoch.FIRST, listApp);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.members[1]?.lastCounter).toBe(1);
    expect(applied.session.number(action(ben, 1, 'first'), listApp)).toBe('repeat');
  });

  it('refuses an action while the app has not started: the leader numbers none until the group has enough', () => {
    const waiting = created(2, 4, listApp);
    expect(waiting.number(action(ana.id, 1, 'first'), listApp)).toBe('paused');
  });
});

describe('Session.applyEntry of action entries', () => {
  it("SC-17: applies the leader's action entries in the order of their numbers, as the leader did", () => {
    const leader = anaBenChloe();
    const first = numbered(leader, action(chloe, 1, 'from Chloe'));
    const second = numbered(first.session, action(ben, 1, 'from Ben'));
    if (first.entry === undefined || second.entry === undefined)
      throw new Error('expected entries');
    const follower = followerOf(leader);
    // An entry that comes after a gap is refused: the order is the leader's.
    expect(follower.applyEntry(second.entry, Epoch.FIRST, listApp)).toBe('gap');
    const once = follower.applyEntry(first.entry, Epoch.FIRST, listApp);
    if (typeof once === 'string') throw new Error(`refused: ${once}`);
    expect(once.events.map(({ kind }) => kind)).toEqual(['actionNumbered']);
    const twice = once.session.applyEntry(second.entry, Epoch.FIRST, listApp);
    if (typeof twice === 'string') throw new Error(`refused: ${twice}`);
    expect(twice.session.appState).toEqual(second.session.appState);
    expect(twice.session.last).toEqual(second.session.last);
    expect(twice.session.applyEntry(first.entry, Epoch.FIRST, listApp)).toBe('duplicate');
  });

  it('leaves the app state as it is for an action entry that comes before the app starts', () => {
    const waiting = created(2, 4, listApp);
    const entry = {
      n: 1,
      entryEpoch: new EntryEpoch(waiting.epoch, ana.id),
      previous: waiting.last.entryEpoch,
      kind: 'action',
      action: action(ana.id, 1, 'x'),
    } as const;
    const applied = waiting.applyEntry(entry, Epoch.FIRST, listApp);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.started).toBe(false);
    expect(applied.session.members[0]?.lastCounter).toBe(1);
  });
});

const epoch = (number: number) => Epoch.of(number) ?? fail(`epoch ${number}`);

/** The session once this leader leads it, as startEpoch gives it. */
function ledBy(session: Session, leader: ParticipantId, above = session.epoch): Session {
  return session.startEpoch(leader, above).session;
}

describe('Session.applyEntry across epochs', () => {
  it('SC-20: applyEntry refuses an entry of an older epoch', () => {
    const leader = anaBenChloe();
    const { entry } = numbered(leader, action(ben, 1, 'first'));
    if (entry === undefined) throw new Error('expected an entry');
    // Chloe follows Ben in epoch 2: an entry that Ana sent in epoch 1 is refused.
    const follower = ledBy(followerOf(leader), ben);
    expect(follower.applyEntry(entry, Epoch.FIRST, listApp)).toBe('olderEpoch');
    // The same entry that Ben, leader of epoch 2, sends again with its entry epoch kept is applied.
    const resent = follower.applyEntry(entry, epoch(2), listApp);
    if (typeof resent === 'string') throw new Error(`refused: ${resent}`);
    expect(listed(resent.session.appState)).toEqual(['first']);
    expect(resent.session.last).toEqual(new LogPoint(entry.n, new EntryEpoch(Epoch.FIRST, ana.id)));
  });

  it('refuses as diverged an entry whose number is applied with another entry epoch', () => {
    const leader = anaBenChloe();
    const { entry: anas, session: chloes } = numbered(leader, action(chloe, 1, 'from Ana'));
    // Ben leads epoch 2 without Ana's last entry, and numbers another at its number.
    const { entry: bens } = numbered(ledBy(leader, ben), action(ben, 1, 'from Ben'));
    if (anas === undefined || bens === undefined) throw new Error('expected entries');
    expect(bens.n).toBe(anas.n);
    const following = ledBy(chloes, ben);
    expect(following.applyEntry(bens, epoch(2), listApp)).toBe('diverged');
    expect(following.applyEntry(anas, epoch(2), listApp)).toBe('duplicate');
  });
});

describe('Session.startEpoch', () => {
  it('SC-19: leads an epoch one higher than any it knows, and tells that the leader changed', () => {
    const session = anaBenChloe();
    const { session: led, events } = session.startEpoch(ben, Epoch.FIRST);
    expect(led.epoch.number).toBe(2);
    expect(led.leader.compare(ben)).toBe(0);
    expect(led.last).toEqual(session.last);
    expect(led.members).toEqual(session.members);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('leaderChanged');
    expect(events[0]?.participant.compare(ben)).toBe(0);
    // An epoch seen elsewhere, higher than its own, counts too; a lower one does not.
    expect(session.startEpoch(ben, epoch(4)).session.epoch.number).toBe(5);
    expect(ledBy(led, chloe, Epoch.FIRST).epoch.number).toBe(3);
  });

  it('SC-19: the new leader numbers in its epoch, which starts a new part of the epoch history', () => {
    const led = ledBy(anaBenChloe(), ben);
    const { entry, session } = numbered(led, action(chloe, 1, 'next'));
    expect(entry?.entryEpoch.equals(new EntryEpoch(epoch(2), ben))).toBe(true);
    expect(session.history).toEqual([
      { entryEpoch: new EntryEpoch(Epoch.FIRST, ana.id), from: 1 },
      { entryEpoch: new EntryEpoch(epoch(2), ben), from: 3 },
    ]);
  });
});

describe('Session.follow', () => {
  it('SC-19: follows the leader of a higher epoch', () => {
    const session = anaBenChloe();
    const followed = session.follow(ben, epoch(2), epoch(2));
    if (typeof followed === 'string') throw new Error(`refused: ${followed}`);
    expect(followed.session.leader.compare(ben)).toBe(0);
    expect(followed.session.epoch.number).toBe(2);
    expect(followed.events.map(({ kind }) => kind)).toEqual(['leaderChanged']);
  });

  it('SC-28: `follow` takes no second leader of the epoch number followed', () => {
    // Ben and Chloe each started epoch 2: two groups meet, which a merge settles.
    const chloes = ledBy(anaBenChloe(), chloe);
    expect(chloes.follow(ben, epoch(2), epoch(2))).toBe('olderEpoch');
    const bens = ledBy(anaBenChloe(), ben);
    expect(bens.follow(chloe, epoch(2), epoch(2))).toBe('olderEpoch');
    expect(bens.follow(ben, epoch(2), epoch(2))).toBe('olderEpoch');
  });

  it('SC-20: refuses an older epoch, and a sender of an older epoch', () => {
    const bens = ledBy(anaBenChloe(), ben);
    expect(bens.follow(ana.id, Epoch.FIRST, Epoch.FIRST)).toBe('olderEpoch');
    expect(bens.follow(chloe, epoch(3), Epoch.FIRST)).toBe('olderEpoch');
    expect(bens.follow(ana.id, Epoch.FIRST, epoch(2))).toBe('olderEpoch');
  });
});

const dan = new ParticipantId(new Uint8Array(16).fill(4));
const eve = new ParticipantId(new Uint8Array(16).fill(5));
const fay = new ParticipantId(new Uint8Array(16).fill(6));
const member = (participant: ParticipantId, text: string, realAddress = false) => ({
  participant,
  displayName: name(text),
  realAddress,
});
/** A summary of these members, led by the first. */
const group = (members: ReturnType<typeof member>[], left: ParticipantId[] = []) => ({
  members,
  epoch: epoch(2),
  leader: members[0]?.participant ?? fail('a leader'),
  lastSequence: 3,
  history: [],
  left,
});
/** Ana's session of maximum max, with Ben and Chloe, Chloe disconnected. */
const kept = (max: number) => {
  const withBen = admitted(created(1, max, listApp), ben, name('Ben'), listApp).session;
  const withChloe = admitted(withBen, chloe, name('Chloe'), listApp).session;
  return withChloe.disconnect(chloe, listApp).session;
};

describe('SC-28, DR-15: Session.mergeAdmission', () => {
  it("gives the other summary's members that the session holds as rejoined, the others as joined in order, a default name already used given a new default and a chosen one kept, a participant in both summaries left out", () => {
    const session = kept(8);
    const own = group([member(ana.id, 'Ana'), member(ben, 'Ben')]);
    const other = group([
      member(chloe, 'Chloe'),
      member(dan, 'Participant 2', true),
      member(ben, 'Ben'),
      member(eve, 'Ana'),
      member(fay, 'Participant 2'),
    ]);
    const admission = session.mergeAdmission(own, other);
    expect(admission.rejoined).toEqual([chloe]);
    expect(admission.joined.map(({ participant }) => participant)).toEqual([dan, eve, fay]);
    // Dan's default name is free; Eve's chosen one stays; Fay's default is now Dan's: a new default.
    expect(admission.joined.map(({ displayName }) => displayName.text)).toEqual([
      'Participant 2',
      'Ana',
      'Participant 1',
    ]);
    expect(admission.joined.map(({ realAddress }) => realAddress)).toEqual([true, false, false]);
    expect(admission.refused).toEqual([]);
  });

  it("refuses the last of joined over `limits.max`, the places counted after the other summary's `left`, disconnected members included", () => {
    const own = group([member(ana.id, 'Ana'), member(ben, 'Ben')]);
    const other = group([member(chloe, 'Chloe'), member(dan, 'Dan'), member(eve, 'Eve')]);
    // Ana, Ben and Chloe (disconnected) hold three places of four: Dan joins, Eve is refused.
    const four = kept(4).mergeAdmission(own, other);
    expect(four.joined.map(({ participant }) => participant)).toEqual([dan]);
    expect(four.refused).toEqual([eve]);
    expect(kept(3).mergeAdmission(own, other).refused).toEqual([dan, eve]);
    // Ben left in the other group: his place is free.
    const leaving = kept(4).mergeAdmission(own, { ...other, left: [ben] });
    expect(leaving.joined.map(({ participant }) => participant)).toEqual([dan, eve]);
    expect(leaving.refused).toEqual([]);
  });

  it('refuses none when only one group admitted newcomers', () => {
    const session = kept(3);
    const own = group([member(ana.id, 'Ana'), member(ben, 'Ben')]);
    expect(session.mergeAdmission(own, group([member(chloe, 'Chloe')])).refused).toEqual([]);
  });
});

describe('Session.adopt', () => {
  it("replaces the session with the leader's snapshot (Snapshot)", () => {
    const leader = numbered(ledBy(anaBenChloe(), ben), action(ben, 1, 'next')).session;
    const follower = ledBy(followerOf(anaBenChloe()), ben);
    const adopted = follower.adopt(followerOf(leader), epoch(2));
    if (typeof adopted === 'string') throw new Error(`refused: ${adopted}`);
    expect(adopted.session.last).toEqual(leader.last);
    expect(adopted.session.appState).toEqual(leader.appState);
    expect(adopted.events).toEqual([]);
  });

  it('SC-20: refuses a snapshot from a sender of an older epoch', () => {
    const follower = ledBy(followerOf(anaBenChloe()), ben);
    expect(follower.adopt(anaBenChloe(), Epoch.FIRST)).toBe('olderEpoch');
  });
});

describe('Session.entriesAfter', () => {
  it('gives the entries of its log after a number, 16 at most, and none it does not hold', () => {
    let session = anaBenChloe();
    for (let counter = 1; counter <= 20; counter += 1) {
      session = numbered(session, action(ben, counter, counter)).session;
    }
    const page = session.entriesAfter(2);
    expect(page.map(({ n }) => n)).toEqual(Array.from({ length: 16 }, (_, at) => at + 3));
    expect(session.entriesAfter(18).map(({ n }) => n)).toEqual([19, 20, 21, 22]);
    expect(session.entriesAfter(22)).toEqual([]);
    // A follower's log starts after its snapshot point.
    expect(followerOf(session).entriesAfter(2)).toEqual([]);
  });
});

describe('Session, each entry following the one before it', () => {
  it("DR-03: the leader's commands give each entry the entry epoch of the one before it, the base's for the first", () => {
    const session = anaBenChloe();
    const [first, second] = session.log;
    expect(first?.previous.equals(session.base.entryEpoch)).toBe(true);
    expect(second?.previous.equals(first?.entryEpoch ?? fail('expected an entry'))).toBe(true);
    const { entry } = numbered(ledBy(session, ben), action(ben, 1, 'Ben'));
    // The first entry of a new epoch follows the last one of the former leader.
    expect(entry?.previous.equals(session.last.entryEpoch)).toBe(true);
    expect(entry?.entryEpoch.equals(session.last.entryEpoch)).toBe(false);
  });

  it('DR-03: `applyEntry` refuses `diverged` the next entry whose `previous` is not the entry epoch of the last one, and applies it when it is', () => {
    const session = anaBenChloe();
    const { entry } = numbered(session, action(ben, 1, 'one'));
    if (entry === undefined) throw new Error('expected an entry');
    const follower = followerOf(session);
    const other = { ...entry, previous: new EntryEpoch(epoch(2), chloe) };
    expect(follower.applyEntry(other, Epoch.FIRST, listApp)).toBe('diverged');
    const applied = follower.applyEntry(entry, Epoch.FIRST, listApp);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.last.n).toBe(entry.n);
  });

  it('DR-03: `entriesAfter` cuts a page to fit `MAX_MESSAGE_SIZE`, which the caller tells, the first entry always kept', () => {
    let session = anaBenChloe();
    for (let counter = 1; counter <= 6; counter += 1) {
      session = numbered(session, action(ben, counter, counter)).session;
    }
    expect(session.entriesAfter(2, (page) => page.length <= 3).map(({ n }) => n)).toEqual([
      3, 4, 5,
    ]);
    expect(session.entriesAfter(2, () => false).map(({ n }) => n)).toEqual([3]);
  });
});

describe('Session.holds', () => {
  it('SC-19: holds a point that is its base, or one of its entries with the same number and entry epoch', () => {
    let session = anaBenChloe();
    for (let counter = 1; counter <= 3; counter += 1) {
      session = numbered(session, action(ben, counter, counter)).session;
    }
    const { n } = session.last;
    const first = new EntryEpoch(Epoch.FIRST, ana.id);
    expect(session.holds(LogPoint.start(ana.id))).toBe(true);
    expect(session.holds(new LogPoint(n - 1, first))).toBe(true);
    expect(session.holds(new LogPoint(n - 1, new EntryEpoch(epoch(2), ana.id)))).toBe(false);
    expect(session.holds(new LogPoint(n + 1, first))).toBe(false);
    // A follower's log starts at its snapshot point, its base.
    const follower = followerOf(session);
    expect(follower.base).toEqual(session.last);
    expect(follower.holds(session.last)).toBe(true);
    expect(follower.holds(new LogPoint(n - 1, first))).toBe(false);
  });
});

describe('Session, entry epochs that name their leader', () => {
  it('SC-28: holds and applyEntry tell apart two entry epochs of one number with different leaders', () => {
    const session = anaBenChloe();
    // Ben and Chloe each start epoch 2, and each numbers an entry at the same number.
    const { entry: bens, session: bensLog } = numbered(ledBy(session, ben), action(ben, 1, 'Ben'));
    const chloes = ledBy(session, chloe);
    const { entry: chloesEntry } = numbered(chloes, action(chloe, 1, 'Chloe'));
    if (bens === undefined || chloesEntry === undefined) throw new Error('expected entries');
    expect(bens.n).toBe(chloesEntry.n);
    expect(bens.entryEpoch.epoch.number).toBe(chloesEntry.entryEpoch.epoch.number);
    const chloesLog = numbered(chloes, action(chloe, 1, 'Chloe')).session;
    expect(chloesLog.applyEntry(bens, epoch(2), listApp)).toBe('diverged');
    expect(chloesLog.applyEntry(chloesEntry, epoch(2), listApp)).toBe('duplicate');
    expect(bensLog.holds(bensLog.last)).toBe(true);
    expect(bensLog.holds(chloesLog.last)).toBe(false);
    // Before its base, a follower tells them apart by its epoch history.
    const follower = followerOf(chloesLog);
    const [first] = session.log;
    if (first === undefined) throw new Error('expected an entry');
    expect(follower.applyEntry(first, epoch(2), listApp)).toBe('duplicate');
    expect(
      follower.applyEntry(
        { ...first, entryEpoch: new EntryEpoch(Epoch.FIRST, ben) },
        epoch(2),
        listApp,
      ),
    ).toBe('diverged');
  });

  it("SC-28: a new session's base has sequence number 0, epoch 1 and the creator", () => {
    const session = created(1, 8);
    expect(session.base).toEqual(LogPoint.start(ana.id));
    expect(session.base.entryEpoch.equals(new EntryEpoch(Epoch.FIRST, ana.id))).toBe(true);
    expect(session.last).toEqual(session.base);
  });
});

describe('Session, disconnections and returns', () => {
  it('SC-22, SC-26: numbers a participant-disconnected entry: the member keeps its place, disconnected, and a follower applies it alike', () => {
    const leader = anaBenChloe();
    const { session, entry, events } = leader.disconnect(ben, listApp);
    expect(entry).toMatchObject({ n: leader.last.n + 1, kind: 'participantDisconnected' });
    expect(entry?.entryEpoch.equals(new EntryEpoch(Epoch.FIRST, ana.id))).toBe(true);
    expect(session.members.map(({ displayName, status }) => [displayName.text, status])).toEqual([
      ['Ana', 'connected'],
      ['Ben', 'disconnected'],
      ['Chloe', 'connected'],
    ]);
    expect(events).toEqual([{ kind: 'participantDisconnected', participant: ben }]);
    if (entry === undefined) throw new Error('expected an entry');
    const applied = followerOf(leader).applyEntry(entry, Epoch.FIRST, listApp);
    if (typeof applied === 'string') throw new Error(`refused: ${applied}`);
    expect(applied.session.members).toEqual(session.members);
  });

  it('SC-21, SC-24: numbers a participant-rejoined entry: the member moves to the end of the list, connected, its name and counter kept', () => {
    const withAction = numbered(anaBenChloe(), action(ben, 1, 'kept')).session;
    const away = withAction.disconnect(ben, listApp).session;
    const { session, entry, events } = away.readmit(ben, true, listApp);
    expect(entry).toMatchObject({ kind: 'participantRejoined', realAddress: true });
    expect(session.members.map(({ displayName }) => displayName.text)).toEqual([
      'Ana',
      'Chloe',
      'Ben',
    ]);
    expect(session.members[2]).toMatchObject({
      status: 'connected',
      lastCounter: 1,
      realAddress: true,
    });
    expect(events).toEqual([{ kind: 'participantCameBack', participant: ben }]);
  });

  it('DR-17: isPaused is false before the app starts, and true once a participant disconnects or leaves below the minimum', () => {
    const waiting = admitted(created(3, 8, listApp), ben, name('Ben'), listApp).session;
    expect(waiting.started).toBe(false);
    expect(waiting.isPaused()).toBe(false);
    const running = anaBenChloe(3);
    expect(running.isPaused()).toBe(false);
    const disconnected = running.disconnect(chloe, listApp).session;
    expect(disconnected.isPaused()).toBe(true);
    expect(running.remove(chloe, listApp).session.isPaused()).toBe(true);
    expect(disconnected.readmit(chloe, false, listApp).session.isPaused()).toBe(false);
  });

  it('DR-17: refuses an action with paused while the app is paused', () => {
    const paused = anaBenChloe(3).disconnect(chloe, listApp).session;
    expect(paused.number(action(ben, 1, 'x'), listApp)).toBe('paused');
  });
});

describe('Session.summary', () => {
  it("SC-28, DR-15: `summary` gives the last action entry of the log as `lastAction`, else the base's `baseLastAction` kept from the snapshot, none when neither; a session's snapshot carries its `/lastAction`", () => {
    const none = anaBenChloe();
    expect(none.summary([ana.id]).lastAction).toBeUndefined();
    const withAction = numbered(none, action(ben, 1, 'x')).session;
    const last = new LogPoint(withAction.last.n, withAction.last.entryEpoch);
    expect(withAction.summary([ana.id]).lastAction).toEqual(last);
    const later = withAction.disconnect(chloe, listApp).session;
    expect(later.lastAction).toEqual(last);
    // A follower welcomed after it: its log starts at the snapshot base, the base keeping lastAction.
    const { id, appId, limits, leader, members, history, appState } = later;
    const parts = {
      id,
      appId,
      limits,
      epoch: later.epoch,
      leader,
      members,
      last: later.last,
      history,
      appState,
    };
    const welcomed = Session.restore({ ...parts, baseLastAction: later.lastAction });
    expect(welcomed.log).toEqual([]);
    expect(welcomed.baseLastAction).toEqual(last);
    expect(welcomed.summary([ana.id]).lastAction).toEqual(last);
  });

  it('SC-24, SC-28: `summary` lists the members given in seniority order, each with its display name and `realAddress`, names its partner in `to`, with the epoch, leader, last sequence number, history and the members that left', () => {
    const session = anaBenChloe().remove(chloe, listApp).session;
    const summary = session.summary([ben, ana.id]);
    expect(summary.members.map(({ participant }) => participant)).toEqual([ana.id, ben]);
    expect(summary.members.map(({ displayName }) => displayName.text)).toEqual(
      session.members.map(({ displayName }) => displayName.text),
    );
    expect(summary.members.map(({ realAddress }) => realAddress)).toEqual(
      session.members.map(({ realAddress }) => realAddress),
    );
    expect(summary.to).toBeUndefined();
    expect(session.summary([ana.id], chloe).to).toBe(chloe);
    expect(summary.lastSequence).toBe(session.last.n);
    expect(summary.epoch).toEqual(session.epoch);
    expect(summary.leader.compare(ana.id)).toBe(0);
    expect(summary.history).toEqual(session.history);
    expect(summary.left.map((id) => id.compare(chloe))).toEqual([0]);
  });
});

/** Ana's session after `count` actions of hers, a new epoch of hers every `perEpoch` actions. */
function played(count: number, perEpoch: number): Session {
  let session = created(1, 8, listApp);
  for (let counter = 1; counter <= count; counter += 1) {
    if (counter > 1 && (counter - 1) % perEpoch === 0) {
      session = session.startEpoch(ana.id, session.epoch).session;
    }
    session = numbered(session, action(ana.id, counter, counter)).session;
  }
  return session;
}

const departed = (index: number) => new ParticipantId(new Uint8Array(16).fill(20 + index));

/** Ana's session where `count` members joined and left one after the other, then `after` actions of hers. */
function leftThenPlayed(count: number, after: number): Session {
  let session = created(1, 8, listApp);
  for (let index = 0; index < count; index += 1) {
    session = admitted(session, departed(index), name(`Member ${index}`), listApp).session;
    session = session.remove(departed(index), listApp).session;
  }
  for (let counter = 1; counter <= after; counter += 1) {
    session = numbered(session, action(ana.id, counter, counter)).session;
  }
  return session;
}

describe('the bounded log and history (P-LOG-05, P-LOG-07)', () => {
  it('SC-25, DR-03: an entry that makes the log longer than MAX_LOG drops the oldest into the base, an action becoming `baseLastAction`; the history keeps its latest MAX_HISTORY starts, with 200 entries in 100 epochs (P-LOG-05)', () => {
    const session = played(200, 2);
    expect(session.log).toHaveLength(MAX_LOG);
    expect(session.log[0]?.n).toBe(200 - MAX_LOG + 1);
    expect(session.base.n).toBe(200 - MAX_LOG);
    expect(session.baseLastAction).toEqual(session.base);
    expect(session.history).toHaveLength(MAX_HISTORY);
    expect(session.history.at(-1)?.entryEpoch.epoch.number).toBe(100);
    expect(session.history[0]?.from).toBe(2 * (100 - MAX_HISTORY) + 1);
    expect(session.history[0]?.from).toBeLessThan(session.base.n);
  });

  it('SC-28: `holds` is false before the base and true at it; `entriesAfter` a point before the base gives none, at it the next page (P-LOG-04)', () => {
    const session = played(100, 10);
    const before = session.base.n - 1;
    const entryEpoch = session.history.findLast(({ from }) => from <= before)?.entryEpoch;
    expect(session.holds(session.base)).toBe(true);
    expect(session.holds(new LogPoint(before, entryEpoch ?? fail('an entry epoch')))).toBe(false);
    expect(session.entriesAfter(before)).toEqual([]);
    expect(session.entriesAfter(session.base.n)[0]?.n).toBe(session.base.n + 1);
  });

  it('SC-28, SC-26: a participant-left entry dropped from the log is kept with the base and still in the summary`s `left` (P-LOG-07)', () => {
    const session = leftThenPlayed(1, MAX_LOG);
    expect(session.log.some(({ kind }) => kind === 'participantLeft')).toBe(false);
    expect(session.baseLeft).toEqual([departed(0)]);
    expect(session.summary([ana.id]).left).toEqual([departed(0)]);
  });

  it("SC-28: the summary's `left` holds the latest MAX_PARTICIPANTS departures, the log's own first, then those kept with the base, the latest first (P-LOG-07)", () => {
    // 10 joined and left: 20 entries; 50 actions drop the first 6 entries, the first 3 departures.
    const session = leftThenPlayed(10, 50);
    expect(session.baseLeft).toEqual([departed(0), departed(1), departed(2)]);
    expect(session.summary([ana.id]).left).toEqual([
      ...[3, 4, 5, 6, 7, 8, 9].map(departed),
      departed(2),
    ]);
    expect(leftThenPlayed(12, MAX_LOG).baseLeft).toEqual(
      [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].slice(-AppLimits.MAX_PARTICIPANTS).map(departed),
    );
  });

  it("SC-28: the summary's `left` holds the log's latest MAX_PARTICIPANTS departures when the log has more, none kept with the base then (P-LOG-07)", () => {
    const session = leftThenPlayed(10, 0);
    expect(session.baseLeft).toEqual([]);
    expect(session.summary([ana.id]).left).toEqual([2, 3, 4, 5, 6, 7, 8, 9].map(departed));
  });

  it('SC-28: a dropped membership entry keeps the action kept with the base, which the summary gives as its `lastAction` (P-LOG-05, D-15)', () => {
    let session = created(1, 8, listApp);
    session = numbered(session, action(ana.id, 1, 1)).session;
    for (let index = 0; index < MAX_LOG; index += 1) {
      session = admitted(session, departed(index), name(`Member ${index}`), listApp).session;
      session = session.remove(departed(index), listApp).session;
    }
    expect(session.base.n).toBeGreaterThan(1);
    expect(session.baseLastAction?.n).toBe(1);
    expect(session.summary([ana.id]).lastAction?.n).toBe(1);
  });

  it('a session restored from a snapshot, a Welcome or a merge, keeps no departure with its base (P-LOG-06)', () => {
    const left = leftThenPlayed(1, MAX_LOG);
    expect(left.baseLeft).toHaveLength(1);
    const { id, appId, limits, leader, members, last, history, appState } = left;
    const parts = {
      id,
      appId,
      limits,
      epoch: left.epoch,
      leader,
      members,
      last,
      history,
      appState,
    };
    expect(Session.restore(parts).baseLeft).toEqual([]);
    expect(Session.restore(parts).summary([ana.id]).left).toEqual([]);
  });
});
