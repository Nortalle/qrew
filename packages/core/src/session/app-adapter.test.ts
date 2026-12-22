import type { AppContract, Json, ParticipantsChanged } from '@qrew/sdk';
import { describe, expect, it } from 'vitest';
import type { DomainEvent } from '../domain/applied.ts';
import { DisplayName } from '../domain/display-name.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { Participant } from '../domain/participant.ts';
import { AppAdapter } from './app-adapter.ts';

function fail(what: string): never {
  throw new Error(`expected ${what}`);
}

const member = (byte: number, text: string, status: 'connected' | 'disconnected' = 'connected') =>
  new Participant(
    new ParticipantId(new Uint8Array(16).fill(byte)),
    DisplayName.of(text) ?? fail('a display name'),
    status,
  );

/** A minimal app, defined here, whose participantsChanged returns what it was told. */
const app: AppContract<Json> = {
  id: 'minimal',
  name: 'name',
  minParticipants: 1,
  maxParticipants: 8,
  messages: { en: { name: 'Minimal' }, fr: { name: 'Minimal' } },
  initialState: () => null,
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (_state, event: ParticipantsChanged) => ({
    kind: event.kind,
    participant: { ...event.participant },
    participants: event.participants.map((one) => ({ ...one })),
  }),
};

/** What the adapter tells the app of this domain event. */
const told = (kind: DomainEvent['kind'], subject: Participant, members: Participant[]) =>
  new AppAdapter(app).participantsChanged(
    null,
    { kind, participant: subject.id },
    subject,
    members,
  );

describe('AppAdapter.participantsChanged', () => {
  const ana = member(1, 'Ana');
  const ben = member(2, 'Ben', 'disconnected');

  it.each([
    ['participantJoined', 'joined'],
    ['participantCameBack', 'cameBack'],
    ['participantDisconnected', 'disconnected'],
    ['participantLeft', 'left'],
  ] as const)(
    'SC-35: tells the app %s as %s, the participant and the participants as the app sees them, with opaque identifiers',
    (domain, kind) => {
      expect(told(domain, ben, [ana, ben])).toEqual({
        kind,
        participant: { id: 'AgICAgICAgICAgICAgICAg', displayName: 'Ben', connected: false },
        participants: [
          { id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', connected: true },
          { id: 'AgICAgICAgICAgICAgICAg', displayName: 'Ben', connected: false },
        ],
      });
    },
  );

  it('SC-35: a domain event that is no participant change leaves the state as it is', () => {
    expect(told('actionNumbered', ana, [ana])).toBeNull();
  });
});
