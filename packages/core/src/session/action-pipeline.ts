import type { Action } from '../domain/action.ts';
import { Branches } from '../domain/branches.ts';
import type { AppJson } from '../domain/app-json.ts';
import type { DomainEvent, EntryRefusal, Refusal } from '../domain/applied.ts';
import type { Entry } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import type { Epoch } from '../domain/epoch.ts';
import { LogPoint } from '../domain/log-point.ts';
import { type ParticipantId, ParticipantMap } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';
import { Session } from '../domain/session.ts';
import type { LinkId } from '../ports/transport.ts';
import { fitsInMessage } from '../protocol/codec.ts';
import type {
  ActionRefusedBody,
  EntriesBody,
  HeartbeatBody,
  JoinRequestBody,
  LastEntryBody,
  ProposeActionBody,
  Snapshot,
} from '../protocol/messages.ts';
import type { AppAdapter } from './app-adapter.ts';
import type { MeshRunner } from './mesh-runner.ts';

/** A proposal or a join request that a new leader keeps aside until it has caught up. */
type KeptAside =
  | { readonly sender: ParticipantId; readonly body: ProposeActionBody }
  | { readonly link: LinkId; readonly body: JoinRequestBody };

/** What the action pipeline asks of the session logic. */
export interface PipelineHost {
  /** This device's replica, once it is a member. */
  replica(): Replica | undefined;
  /** The session's app, once there is a session. */
  app(): AppAdapter | undefined;
  /** This device leads an epoch and has not caught up yet (Catching up). */
  catchingUp(): boolean;
  /**
   * The replica that a command gave becomes this device's and is saved; the
   * domain events that the screens show are told there, then the state is shown.
   */
  keep(replica: Replica, events: readonly DomainEvent[]): void;
}

/**
 * Admission and the leader's order: the leader admits newcomers and numbers
 * the actions that the app's rules accept, and sends each entry to everyone
 * it reaches; every follower applies the leader's entries in order. A
 * participant keeps its proposals in order and has them numbered one at a
 * time (SC-03 to SC-05, SC-07, SC-08, SC-17, SC-18, DR-03).
 */
export class ActionPipeline {
  /**
   * On the leader, the last counter refused to each proposer and its reason,
   * by proposer: a repeat of it gets the same answer (DR-03).
   */
  private readonly lastRefusals = new ParticipantMap<ActionRefusedBody>();
  /**
   * On a new leader that has not caught up, the proposals and join requests
   * that reached it, resends included, in their order of arrival (message
   * protocol, Catching up).
   */
  private keptAside: KeptAside[] = [];
  /**
   * On a follower, its pending proposal was refused with paused: it goes
   * again, with the same counter, once an entry or a Snapshot shows the
   * app running (DR-17).
   */
  private refusedPaused = false;
  /** On a follower, its leader's entries kept aside after a gap or a diverged log, until a resync fills it. */
  private afterGap: { readonly entry: Entry; readonly e: Epoch }[] = [];
  /** A ResyncRequest is under way: another goes only after its answer, or on the leader's Heartbeat. */
  private resyncing = false;
  /** The last entry that the latest Heartbeat of the leader it follows shows, and that leader. */
  private leaderLast: { readonly leader: ParticipantId; readonly n: number } | undefined;
  /** Its log diverged from its leader's: every later entry is kept aside until the Snapshot (F12). */
  private diverged = false;
  /**
   * A merge kept the other group's branch: the kept leader's entries are
   * kept aside, with no ResyncRequest and no proposal sent, until its merge
   * Snapshot (Linking groups again, step 4).
   */
  private mergeWait = false;

  constructor(
    private readonly mesh: MeshRunner,
    private readonly host: PipelineHost,
  ) {}

