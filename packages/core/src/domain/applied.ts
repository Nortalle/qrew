import type { Entry } from './entry.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

export type DomainEventKind =
  | 'participantJoined'
  | 'participantDisconnected'
  | 'participantCameBack'
  | 'participantLeft'
  | 'leaderChanged'
  | 'actionNumbered'
  | 'actionRefused'
  | 'actionsDiscarded'
  | 'actionsLost';

/** A domain event, as the commands that change the session tell it. */
export interface DomainEvent {
  readonly kind: DomainEventKind;
  /**
   * The member who joined, was disconnected, came back or left, the new
   * leader, the proposer of the action, or this device, whose actions were
   * discarded by a merge or lost in a resync.
   */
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

/**
 * Why a replica refuses an entry, an epoch or a snapshot: an entry whose
 * number is already applied with the same entry epoch (duplicate) or with
 * another (diverged), or that comes after a gap; or a sender of an older
 * epoch than its own (SC-20); or, for a refusal, a sender of an epoch above
 * its own (newerEpoch, P-FILTER-03).
 */
export type EntryRefusal = 'duplicate' | 'diverged' | 'gap' | 'olderEpoch' | 'newerEpoch';
