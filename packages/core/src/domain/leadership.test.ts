import { describe, expect, it } from 'vitest';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import { DisplayName } from './display-name.ts';
import { Leadership } from './leadership.ts';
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

describe('Leadership.chooseLeader', () => {
  it("SC-19, SC-21: chooses the present participant with the highest seniority, the first in the members' order", () => {
    // Chloe ranks before Ben here, whatever their identifiers.
    const chloe = member(3, 'Chloe');
    const ben = member(2, 'Ben');
    expect(Leadership.chooseLeader([chloe, ben]).compare(chloe.id)).toBe(0);
    expect(Leadership.chooseLeader([ben]).compare(ben.id)).toBe(0);
  });
});

describe('Leadership.chooseLeader after a reconnection', () => {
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
    const [, second, ...rest] = members;
    if (second === undefined) throw new Error('expected Chloe');
    expect(Leadership.chooseLeader([second, ...rest]).compare(chloe.id)).toBe(0);
  });

  it('SC-21, SC-27: each group ranks its own present members, and has a leader of its own', () => {
    const { members } = afterBensReturn();
    const [first, second, third] = members;
    if (first === undefined || second === undefined || third === undefined)
      throw new Error('members');
    expect(Leadership.chooseLeader([first]).compare(ana.id)).toBe(0);
    expect(Leadership.chooseLeader([second, third]).compare(chloe.id)).toBe(0);
  });
});
