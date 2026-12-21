import type { Participant } from './participant.ts';
import type { ParticipantId } from './participant-id.ts';

export const Leadership = {
  /**
   * The participant that leads among those present, given in the members'
   * order: the first, whose seniority is the highest (SC-19, SC-21).
   */
  chooseLeader(present: readonly [Participant, ...Participant[]]): ParticipantId {
    return present[0].id;
  },
};
