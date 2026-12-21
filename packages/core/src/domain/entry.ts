import type { Action } from './action.ts';
import type { DisplayName } from './display-name.ts';
import type { EntryEpoch } from './entry-epoch.ts';
import type { ParticipantId } from './participant-id.ts';

/** The first sequence number numbered in an entry epoch (message protocol, Snapshot). */
export interface EpochStart {
  readonly entryEpoch: EntryEpoch;
  readonly from: number;
}

export type EntryKind = Entry['kind'];

/**
 * What every entry carries: its sequence number, its entry epoch, and the
 * entry epoch of the entry before it in the leader's log, or of the log's
 * base (message protocol, Entries; Raft's log matching).
 */
export interface EntryHead {
  readonly n: number;
  readonly entryEpoch: EntryEpoch;
  readonly previous: EntryEpoch;
}

/** An app action that the leader numbered (SC-17). */
export interface ActionEntry extends EntryHead {
  readonly kind: 'action';
  readonly action: Action;
}

/** A newcomer that the leader admitted (SC-04, SC-08). */
export interface ParticipantJoinedEntry extends EntryHead {
  readonly kind: 'participantJoined';
  readonly subject: ParticipantId;
  readonly displayName: DisplayName;
  /** Whether the member publishes its real address (DR-02). */
  readonly realAddress: boolean;
}

/** A member from whom nothing arrived, by any route, for SILENCE_TIMEOUT (SC-22). */
export interface ParticipantDisconnectedEntry extends EntryHead {
  readonly kind: 'participantDisconnected';
  readonly subject: ParticipantId;
}

/** A known member that came back (SC-24, SC-25), or joined the kept branch after a merge (SC-28). */
export interface ParticipantRejoinedEntry extends EntryHead {
  readonly kind: 'participantRejoined';
  readonly subject: ParticipantId;
  /** Whether the member publishes its real address (DR-02). */
  readonly realAddress: boolean;
}

/** A member that left the session (SC-29). */
export interface ParticipantLeftEntry extends EntryHead {
  readonly kind: 'participantLeft';
  readonly subject: ParticipantId;
}

/** A numbered element of the leader's log (message protocol, Entries). */
export type Entry =
  | ActionEntry
  | ParticipantJoinedEntry
  | ParticipantRejoinedEntry
  | ParticipantDisconnectedEntry
  | ParticipantLeftEntry;