  /**
   * This device's app proposes an action: kept after its earlier
   * proposals, under its next counter, and dropped by none (DR-03). Only the
   * first is under way: it goes now if there was none before it.
   */
  propose(payload: AppJson): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const proposed = replica.propose(payload);
    this.host.keep(proposed, []);
    if (replica.pending === undefined) this.underWay();
  }

  /**
   * The leader takes a participant's proposal: a repeat of a counter already
   * numbered is dropped (DR-03); a refused one is answered with ActionRefused
   * (SC-18), and so is a resend of the last one refused to that proposer,
   * without asking the app's rules again (DR-03); an accepted one is
   * numbered and sent to everyone (SC-17).
   */
  proposal(sender: ParticipantId, proposed: ProposeActionBody): void {
    const replica = this.host.replica();
    if (replica?.session.leader.equals(replica.self) !== true) return;
    if (this.host.catchingUp()) {
      this.keptAside.push({ sender, body: proposed });
      return;
    }
    const { counter, action } = proposed;
    const last = this.lastRefusals.get(sender);
    if (last?.counter === counter) {
      this.mesh.sendTo(sender, { t: 'ActionRefused', body: last });
      return;
    }
    const refusal = this.number(replica, { proposer: sender, counter, payload: action });
    if (refusal === 'rules' || refusal === 'paused') {
      const body = { counter, reason: refusal };
      // A proposal refused while paused comes again once the app runs, to be validated then (DR-17).
      if (refusal === 'rules') this.lastRefusals.set(sender, body);
      this.mesh.sendTo(sender, { t: 'ActionRefused', body });
    }
  }

  /**
   * This device leaves (SC-29): the proposals and join requests kept aside
   * and the refusals kept go, so that a session joined next keeps none of
   * them; its own kept proposals go with the replica.
   */
  forget(): void {
    this.keptAside = [];
    this.lastRefusals.clear();
    this.refusedPaused = false;
    this.afterGap = [];
    this.resyncing = false;
    this.diverged = false;
    this.mergeWait = false;
    this.leaderLast = undefined;
  }

  /** A merge kept the other group's branch: this device waits for its merge Snapshot (step 4). */
  awaitMerge(): void {
    this.mergeWait = true;
    this.resyncing = false;
    this.diverged = false;
  }

  /**
   * The merge was abandoned, its kept leader gone before its merge
   * Snapshot: the entries kept aside from that leader are dropped, and this
   * device goes on with its own log (Linking groups again, step 4).
   */
  mergeAbandoned(): void {
    this.mergeWait = false;
    this.resyncing = false;
    this.diverged = false;
    this.afterGap = [];
  }

  /**
   * Its merge Snapshot was adopted: the entries kept aside that follow it
   * are applied, a gap left resynced, and its pending proposal, if kept,
   * goes to the kept leader that it follows (step 5, DR-03).
   */
  merged(): void {
    this.mergeWait = false;
    this.resyncing = false;
    this.diverged = false;
    const last = this.host.replica()?.session.last.n ?? 0;
    this.afterGap = this.afterGap.filter(({ entry }) => entry.n > last);
    this.keptAside = [];
    this.lastRefusals.clear();
    this.refusedPaused = false;
    const replica = this.host.replica();
    if (replica !== undefined) this.routeChanged(replica.session.leader);
    this.applyKeptAside();
    if (this.afterGap.length > 0) this.requestResync();
  }

  /**
   * This device's route to the member changed or appeared: if the member is
   * the leader it follows, the pending proposal goes again, with the same
   * counter, since one in flight on a link that closed may be lost and one
   * that found no route goes now. The leader drops a repeat and answers a
   * resend of the last one it refused; no retry timer (DR-03).
   */
  routeChanged(member: ParticipantId): void {
    const replica = this.host.replica();
    const pending = replica?.pending;
    if (replica === undefined || pending === undefined || this.mergeWait) return;
    const { leader } = replica.session;
    if (leader.equals(member) && !leader.equals(replica.self)) {
      this.send(leader, pending);
    }
  }

  /**
   * The leader admits a newcomer, sends its participant-joined entry to the
   * other members, and welcomes it with the session by the link its request
   * came on; a repeated request, whose Welcome was lost, gets the same
   * Welcome (SC-03 to SC-05, SC-07, SC-08).
   */
  admit(link: LinkId, body: JoinRequestBody): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    if (this.host.catchingUp()) {
      this.keptAside.push({ link, body });
      return;
    }
    const { participant, displayName, realAddress } = body;
    let welcomed = replica;
    if (!replica.session.members.some(({ id }) => id.equals(participant))) {
      const applied = replica.session.admit(participant, displayName, realAddress, app);
      if (applied === 'full') {
        // The newcomer knows neither the app nor its limits before Welcome (SC-12).
        const max = replica.session.limits.max;
        this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'full', max } }, participant);
        return;
      }
      if (typeof applied === 'string' || applied.entry === undefined) return;
      welcomed = replica.record(applied);
      this.host.keep(welcomed, applied.events);
      // The newcomer learns it from Welcome's snapshot; every other member, from the entry.
      this.mesh.broadcast({ t: 'Entry', body: applied.entry }, participant);
    }
    this.mesh.send(link, { t: 'Welcome', body: welcomed.session }, participant);
    // The group may have its minimum again: its own pending proposal is numbered (DR-17).
    if (replica.session.isPaused() && !welcomed.session.isPaused()) this.underWay();
  }

  /**
   * A follower applies an entry of the leader it follows, sent in epoch e;
   * a duplicate and one sent in an older epoch than its own (SC-20) are
   * dropped. One after a gap is kept aside, and so is the next one that
   * does not follow its last entry, and every entry once its log diverged,
   * and the device sends ResyncRequest (message protocol, Ordering,
   * duplicates and loss). Once its pending proposal is numbered, the next
   * one goes; then the entries kept aside that follow are applied.
   */
  entry(entry: Entry, e: Epoch): void {
    if (this.diverged || this.mergeWait) {
      this.keepAside(entry, e);
      return;
    }
    const applied = this.apply(entry, e);
    if (applied === 'diverged') this.diverged = true;
    if (applied === 'gap' || applied === 'diverged') this.requestResync();
  }

  /**
   * A page that its leader sent in reply to its ResyncRequest: its entries
   * are applied, which clears a divergence, the leader's log holding its
   * last entry; then those kept aside, a kept entry that still does not
   * follow dropped; still behind its leader, it sends ResyncRequest again
   * (SC-22, message protocol, Ordering, duplicates and loss).
   */
  entries({ entries }: EntriesBody, e: Epoch): void {
    if (this.mergeWait) return;
    this.resyncing = false;
    this.diverged = false;
    for (const entry of entries) this.apply(entry, e);
    this.applyKeptAside();
    if (this.afterGap.length > 0 || this.behindLeader()) this.requestResync();
  }

  /** Whether its last entry comes before the one that the latest Heartbeat of the leader it follows shows. */
  private behindLeader(): boolean {
    const session = this.host.replica()?.session;
    const known = this.leaderLast;
    return (
      session !== undefined &&
      known !== undefined &&
      known.leader.equals(session.leader) &&
      session.last.n < known.n
    );
  }

  /**
   * Applies an entry of its leader, or keeps it aside after a gap or when,
   * the next one, it does not follow its last entry; gives the refusal.
   */
  private apply(entry: Entry, e: Epoch): EntryRefusal | undefined {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return undefined;
    const applied = replica.session.applyEntry(entry, e, app);
    if (applied === 'gap' || (applied === 'diverged' && entry.n > replica.session.last.n)) {
      this.keepAside(entry, e);
    }
    if (typeof applied === 'string') return applied;
    this.settled(replica, replica.record(applied), applied.events);
    this.applyKeptAside();
    return undefined;
  }

  /**
   * A Heartbeat of the leader it follows whose last entry is beyond its
   * own, held with another entry epoch, or before its own shows that its
   * log does not extend the leader's, and one in an epoch above its own
   * while it asks for the merge's EpochStarted again, whatever its last
   * entry: ResyncRequest goes, again if one went with no answer (message
   * protocol, Heartbeat; P-KEPTFOLLOWER-01). Its last entry is kept, so
   * that Entries that leave the follower behind it ask for the next page.
   */
  leaderHeartbeat(
    { lastSequence, lastEntryEpoch }: HeartbeatBody,
    asksEpochStarted: boolean,
  ): void {
    const session = this.host.replica()?.session;
    if (session === undefined) return;
    const point = new LogPoint(lastSequence, lastEntryEpoch);
    this.leaderLast = { leader: session.leader, n: lastSequence };
    if (asksEpochStarted || !point.equals(session.last)) {
      this.resyncing = false;
      this.requestResync();
    }
  }

  /**
   * The leader answers a member's ResyncRequest: with Entries, the next
   * page, when its log holds the member's last entry; otherwise, the
   * member's log having gone further or diverged, with its Snapshot. A
   * ResyncRequest never replaces a merge: a member that its replica lists
   * as disconnected, of which it has no record of a merge, gets no
   * Snapshot, which a device waiting for its merge Snapshot from this
   * leader would take as the merge's (Epochs and leaders, Former leader).
   * Nor does one sent from an epoch below its own get anything: a leader
   * repairs only the log of a participant that follows it in its epoch,
   * and a follower of a leader that resumed elects (P-RESUME-04).
   */
  resyncRequest(
    sender: ParticipantId,
    { lastSequence, lastEntryEpoch }: LastEntryBody,
    e: Epoch,
  ): void {
    const replica = this.host.replica();
    if (replica?.session.leader.equals(replica.self) !== true || this.host.catchingUp()) return;
    const { session } = replica;
    if (e.isOlderThan(session.epoch)) return;
    if (!session.holds(new LogPoint(lastSequence, lastEntryEpoch))) {
      // A member listed disconnected, with no record of a merge (answered before), goes through a merge (G2).
      const member = session.members.find(({ id }) => id.equals(sender));
      if (member?.status !== 'disconnected')
        this.mesh.sendTo(sender, { t: 'Snapshot', body: session });
      return;
    }
    const entries = session.entriesAfter(lastSequence, fitsInMessage);
    if (entries.length > 0) this.mesh.sendTo(sender, { t: 'Entries', body: { entries } });
  }

  /**
   * A Snapshot that its leader sent in reply to its ResyncRequest replaces
   * its replica, at the fork point of the two epoch histories: its own
   * actions in the entries replaced are told lost (actionsLost), and its kept
   * proposals follow the snapshot, the pending one sent again (DR-03);
   * then the entries kept aside that come after it are applied. A late
   * answer is dropped: one whose last entry its log holds, every entry of
   * its log after it numbered in the sender's own entry epoch, which would
   * cut its log back for nothing (message protocol, Ordering).
   */
  resync(snapshot: Snapshot, e: Epoch): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    if (isLate(replica.session, snapshot)) return;
    const session = Session.restore({
      ...snapshot,
      baseLastAction: snapshot.lastAction,
      limits: app.limits(),
    });
    const adopted = replica.adoptAfterResync(session, e, forkPointOf(replica.session, session));
    if (typeof adopted === 'string') return;
    this.resyncing = false;
    this.diverged = false;
    this.afterGap = this.afterGap.filter(({ entry }) => entry.n > session.last.n);
    const after = replica.record(adopted);
    const stillPending = after.pending !== undefined && after.pending === replica.pending;
    this.settled(replica, after, adopted.events);
    // Messages were lost: the pending proposal, perhaps one of them, goes again, the repeat check making it safe (DR-03).
    if (stillPending) this.routeChanged(session.leader);
    this.applyKeptAside();
  }

  /**
   * The leader refused this device's pending proposal, in epoch e: forgotten
   * when the refusal names its counter, applied by no participant, and the
   * app is not told (SC-18); the next one goes. A refusal sent in an older
   * epoch than its own is dropped (SC-20), and so is one sent in an epoch
   * above it (P-FILTER-03).
   */
  refused({ counter, reason }: ActionRefusedBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const applied = replica.refused(counter, reason, e);
    if (typeof applied === 'string') return;
    const after = replica.record(applied);
    if (after.pending?.counter === counter && reason === 'paused') this.refusedPaused = true;
    this.settled(replica, after, applied.events);
  }

  /**
   * This device follows a new leader, after its EpochStarted, or leads and
   * has caught up. A follower resends its pending proposal, with the same
   * counter, to the new leader. A new leader numbers its own kept proposals
   * in order, then handles what it kept aside in arrival order, the repeat
   * check first (DR-03, message protocol, Catching up).
   */
  leaderChanged(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { leader } = replica.session;
    if (!leader.equals(replica.self)) {
      this.keptAside = [];
      this.lastRefusals.clear();
      this.refusedPaused = false;
      this.resyncing = false;
      this.leaderLast = undefined;
      // Its proposals follow the merge Snapshot, which they wait for (step 5).
      if (this.mergeWait) return;
      if (replica.pending !== undefined) this.send(leader, replica.pending);
      // The entries kept with its EpochStarted may leave a gap, which the new leader fills (F12).
      if (this.afterGap.length > 0 || this.diverged) this.requestResync();
      return;
    }
    if (this.host.catchingUp()) return;
    this.underWay();
    const aside = this.keptAside;
    this.keptAside = [];
    for (const kept of aside) {
      if ('link' in kept) this.admit(kept.link, kept.body);
      else this.proposal(kept.sender, kept.body);
    }
  }

  /**
   * Keeps the replica that a command gave; if its pending proposal changed,
   * the new one goes; one refused with paused goes again, with the same
   * counter, once the app runs (DR-17).
   */
  private settled(before: Replica, after: Replica, events: readonly DomainEvent[]): void {
    this.host.keep(after, events);
    const { pending } = after;
    const running = after.session.started && !after.session.isPaused();
    if (pending !== undefined && pending.counter !== before.pending?.counter) {
      this.refusedPaused = false;
      this.underWay();
    } else if (pending !== undefined && this.refusedPaused && running) {
      this.refusedPaused = false;
      this.underWay();
    }
  }

  /**
   * The pending proposal goes: the leader numbers its own at once, each kept
   * one in turn, once it has caught up; another participant sends
   * ProposeAction to the leader it follows, through the relays of its route.
   */
  private underWay(): void {
    for (;;) {
      const replica = this.host.replica();
      const pending = replica?.pending;
      if (replica === undefined || pending === undefined) return;
      const { leader } = replica.session;
      if (!leader.equals(replica.self)) {
        this.send(leader, pending);
        return;
      }
      if (this.host.catchingUp()) return;
      const refusal = this.number(replica, pending);
      // Paused once started: its own stays pending, neither numbered nor refused (DR-17, D-16).
      if (refusal === 'paused' && replica.session.isPaused()) return;
      if (refusal !== undefined) {
        const refused = replica.refused(pending.counter, refusal, replica.session.epoch);
        // Its own epoch is never older than itself.
        if (typeof refused !== 'string') this.host.keep(replica.record(refused), refused.events);
      }
    }
  }

  /** Keeps aside an entry of its leader, in order, once. */
  private keepAside(entry: Entry, e: Epoch): void {
    if (this.afterGap.some((kept) => kept.entry.n === entry.n)) return;
    this.afterGap = [...this.afterGap, { entry, e }].toSorted((a, b) => a.entry.n - b.entry.n);
  }

  /**
   * Applies the entries kept aside that now follow its log, in order; drops
   * those it holds, and the next one that still does not follow it.
   */
  private applyKeptAside(): void {
    if (this.diverged) return;
    for (;;) {
      const last = this.host.replica()?.session.last.n;
      const [next] = this.afterGap;
      if (last === undefined || next === undefined || next.entry.n > last + 1) return;
      this.afterGap = this.afterGap.slice(1);
      if (next.entry.n === last + 1 && this.apply(next.entry, next.e) === 'diverged') {
        this.afterGap = this.afterGap.filter(({ entry }) => entry !== next.entry);
      }
    }
  }

  /** Sends the leader ResyncRequest with its last entry, one at a time. */
  private requestResync(): void {
    const replica = this.host.replica();
    if (replica === undefined || this.resyncing || this.mergeWait) return;
    const { leader, last } = replica.session;
    if (leader.equals(replica.self)) return;
    this.resyncing = true;
    this.mesh.sendTo(leader, {
      t: 'ResyncRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
  }

  /** A follower sends its pending proposal to the leader it follows, through the relays of its route. */
  private send(leader: ParticipantId, { counter, payload }: Action): void {
    this.mesh.sendTo(leader, { t: 'ProposeAction', body: { counter, action: payload } });
  }

  /** The leader numbers an action: kept and sent to everyone it reaches, or the reason it refuses it. */
  private number(replica: Replica, action: Action): Refusal | undefined {
    const app = this.host.app();
    if (app === undefined) return 'paused';
    const applied = replica.session.number(action, app);
    if (typeof applied === 'string') return applied;
    this.host.keep(replica.record(applied), applied.events);
    if (applied.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: applied.entry });
    return undefined;
  }
}

/** The fork point of a log and the snapshot that replaces it (message protocol, Snapshot). */
export function forkPointOf(log: Session, snapshot: Session): number {
  return Branches.forkPoint(log.history, log.last.n, snapshot.history, snapshot.last.n);
}

/**
 * Whether a resync Snapshot comes late: the log holds its last entry, and
 * every entry of the log after it was numbered in the sender's own entry
 * epoch; one numbered by a former leader makes it needed (DR-03).
 */
function isLate(log: Session, snapshot: Snapshot): boolean {
  const own = new EntryEpoch(snapshot.epoch, snapshot.leader);
  return (
    log.holds(snapshot.last) &&
    log.log.every(({ n, entryEpoch }) => n <= snapshot.last.n || entryEpoch.equals(own))
  );
}
