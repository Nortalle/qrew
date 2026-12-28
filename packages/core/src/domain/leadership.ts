import type { LogPoint } from './log-point.ts';
import type { Participant } from './participant.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Epoch } from './epoch.ts';

/** An epoch that a member started: its sender and its number. */
export interface StartedEpoch {
  readonly sender: ParticipantId;
  readonly e: Epoch;
}

/** A member's acknowledgement of a new leader's epoch: the last entry of its log. */
export interface Acknowledgement {
  readonly member: ParticipantId;
  readonly last: LogPoint;
}

export const Leadership = {
  /**
   * The members that may lead, in the members' order, the highest seniority
   * first: the first of them leads (SC-19, SC-21).
   */
  rank(
    members: readonly Participant[],
    eligible: (member: ParticipantId) => boolean,
  ): ParticipantId[] {
    return members.filter(({ id }) => eligible(id)).map(({ id }) => id);
  },

  /**
   * Whether a started epoch replaces the one held aside: the higher epoch,
   * then, on the same number, the sender with the higher seniority, one
   * that is no member first (Following a new epoch).
   */
  prefers(
    held: StartedEpoch | undefined,
    started: StartedEpoch,
    members: readonly Participant[],
  ): boolean {
    const rank = (member: ParticipantId) => members.findIndex(({ id }) => id.equals(member));
    return (
      held === undefined ||
      held.e.isOlderThan(started.e) ||
      (held.e.number === started.e.number && rank(started.sender) < rank(held.sender))
    );
  },

  /**
   * The source of a new leader's catching up: of the eligible members'
   * acknowledgements, the first whose log is the longest and goes further
   * than its own; none when no log goes further (Catching up).
   */
  longestSource<A extends Acknowledgement>(
    acks: Iterable<A>,
    own: LogPoint,
    eligible: (member: ParticipantId) => boolean,
  ): A | undefined {
    let longest: A | undefined;
    for (const ack of acks) {
      if (eligible(ack.member) && ack.last.isAfter(longest?.last ?? own)) longest = ack;
    }
    return longest;
  },
};
