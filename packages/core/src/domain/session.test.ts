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
