import { describe, expect, it } from 'vitest';
import { AppLimits } from '../domain/app-limits.ts';
import type { AppStep } from '../domain/app-step.ts';
import type { Applied } from '../domain/applied.ts';
import { DisplayName } from '../domain/display-name.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { LogPoint } from '../domain/log-point.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { Invalid } from './connection-data.ts';
import { decodeReplica, encodeReplica } from './replica-encoding.ts';

const self = new ParticipantId(new Uint8Array(16).fill(1));
const ben = new ParticipantId(new Uint8Array(16).fill(3));
const ana = new Participant(self, DisplayName.of('Ana') ?? fail('a valid name'), 'connected');
const app: AppStep = {
  initialState: () => ({ actions: [] }),
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (state) => state,
};
const limits = (appId: string) => (appId === 'test-app' ? new AppLimits(1, 8) : undefined);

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

const sessionOf = (applied: Applied | string): Session =>
  typeof applied === 'string' ? fail(`no refusal, got ${applied}`) : applied.session;

/** Ana's session with Ben admitted, an action of each numbered, then a new epoch of Ana's and Ben disconnected. */
function played(): Replica {
  const proposed = replica(1).propose('one');
  let session = proposed.session;
  session = sessionOf(session.admit(ben, DisplayName.of('Ben'), true, app));
  session = sessionOf(session.number(proposed.pending ?? fail('a proposal'), app));
  session = sessionOf(session.number({ proposer: ben, counter: 1, payload: 'two' }, app));
  session = sessionOf(session.startEpoch(self, session.epoch));
  session = sessionOf(session.disconnect(ben, app));
  return proposed.record({ session, events: [] });
}

const decoded = (text: string): Replica => {
  const found = decodeReplica(text, limits);
  return found instanceof Invalid ? fail(`a replica, got ${found.reason}`) : found;
};

describe('encodeReplica', () => {
  it("DR-16: gives the participant's identifier and the session's as 22 base64url characters", () => {
    const encoded = JSON.parse(encodeReplica(replica(1)));
    expect(encoded.self).toBe('AQEBAQEBAQEBAQEBAQEBAQ');
    expect(encoded.session).toBe('AgICAgICAgICAgICAgICAg');
  });

  it("DR-16: gives the snapshot's fields, its base, its log, its next counter and proposals as JSON, for the Storage port (message protocol, Snapshot)", () => {
    expect(JSON.parse(encodeReplica(replica(1)))).toEqual({
      self: 'AQEBAQEBAQEBAQEBAQEBAQ',
      session: 'AgICAgICAgICAgICAgICAg',
      app: 'test-app',
      members: [
        {
          id: 'AQEBAQEBAQEBAQEBAQEBAQ',
          displayName: 'Ana',
          status: 'connected',
          counter: 0,
          realAddress: false,
        },
      ],
      epoch: 1,
      leader: 'AQEBAQEBAQEBAQEBAQEBAQ',
      lastSequence: 0,
      lastEntryEpoch: { epoch: 1, leader: 'AQEBAQEBAQEBAQEBAQEBAQ' },
      lastAction: null,
      history: [],
      started: true,
      appState: { actions: [] },
      base: { n: 0, epoch: { epoch: 1, leader: 'AQEBAQEBAQEBAQEBAQEBAQ' } },
      baseLastAction: null,
      log: [],
      nextCounter: 1,
      proposals: [],
    });
  });

  it('SC-02: leaves the app state out while the app has not started', () => {
    const encoded = JSON.parse(encodeReplica(replica(2)));
    expect(encoded.started).toBe(false);
    expect(encoded).not.toHaveProperty('appState');
  });

  it("DR-15: keeps the base's `baseLastAction`, present or none", () => {
    expect(JSON.parse(encodeReplica(replica(1))).baseLastAction).toBeNull();
    const { session } = replica(1);
    const { id, appId, limits: own, epoch, leader, members, last, history, appState } = session;
    const baseLastAction = new LogPoint(3, new EntryEpoch(Epoch.FIRST, self));
    const parts = { id, appId, limits: own, epoch, leader, members, last, history, appState };
    const welcomed = Replica.welcome(self, Session.restore({ ...parts, baseLastAction }));
    expect(JSON.parse(encodeReplica(welcomed)).baseLastAction).toEqual({
      n: 3,
      epoch: { epoch: 1, leader: 'AQEBAQEBAQEBAQEBAQEBAQ' },
    });
  });
});

