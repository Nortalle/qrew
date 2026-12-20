import type { DisplayName } from './display-name.ts';
import type { Epoch } from './epoch.ts';
import type { ParticipantId } from './participant-id.ts';

/** The first sequence number that an epoch numbered (message protocol, Snapshot). */
export interface EpochStart {
  readonly epoch: Epoch;
  readonly from: number;
}

export type EntryKind = 'participantJoined';

/** A numbered element of the leader's log (message protocol, Entries). */
export interface Entry {
  readonly n: number;
  readonly epoch: Epoch;
  readonly kind: EntryKind;
  readonly subject: ParticipantId;
  readonly displayName: DisplayName;
  /** Whether the member publishes its real address (DR-02). */
  readonly realAddress: boolean;
}
