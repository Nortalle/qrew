import { describe, expect, it } from 'vitest';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import { DisplayName } from './display-name.ts';
import { EntryEpoch } from './entry-epoch.ts';
import { Epoch } from './epoch.ts';
import { Leadership } from './leadership.ts';
import { LogPoint } from './log-point.ts';
import { Participant } from './participant.ts';
import { ParticipantId } from './participant-id.ts';
import { Session } from './session.ts';
import { SessionId } from './session-id.ts';

function member(byte: number, name: string): Participant {
  const displayName = DisplayName.of(name);
  if (displayName === undefined) throw new Error('expected a display name');
  return new Participant(
    new ParticipantId(new Uint8Array(16).fill(byte)),
    displayName,
    'connected',
  );
}

const ids = (participants: readonly Participant[]) => participants.map(({ id }) => id);
const epoch = (number: number) => Epoch.of(number) ?? Epoch.FIRST;
const all = () => true;
const started = (sender: Participant, number: number) => ({
  sender: sender.id,
  e: epoch(number),
});

describe('Leadership.rank', () => {
  const [chloe, ben, dan] = [member(3, 'Chloe'), member(2, 'Ben'), member(4, 'Dan')];
  // Chloe ranks before Ben here, whatever their identifiers.
  const members = [chloe, ben, dan];
  it.each([
    ['every member eligible', [chloe, ben, dan], [chloe, ben, dan]],
    ['the first one not eligible', [ben, dan], [ben, dan]],
    ['only the last one eligible', [dan], [dan]],
    ['none eligible', [], []],
  ])(
    "SC-19, SC-21: gives the eligible members in the members' order, the highest seniority first, with %s",
    (_, eligible, ranked) => {
      const allowed = ids(eligible);
      const given = Leadership.rank(members, (id) => allowed.some((one) => one.equals(id)));
      expect(given.map((id) => id.key)).toEqual(ids(ranked).map((id) => id.key));
    },
  );
});

describe('Leadership.prefers', () => {
  const [ana, ben, chloe, stranger] = [1, 2, 3, 9].map((byte) => member(byte, 'Participant 1'));
  if (ana === undefined || ben === undefined || chloe === undefined || stranger === undefined)
    throw new Error('expected four participants');
  const members = [ana, ben, chloe];
  it.each([
    ['nothing held', true, undefined, started(chloe, 2)],
    ['a higher epoch', true, started(ana, 2), started(chloe, 3)],
    ['a lower epoch', false, started(chloe, 3), started(ana, 2)],
    ['the same epoch from a sender of higher seniority', true, started(chloe, 3), started(ben, 3)],
    ['the same epoch from a sender of lower seniority', false, started(ben, 3), started(chloe, 3)],
    ['the same epoch from the same sender', false, started(ben, 3), started(ben, 3)],
    ['the same epoch from a sender that is no member', true, started(ana, 3), started(stranger, 3)],
    [
      'the same epoch held from a sender that is no member',
      false,
      started(stranger, 3),
      started(ana, 3),
    ],
  ])(
    'SC-19, SC-28: with %s, a started epoch replaces the held one: %s',
    (_, replaces, held, candidate) => {
      expect(Leadership.prefers(held, candidate, members)).toBe(replaces);
    },
  );
});

describe('Leadership.longestSource', () => {
  const [ana, ben, chloe] = [1, 2, 3].map((byte) => member(byte, 'Participant 1').id);
  if (ana === undefined || ben === undefined || chloe === undefined)
    throw new Error('expected three participants');
  const point = (n: number) => new LogPoint(n, new EntryEpoch(Epoch.FIRST, ana));
  const ack = (who: ParticipantId, n: number) => ({ member: who, last: point(n) });
  it.each([
    ['no acknowledgement', [], all, undefined],
    ['no log beyond its own', [ack(ben, 5), ack(chloe, 3)], all, undefined],
    ['the longest log', [ack(ben, 6), ack(chloe, 8)], all, chloe],
    ['the first of two longest logs', [ack(chloe, 8), ack(ben, 8)], all, chloe],
    [
      'the longest log of an eligible member',
      [ack(ben, 6), ack(chloe, 8)],
      (who: ParticipantId) => !who.equals(chloe),
      ben,
    ],
  ])(
    'SC-19, SC-20: with %s, its own log ending at 5, the source is the one given',
    (_, acks, eligible, source) => {
      expect(Leadership.longestSource(acks, point(5), eligible)?.member.key).toBe(source?.key);
    },
  );
});

describe('Leadership.rank after a reconnection', () => {
  const app: AppStep = {
    initialState: () => ({}),
    validate: () => true,
    apply: (state) => state,
    participantsChanged: (state) => state,
  };
  const [ana, ben, chloe] = [member(1, 'Ana'), member(2, 'Ben'), member(3, 'Chloe')];

  /** Ana's session with Ben and Chloe, once Ben was disconnected and came back. */
  function afterBensReturn(): Session {
    let { session } = Session.create(
      new SessionId(new Uint8Array(16).fill(9)),
      'app',
      new AppLimits(1, 8),
      ana,
      app,
    );
    for (const newcomer of [ben, chloe]) {
      const admitted = session.admit(newcomer.id, newcomer.displayName, false, app);
      if (typeof admitted === 'string') throw new Error(admitted);
      session = admitted.session;
    }
    return session.disconnect(ben.id, app).session.readmit(ben.id, false, app).session;
  }

  it("SC-21: the member that comes back is last in the members' order, so the next in rank leads before it", () => {
    const { members } = afterBensReturn();
    expect(members.map(({ displayName }) => displayName.text)).toEqual(['Ana', 'Chloe', 'Ben']);
    const [leader] = Leadership.rank(members, (id) => !id.equals(ana.id));
    expect(leader?.equals(chloe.id)).toBe(true);
  });

  it('SC-21, SC-27: each group ranks its own present members, and has a leader of its own', () => {
    const { members } = afterBensReturn();
    const [anasGroup] = Leadership.rank(members, (id) => id.equals(ana.id));
    const [othersGroup] = Leadership.rank(members, (id) => !id.equals(ana.id));
    expect(anasGroup?.equals(ana.id)).toBe(true);
    expect(othersGroup?.equals(chloe.id)).toBe(true);
  });
});
