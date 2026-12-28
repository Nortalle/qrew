import { EntryEpoch } from './entry-epoch.ts';
import { Epoch } from './epoch.ts';
import type { ParticipantId } from './participant-id.ts';

/** A place in a log: a sequence number and the entry epoch of its entry. */
export class LogPoint {
  constructor(
    readonly n: number,
    readonly entryEpoch: EntryEpoch,
  ) {}

  /** Before the first entry of a new session: sequence number 0, epoch 1 and the creator. */
  static start(creator: ParticipantId): LogPoint {
    return new LogPoint(0, new EntryEpoch(Epoch.FIRST, creator));
  }

  /**
   * Whether this point ends a longer log than the other: logs of one group
   * grow from the same leaders in order, so the later epoch number, then the
   * higher number, is the longer log (message protocol, Catching up).
   */
  isAfter(other: LogPoint): boolean {
    const [mine, theirs] = [this.entryEpoch.epoch, other.entryEpoch.epoch];
    if (mine.number !== theirs.number) return theirs.isOlderThan(mine);
    return this.n > other.n;
  }

  /** The same point: the same number and the same entry epoch (Session.holds). */
  equals(other: LogPoint): boolean {
    return this.n === other.n && this.entryEpoch.equals(other.entryEpoch);
  }
}
