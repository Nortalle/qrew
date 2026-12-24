import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import type { Applied, EntryRefusal, Refusal } from './applied.ts';
import type { Entry } from './entry.ts';
import type { Epoch } from './epoch.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

/** A merge's Snapshot adopted: the replica, its proposals already settled, and what the command tells (SC-28). */
export interface Adopted {
  readonly replica: Replica;
  readonly applied: Applied;
}

/**
 * One device's own wrapper around its copy of the session aggregate: its
 * participant identifier, its next proposal counter and its proposals not
 * numbered yet, in the order proposed (DR-03).
 */
export class Replica {
  private constructor(
    readonly self: ParticipantId,
    readonly session: Session,
    readonly nextCounter: number,
    /** This device's actions not numbered yet, in order; none is dropped (DR-03). */
    readonly proposals: readonly Action[],
  ) {}

  static welcome(self: ParticipantId, snapshot: Session): Replica {
    return new Replica(self, snapshot, 1, []);
  }

  /** The replica as the saved record gives it, its next counter and kept proposals included (DR-03, SC-25). */
  static resume(
    self: ParticipantId,
    session: Session,
    nextCounter: number,
    proposals: readonly Action[],
  ): Replica {
    return new Replica(self, session, nextCounter, proposals);
  }

  /** The first kept proposal, the one under way: the next is proposed once it is numbered or refused. */
  get pending(): Action | undefined {
    return this.proposals[0];
  }

  /** A proposal of this device, under its next counter, kept after the earlier ones. */
  propose(payload: AppJson): Replica {
    const action = { proposer: this.self, counter: this.nextCounter, payload };
    return new Replica(this.self, this.session, this.nextCounter + 1, [...this.proposals, action]);
  }

  /**
   * Keeps the session that a command gave, and drops every kept proposal
   * that it shows numbered, whatever command numbered it: its counter is not
   * above this device's last numbered one (DR-03). Drops the pending one
   * when the command refused it (SC-18).
   */
  record(applied: Applied): Replica {
    const self = applied.session.members.find(({ id }) => id.equals(this.self));
    const numbered = self?.lastCounter ?? 0;
    // Only refused gives an actionRefused event, and only for the pending proposal.
    const refused = applied.events.some(({ kind }) => kind === 'actionRefused');
    const kept = this.proposals.slice(refused ? 1 : 0).filter(({ counter }) => counter > numbered);
    return new Replica(this.self, applied.session, this.nextCounter, kept);
  }

  /**
   * A Snapshot that answers a ResyncRequest or an EntriesRequest replaces
   * the session, unless its sender's epoch is older than the session's
   * (SC-20). It tells actionsLost only when the entries it replaces,
   * after the fork point, hold an action of this device's own; recorded,
   * its kept proposals follow it as after any command, record dropping none for that
   * event (DR-03).
   */
  adoptAfterResync(snapshot: Session, sender: Epoch, forkPoint: number): Applied | EntryRefusal {
    if (sender.isOlderThan(this.session.epoch)) return 'olderEpoch';
    const own = this.replaced(forkPoint).some(
      (entry) => entry.kind === 'action' && entry.action.proposer.equals(this.self),
    );
    return {
      session: snapshot,
      events: own ? [{ kind: 'actionsLost', participant: this.self }] : [],
    };
  }

  /**
   * The kept leader's Snapshot after a merge replaces the session, unless
   * its sender's epoch is older than the session's (SC-20). When the
   * entries it replaces, after the fork point, hold an action of this
   * device's own, or any action entry while it keeps proposals, its actions
   * are discarded: it tells actionsDiscarded and drops every kept proposal,
   * proposed on a state that the merge discards (SC-28). Otherwise, with
   * only membership entries after the fork point, discarded silently, or
   * none, its kept proposals follow the snapshot as after a resync (SC-24,
   * SC-25, DR-03). A fork point before its base counts the action kept with
   * the base after it as its own (P-DISCARD-05). The replica given is the
   * one to keep, without record.
   */
  adoptAfterMerge(snapshot: Session, sender: Epoch, forkPoint: number): Adopted | EntryRefusal {
    if (sender.isOlderThan(this.session.epoch)) return 'olderEpoch';
    const actions = this.replaced(forkPoint).flatMap((entry) =>
      entry.kind === 'action' ? [entry.action] : [],
    );
    const own =
      actions.some(({ proposer }) => proposer.equals(this.self)) || this.droppedAction(forkPoint);
    if (own || (actions.length > 0 && this.proposals.length > 0)) {
      const events = [{ kind: 'actionsDiscarded', participant: this.self }] as const;
      const replica = new Replica(this.self, snapshot, this.nextCounter, []);
      return { replica, applied: { session: snapshot, events } };
    }
    const applied = { session: snapshot, events: [] };
    return { replica: this.record(applied), applied };
  }

  /**
   * Whether the action kept with its base comes after the fork point, the
   * fork point then before the base, since that action is never above it:
   * it counts as a discarded action of its own, since the log no longer
   * tells whose it was (P-DISCARD-05).
   */
  private droppedAction(forkPoint: number): boolean {
    const { baseLastAction } = this.session;
    return baseLastAction !== undefined && baseLastAction.n > forkPoint;
  }

  /** The entries of its log after the fork point, which a snapshot replaces. */
  private replaced(forkPoint: number): readonly Entry[] {
    return this.session.log.filter(({ n }) => n > forkPoint);
  }

  /**
   * The leader refused a proposal of this device: refused, if it is the
   * pending one (SC-18), unless the reason is paused while the app is
   * paused: the proposal then stays pending, to be sent again once the app
   * runs (DR-17, D-16). A refusal whose sender's epoch is older than the
   * session's is itself refused (SC-20), and so is one whose sender's epoch
   * is above it: a leader that resumed refuses in an epoch that this device
   * does not follow, and its proposal stays pending for the leader it
   * follows next (P-FILTER-03).
   */
  refused(counter: number, reason: Refusal, sender: Epoch): Applied | EntryRefusal {
    if (sender.isOlderThan(this.session.epoch)) return 'olderEpoch';
    if (this.session.epoch.isOlderThan(sender)) return 'newerEpoch';
    const kept = reason === 'paused' && this.session.isPaused();
    const pending = !kept && this.pending?.counter === counter;
    return {
      session: this.session,
      events: pending ? [{ kind: 'actionRefused', participant: this.self, reason }] : [],
    };
  }
}
