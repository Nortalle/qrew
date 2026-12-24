import type { EpochStart } from './entry.ts';
import { Epoch } from './epoch.ts';
import { type GroupSummary, lists } from './group-summary.ts';
import type { ParticipantId } from './participant-id.ts';

/**
 * What a device does once its leader's summary and its partner's decide a
 * merge (message protocol, Linking groups again, steps 1 to 4), above being
 * the higher epoch of the two summaries: in neither summary, it leads its
 * group of one above the merge's epoch (leadAlone); it leads the kept
 * branch and starts the merge's epoch (keepOwnBranch); its own leader leads
 * the kept branch, whose epoch it follows as any, outsiders being the other
 * summary's members that its own does not list (followKeptOwnLeader); of
 * the other branch only, it follows the kept leader and awaits its merge
 * Snapshot (decidedAgainst); in both summaries, it counts in the kept
 * leader's own list and awaits no merge Snapshot (inBoth).
 */
export type MergeOutcome = { readonly above: Epoch } & (
  | { readonly kind: 'leadAlone' }
  | { readonly kind: 'keepOwnBranch' }
  | { readonly kind: 'followKeptOwnLeader'; readonly outsiders: readonly ParticipantId[] }
  | { readonly kind: 'decidedAgainst'; readonly keptLeader: ParticipantId }
  | { readonly kind: 'inBoth'; readonly keptLeader: ParticipantId }
);

/** The entry epoch of entry n that the history gives, none before its first start. */
const epochAt = (history: readonly EpochStart[], n: number) =>
  history.findLast(({ from }) => from <= n)?.entryEpoch;

export const Branches = {
  /**
   * The branch that two groups keep when they are linked again (D-15): the
   * group with more participants (more members), then the later last
   * action entry (higher epoch number, then higher sequence number; none
   * last), so that an epoch that numbered no action never discards the
   * other group's actions, then the higher epoch, then the leader with the
   * smaller identifier.
   */
  chooseKeptBranch(a: GroupSummary, b: GroupSummary): GroupSummary {
    const [sizeA, sizeB] = [a.members.length, b.members.length];
    if (sizeA !== sizeB) return sizeA > sizeB ? a : b;
    if (a.lastAction === undefined || b.lastAction === undefined) {
      if (a.lastAction !== b.lastAction) return a.lastAction === undefined ? b : a;
    } else if (!a.lastAction.equals(b.lastAction)) {
      if (a.lastAction.isAfter(b.lastAction)) return a;
      if (b.lastAction.isAfter(a.lastAction)) return b;
    }
    if (a.epoch.number !== b.epoch.number) return a.epoch.isOlderThan(b.epoch) ? b : a;
    return a.leader.compare(b.leader) <= 0 ? a : b;
  },

  /**
   * The summary that pairs with a leader's own (message protocol, Linking
   * groups again, pairs): when its own names no partner, one that names
   * that leader; otherwise the summary of the partner it names, which
   * names it or none.
   */
  partner(own: GroupSummary, summaries: readonly GroupSummary[]): GroupSummary | undefined {
    return summaries.find(
      (one) =>
        one !== own &&
        (own.to === undefined
          ? one.to?.equals(own.leader) === true
          : one.leader.equals(own.to) && (one.to === undefined || one.to.equals(own.leader))),
    );
  },

  /**
   * What this device does once its leader's summary and the partner's pair
   * (steps 1 to 4): in neither, it leads alone; then the kept branch decides
   * (chooseKeptBranch) whether it leads it, follows its own leader in it, or
   * follows the other leader, from the other branch or from both.
   */
  decide(own: GroupSummary, other: GroupSummary, self: ParticipantId): MergeOutcome {
    const above = Epoch.max(own.epoch, other.epoch);
    if (!lists(own, self) && !lists(other, self)) return { kind: 'leadAlone', above };
    const kept = Branches.chooseKeptBranch(own, other);
    if (kept.leader.equals(self)) return { kind: 'keepOwnBranch', above };
    if (kept === own) {
      const outsiders = other.members.flatMap(({ participant }) =>
        lists(own, participant) ? [] : [participant],
      );
      return { kind: 'followKeptOwnLeader', above, outsiders };
    }
    const keptLeader = other.leader;
    return lists(other, self)
      ? { kind: 'inBoth', above, keptLeader }
      : { kind: 'decidedAgainst', above, keptLeader };
  },

  /**
   * The fork point of two logs from their epoch histories and last sequence
   * numbers (message protocol, Linking groups again): the last sequence
   * number numbered in the same entry epoch, number and leader, in both. It
   * is the number before the first entry epoch that the two histories do
   * not share, the earlier one where each starts a different one, and no
   * more than either log's last: the shorter log's last when both end in
   * the same entry epoch; 0 when no number that both cover has the same
   * entry epoch. Each history keeps its latest MAX_HISTORY starts, so the
   * two may start at different numbers: a number counts only where both
   * cover it (P-FORK-04).
   */
  forkPoint(
    a: readonly EpochStart[],
    aLast: number,
    b: readonly EpochStart[],
    bLast: number,
  ): number {
    const last = Math.min(aLast, bLast);
    const shared = (n: number) => {
      const own = epochAt(a, n);
      const other = epochAt(b, n);
      return own !== undefined && other !== undefined && own.equals(other);
    };
    // The entry epochs at n change only after a start, so the last shared number is a start's from - 1, or the last.
    const ends = [...a, ...b].map(({ from }) => from - 1);
    return Math.max(0, ...[...ends, last].filter((n) => n >= 1 && n <= last && shared(n)));
  },
};
