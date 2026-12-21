import type { Entry } from './entry.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

export type DomainEventKind = 'participantJoined' | 'actionNumbered' | 'actionRefused';

/** A domain event, as the commands that change the session tell it. */
export interface DomainEvent {
  readonly kind: DomainEventKind;
  /** The member who joined, or the proposer of the action. */
  readonly participant: ParticipantId;
  /** Why an action was refused. */
  readonly reason?: Refusal;
}

/** The result of a command: the new session, the entry numbered, if any, and the domain events, in order. */
export interface Applied {
  readonly session: Session;
  readonly entry?: Entry;
  readonly events: readonly DomainEvent[];
}

/**
 * Why the session refuses a command: the session is full (SC-12); the
 * proposer's counter was numbered already (DR-03); the app does not run, or
 * its rules refuse the action (SC-18).
 */
export type Refusal = 'full' | 'repeat' | 'paused' | 'rules';

/** Why a replica refuses an entry: its number is already applied, or comes after a gap. */
export type EntryRefusal = 'duplicate' | 'gap';
