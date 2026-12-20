import { Epoch } from './epoch.ts';

/** A place in the leader's log: a sequence number and the epoch that numbered it. */
export class LogPoint {
  /** Before the first entry of a new session. */
  static readonly START = new LogPoint(0, Epoch.FIRST);

  constructor(
    readonly n: number,
    readonly epoch: Epoch,
  ) {}
}
