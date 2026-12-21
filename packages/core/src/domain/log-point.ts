import { Epoch } from './epoch.ts';

/** A place in the leader's log: a sequence number and the epoch that numbered it. */
export class LogPoint {
  /** Before the first entry of a new session. */
  static readonly START = new LogPoint(0, Epoch.FIRST);

  constructor(
    readonly n: number,
    readonly epoch: Epoch,
  ) {}

  /**
   * Whether this point ends a longer log than the other: logs of one group
   * grow from the same leaders in order, so the later entry epoch, then the
   * higher number, is the longer log (message protocol, Catching up).
   */
  isAfter(other: LogPoint): boolean {
    if (this.epoch.number !== other.epoch.number) return other.epoch.isOlderThan(this.epoch);
    return this.n > other.n;
  }
}
