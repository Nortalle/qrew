import { describe, expect, it } from 'vitest';
import { AppLimits } from '../domain/app-limits.ts';
import type { AppStep } from '../domain/app-step.ts';
import { DisplayName } from '../domain/display-name.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { encodeReplica } from './replica-encoding.ts';

const self = new ParticipantId(new Uint8Array(16).fill(1));
const ana = new Participant(self, DisplayName.of('Ana') ?? fail('a valid name'), 'connected');
const app: AppStep = {
  initialState: () => ({ actions: [] }),
  validate: () => true,
  apply: (state) => state,
};

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

function replica(min: number): Replica {
  const { session } = Session.create(
    new SessionId(new Uint8Array(16).fill(2)),
    'test-app',
    new AppLimits(min, 8),
    ana,
    app,
  );
  return Replica.welcome(self, session);
}

describe('encodeReplica', () => {
  it("DR-16: gives the participant's identifier and the session's as 22 base64url characters", () => {
    const encoded = JSON.parse(encodeReplica(replica(1)));
    expect(encoded.self).toBe('AQEBAQEBAQEBAQEBAQEBAQ');
    expect(encoded.session).toBe('AgICAgICAgICAgICAgICAg');
  });

  it("DR-16: gives the snapshot's fields as JSON, for the Storage port (message protocol, Snapshot)", () => {
    expect(JSON.parse(encodeReplica(replica(1)))).toEqual({
      self: 'AQEBAQEBAQEBAQEBAQEBAQ',
      session: 'AgICAgICAgICAgICAgICAg',
      app: 'test-app',
      members: [{ id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', status: 'connected' }],
      leader: 'AQEBAQEBAQEBAQEBAQEBAQ',
      started: true,
      appState: { actions: [] },
    });
  });

  it('SC-02: leaves the app state out while the app has not started', () => {
    const encoded = JSON.parse(encodeReplica(replica(2)));
    expect(encoded.started).toBe(false);
    expect(encoded).not.toHaveProperty('appState');
  });
});