describe('decodeReplica', () => {
  it('DR-03: the record keeps `nextCounter` and the kept proposals in order', () => {
    const kept = played().propose('three').propose('four');
    const again = decoded(encodeReplica(kept));
    expect(again.nextCounter).toBe(4);
    expect(again.proposals.map(({ counter, payload }) => [counter, payload])).toEqual([
      [2, 'three'],
      [3, 'four'],
    ]);
    expect(again.proposals.every(({ proposer }) => proposer.compare(self) === 0)).toBe(true);
  });

  it("DR-15: a replica decoded from the record gives the same `summary`, which a resumed device's merge needs", () => {
    const kept = played();
    const again = decoded(encodeReplica(kept));
    expect(again.session.summary([self])).toEqual(kept.session.summary([self]));
    expect(again.session.log).toEqual(kept.session.log);
    expect(again.session.base).toEqual(kept.session.base);
    expect(again.session.members).toEqual(kept.session.members);
    expect(again.self).toEqual(self);
    expect(encodeReplica(again)).toBe(encodeReplica(kept));
  });

  it("DR-15: keeps the base's `baseLastAction` of a session restored from a snapshot", () => {
    const { session } = played();
    const { id, appId, limits: own, epoch, leader, members, last, history, appState } = session;
    const baseLastAction = new LogPoint(2, new EntryEpoch(Epoch.FIRST, self));
    const parts = { id, appId, limits: own, epoch, leader, members, last, history, appState };
    const restored = Replica.welcome(self, Session.restore({ ...parts, baseLastAction }));
    const again = decoded(encodeReplica(restored));
    expect(again.session.baseLastAction).toEqual(baseLastAction);
    expect(again.session.summary([self])).toEqual(restored.session.summary([self]));
  });

  it("DR-10: gives the app's limits from the device's own app, and Invalid for an app it does not have", () => {
    expect(decoded(encodeReplica(played())).session.limits).toEqual(new AppLimits(1, 8));
    expect(decodeReplica(encodeReplica(played()), () => undefined)).toBeInstanceOf(Invalid);
  });

  it.each([
    ['text that is no JSON', '{'],
    [
      'a record as slice 4 writes it',
      JSON.stringify({
        self: 'AQEBAQEBAQEBAQEBAQEBAQ',
        session: 'AgICAgICAgICAgICAgICAg',
        app: 'test-app',
        members: [{ id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', status: 'connected' }],
        leader: 'AQEBAQEBAQEBAQEBAQEBAQ',
        started: true,
        appState: { actions: [] },
      }),
    ],
  ])('DR-10: gives Invalid for %s', (_, text) => {
    expect(decodeReplica(text, limits)).toBeInstanceOf(Invalid);
  });

  it.each([
    ['a participant that is not a member', { self: 'BAQEBAQEBAQEBAQEBAQEBA' }],
    [
      'a log that does not start after its base',
      { base: { n: 1, epoch: { epoch: 1, leader: 'AQEBAQEBAQEBAQEBAQEBAQ' } } },
    ],
    ["a last entry that is not the log's", { lastSequence: 3 }],
    ['a proposal of a counter not below the next', { nextCounter: 2 }],
    [
      'proposals out of order',
      {
        proposals: [
          { counter: 3, action: 'b' },
          { counter: 2, action: 'a' },
        ],
      },
    ],
    [
      'a proposal already numbered',
      {
        proposals: [
          { counter: 1, action: 'a' },
          { counter: 3, action: 'b' },
        ],
      },
    ],
  ])('DR-10: gives Invalid for a record with %s', (_, change) => {
    const record = { ...JSON.parse(encodeReplica(played().propose('a').propose('b'))), ...change };
    expect(decodeReplica(JSON.stringify(record), limits)).toBeInstanceOf(Invalid);
  });
});
