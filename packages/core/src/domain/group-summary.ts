import type { DisplayName } from './display-name.ts';
import type { EpochStart } from './entry.ts';
import type { Epoch } from './epoch.ts';
import type { LogPoint } from './log-point.ts';
import type { ParticipantId } from './participant-id.ts';

/**
 * A member of a group summary, with what participant-joined needs when the
 * kept replica does not hold it (message protocol, Group summary; Linking
 * groups again, step 4).
 */
export interface GroupMember {
  readonly participant: ParticipantId;
  readonly displayName: DisplayName;
  /** Whether its device publishes a local address (DR-02). */
  readonly realAddress: boolean;
}

/** What a group tells of itself when two groups are linked again (message protocol, Group summary). */
export interface GroupSummary {
  /**
   * The participants that follow the group's leader in its epoch and that it
   * reaches, itself included, in seniority order: their number is the
   * group's size for D-15.
   */
  readonly members: readonly GroupMember[];
  readonly epoch: Epoch;
  /** The other leader of the merge that the summary is sent for, its partner; none in a JoinRequest's. */
  readonly to?: ParticipantId;
  readonly leader: ParticipantId;
  readonly lastSequence: number;
  /** The epoch history of the group's log, oldest first. */
  readonly history: readonly EpochStart[];
  /** The last action entry of the group's log, absent when it holds none: D-15's second criterion. */
  readonly lastAction?: LogPoint;
  /** Members that left in this group since its epoch history diverged. */
  readonly left: readonly ParticipantId[];
}

/** Whether the summary lists the participant among its members. */
export const lists = (summary: GroupSummary, member: ParticipantId): boolean =>
  summary.members.some(({ participant }) => participant.equals(member));

/** Whether two summaries have the same epoch, leader and last sequence number: a merge's repeat. */
export const sameGroup = (one: GroupSummary, other: GroupSummary): boolean =>
  one.epoch.number === other.epoch.number &&
  one.leader.equals(other.leader) &&
  one.lastSequence === other.lastSequence;

/**
 * What Session.mergeAdmission gives the kept leader of a merge (message
 * protocol, Linking groups again, step 4): the other summary's members that
 * its replica holds, for participant-rejoined; those it does not hold, for
 * participant-joined, a default name already used replaced; and the newest
 * of those over the app's maximum, which EpochStarted's refused names.
 */
export interface MergeAdmission {
  readonly rejoined: readonly ParticipantId[];
  readonly joined: readonly GroupMember[];
  readonly refused: readonly ParticipantId[];
}
