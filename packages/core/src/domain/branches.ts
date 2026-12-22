import type { EpochStart } from './entry.ts';
import type { GroupSummary } from './group-summary.ts';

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
   * The fork point of two logs from their epoch histories and last sequence
   * numbers (message protocol, Linking groups again): the last sequence
   * number numbered in the same entry epoch, number and leader, in both. It
   * is the number before the first entry epoch that the two histories do
   * not share, the earlier one where each starts a different one, and no
   * more than either log's last: the shorter log's last when both end in
   * the same entry epoch; 0 when they share none.
   */
  forkPoint(
    a: readonly EpochStart[],
    aLast: number,
    b: readonly EpochStart[],
    bLast: number,
  ): number {
    const shared = a.findIndex((start, at) => {
      const other = b[at];
      return (
        other === undefined ||
        !start.entryEpoch.equals(other.entryEpoch) ||
        start.from !== other.from
      );
    });
    const common = shared === -1 ? a.length : shared;
    if (common === 0) return 0;
    const nextFrom = (history: readonly EpochStart[]) =>
      history[common]?.from ?? Number.POSITIVE_INFINITY;
    return Math.min(nextFrom(a) - 1, nextFrom(b) - 1, aLast, bLast);
  },
};
