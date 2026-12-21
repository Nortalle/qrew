import type { EpochStart } from './entry.ts';
import type { Epoch } from './epoch.ts';
import type { LogPoint } from './log-point.ts';
import type { ParticipantId } from './participant-id.ts';

/** What a group tells of itself when two groups are linked again (message protocol, Group summary). */
export interface GroupSummary {
  /** The participants that follow the group's leader in its epoch and that it reaches, itself included. */
  readonly size: number;
  readonly epoch: Epoch;
  readonly leader: ParticipantId;
  readonly lastSequence: number;
  /** The epoch history of the group's log, oldest first. */
  readonly history: readonly EpochStart[];
  /** The last action entry of the group's log, absent when it holds none: D-15's second criterion. */
  readonly lastAction?: LogPoint;
  /** Members that left in this group since its epoch history diverged. */
  readonly left: readonly ParticipantId[];
}
