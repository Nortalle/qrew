import type { EpochStart } from './entry.ts';
import type { GroupSummary } from './group-summary.ts';

export const Branches = {
  /**
   * The branch that two groups keep when they are linked again (D-15): the
   * group with more participants, then the higher epoch, then the leader
   * with the smaller identifier.
   */
  chooseKeptBranch(a: GroupSummary, b: GroupSummary): GroupSummary {
    if (a.size !== b.size) return a.size > b.size ? a : b;
    if (a.epoch.number !== b.epoch.number) return a.epoch.isOlderThan(b.epoch) ? b : a;
    return a.leader.compare(b.leader) <= 0 ? a : b;
  },

  /**
   * The fork point of two logs from their epoch histories (message protocol,
   * Linking groups again): the last sequence number numbered in the same
   * entry epoch, number and leader, in both. It is the number before the
   * first entry epoch that the two histories do not share, the earlier one
   * where each starts a different one; 0 when they share none. When both
   * histories end in the same entry epoch, nothing in them bounds it: the
   * shorter log's last entry is the fork point, which the caller takes.
   */
  forkPoint(a: readonly EpochStart[], b: readonly EpochStart[]): number {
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
    return Math.min(nextFrom(a), nextFrom(b)) - 1;
  },
};
