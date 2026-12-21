import type { Epoch } from './epoch.ts';
import type { ParticipantId } from './participant-id.ts';

/**
 * The epoch in which an entry was numbered and the leader that numbered it
 * (message protocol, Identifiers and values): two leaders can start the same
 * epoch number, and their entries then have different entry epochs.
 */
export class EntryEpoch {
  constructor(
    readonly epoch: Epoch,
    readonly leader: ParticipantId,
  ) {}

  /** The same entry epoch: both the epoch number and the leader are the same. */
  equals(other: EntryEpoch): boolean {
    return this.epoch.number === other.epoch.number && this.leader.compare(other.leader) === 0;
  }
}
