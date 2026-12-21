import type { Entry } from './entry.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

export type DomainEventKind = 'participantJoined';

/** A domain event, as the commands that change the session tell it. */
export interface DomainEvent {
  readonly kind: DomainEventKind;
  readonly participant: ParticipantId;
}

/** The result of a command: the new session, the entry numbered, if any, and the domain events, in order. */
export interface Applied {
  readonly session: Session;
  readonly entry?: Entry;
  readonly events: readonly DomainEvent[];
}

/** Why the session refuses a command (SC-12). */
export type Refusal = 'full';

/** Why a replica refuses an entry: its number is already applied, or comes after a gap. */
export type EntryRefusal = 'duplicate' | 'gap';
