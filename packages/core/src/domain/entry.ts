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

/** An app action that the leader numbered (SC-17). */
export interface ActionEntry {
  readonly n: number;
  readonly entryEpoch: EntryEpoch;
  readonly kind: 'action';
  readonly action: Action;
}

/** A newcomer that the leader admitted (SC-04, SC-08). */
export interface ParticipantJoinedEntry {
  readonly n: number;
  readonly entryEpoch: EntryEpoch;
  readonly kind: 'participantJoined';
  readonly subject: ParticipantId;
  readonly displayName: DisplayName;
  /** Whether the member publishes its real address (DR-02). */
  readonly realAddress: boolean;
}

/** A member that left the session (SC-29). */
export interface ParticipantLeftEntry {
  readonly n: number;
  readonly entryEpoch: EntryEpoch;
  readonly kind: 'participantLeft';
  readonly subject: ParticipantId;
}

/** A numbered element of the leader's log (message protocol, Entries). */
export type Entry = ActionEntry | ParticipantJoinedEntry | ParticipantLeftEntry;
