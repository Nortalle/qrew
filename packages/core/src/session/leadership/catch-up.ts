import type { Epoch } from '../../domain/epoch.ts';
import type { EntryEpoch } from '../../domain/entry-epoch.ts';
import { Leadership } from '../../domain/leadership.ts';
import { LogPoint } from '../../domain/log-point.ts';
import { isAmong, type ParticipantId } from '../../domain/participant-id.ts';
import { Session } from '../../domain/session.ts';
import type { Clock, TimerId } from '../../ports/clock.ts';
import { fitsInMessage } from '../../protocol/codec.ts';
import type { EntriesBody, LastEntryBody, Snapshot } from '../../protocol/messages.ts';
import { ELECTION_WAIT, ENTRIES_WAIT } from '../../protocol/constants.ts';
import { type ActionPipeline, forkPointOf } from '../action-pipeline.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { CatchingUpRole } from './election.ts';
import type { LeadershipHost, CatchUpLinks, LeadershipPorts } from './parts.ts';

/**
 * As a follower of a merge's kept group, the other branch's members, never a
 * source of its catching up until a Heartbeat of the kept leader shows its
 * last entry above `above`, in the merge's epoch or a later one (Catching up).
 */
export interface Outsiders {
  readonly leader: ParticipantId;
  readonly above: Epoch;
  readonly members: readonly ParticipantId[];
}

/**
 * Catching up (message protocol, Catching up): a new leader numbers nothing
 * before it has the longest log acknowledged by the members it still hears,
 * fetched page after page from that member, its source; as a source, a
 * device answers a new leader's request (SC-19, SC-28, K4).
 */
export class CatchUp {
  /** While it catches up, the timer of ELECTION_WAIT for the acknowledgements, or of ENTRIES_WAIT. */
  private timer: TimerId | undefined;
  /** The other branch of the last merge that it followed, never a source (Catching up). */
  private excluded: Outsiders | undefined;
  private readonly mesh: MeshRunner;
  private readonly pipeline: ActionPipeline;
  private readonly clock: Clock;
  private readonly host: LeadershipHost;

  constructor(
    { mesh, pipeline, clock, host }: LeadershipPorts,
    private readonly parts: CatchUpLinks,
  ) {
    this.mesh = mesh;
    this.pipeline = pipeline;
    this.clock = clock;
    this.host = host;
  }

  /**
   * A new leader starts catching up: it waits ELECTION_WAIT at most for the
   * acknowledgements of the members that its EpochStarted named, or chooses
   * its source at once when it named none.
   */
  start(role: CatchingUpRole): void {
    if (role.named.length === 0) this.acksEnded(role);
    else this.wait(ELECTION_WAIT, () => this.acksEnded(role));
  }

  /** The catching up ends, or never was: its timer is cancelled. */
  stop(): void {
    this.cancelTimer();
  }

  /** As a follower of a merge's kept group, the other branch's members are never its source. */
  exclude(outsiders: Outsiders): void {
    this.excluded = outsiders;
  }

  /** A Heartbeat of the kept leader whose last entry is above the merge's: the other branch may be a source again. */
  heardFrom(sender: ParticipantId, lastEntryEpoch: EntryEpoch): void {
    if (
      this.excluded?.leader.equals(sender) === true &&
      this.excluded.above.isOlderThan(lastEntryEpoch.epoch)
    ) {
      this.excluded = undefined;
    }
  }

  /** This device leaves (SC-29): no member stays excluded. */
  forget(): void {
    this.excluded = undefined;
  }

  /**
   * This device adopted a merge Snapshot: it holds the kept branch, the
   * last merge it followed, and no member of an earlier merge's other
   * branch stays excluded (P-CATCH-03).
   */
  adoptedMerge(): void {
    this.excluded = undefined;
  }

  /** A member named in this device's epoch acknowledged it; once all have, it catches up (Catching up). */
  epochAck(sender: ParticipantId, { lastSequence, lastEntryEpoch }: LastEntryBody): void {
    const role = this.parts.election.catchingUpRole();
    if (role === undefined || !isAmong(role.named, sender)) return;
    role.acks.set(sender, {
      member: sender,
      last: new LogPoint(lastSequence, lastEntryEpoch),
    });
    if (role.acks.size === role.named.length) this.acksEnded(role);
  }

  /**
   * As a source, it answers a new leader with the page of entries after
   * that leader's last entry, when its log holds that entry; otherwise,
   * its log starting at a later snapshot point or the new leader's having
   * diverged, with its Snapshot (Catching up).
   */
  entriesRequest(sender: ParticipantId, { lastSequence, lastEntryEpoch }: LastEntryBody): void {
    const session = this.host.replica()?.session;
    if (session === undefined) return;
    if (!session.holds(new LogPoint(lastSequence, lastEntryEpoch))) {
      this.mesh.sendTo(sender, { t: 'Snapshot', body: session });
      return;
    }
    const entries = session.entriesAfter(lastSequence, fitsInMessage);
    if (entries.length > 0) this.mesh.sendTo(sender, { t: 'Entries', body: { entries } });
  }

  /**
   * Its source's Snapshot, while it catches up: adopted under its own epoch
   * and leadership, at the fork point of the two epoch histories, its own
   * actions in the entries replaced told lost (actionsLost) and its kept proposals
   * following it (DR-03, SC-28); then it has caught up, with no entries to
   * send: the members whose logs it does not extend resync.
   */
  snapshot(sender: ParticipantId, body: Snapshot, e: Epoch): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (this.parts.election.catchingUpRole()?.source?.member.equals(sender) !== true) return;
    if (replica === undefined || app === undefined) return;
    const { epoch, leader } = replica.session;
    const session = Session.restore({
      ...body,
      baseLastAction: body.lastAction,
      epoch,
      leader,
      limits: app.limits(),
    });
    const adopted = replica.adoptAfterResync(session, e, forkPointOf(replica.session, session));
    if (typeof adopted === 'string') return;
    this.host.keep(replica.record(adopted), adopted.events);
    this.caughtUp();
  }

  /**
   * A page from its source: applied, each entry sent as Entry to everyone,
   * its entry epoch kept, since it may not have reached every participant;
   * then the next page, or caught up once it has the source's last entry.
   */
  entries(sender: ParticipantId, { entries }: EntriesBody, e: Epoch): void {
    const role = this.parts.election.catchingUpRole();
    if (role?.source?.member.equals(sender) !== true) return;
    const { source } = role;
    const before = this.host.replica()?.session.last;
    for (const entry of entries) {
      const replica = this.host.replica();
      const app = this.host.app();
      if (replica === undefined || app === undefined) return;
      const applied = replica.session.applyEntry(entry, e, app);
      if (typeof applied === 'string') continue;
      this.host.keep(replica.record(applied), applied.events);
      this.mesh.broadcast({ t: 'Entry', body: entry });
    }
    const last = this.host.replica()?.session.last;
    if (last === undefined || !source.last.isAfter(last)) this.caughtUp();
    else if (before !== undefined && !last.isAfter(before)) this.giveUp(role);
    else this.requestEntries(role);
  }

  /**
   * The route to the member changed: a source is asked again, within the
   * same ENTRIES_WAIT, or given up when no route reaches it (Catching up).
   */
  routeChanged(member: ParticipantId): void {
    const role = this.parts.election.catchingUpRole();
    if (role?.source?.member.equals(member) !== true) return;
    if (this.mesh.reaches(member)) this.requestEntries(role, true);
    else this.giveUp(role);
  }

  /** Every member named acknowledged, or ELECTION_WAIT passed: a later EpochAck changes no source. */
  private acksEnded(role: CatchingUpRole): void {
    this.cancelTimer();
    role.named = [];
    this.nextSource(role);
  }

  /**
   * The source: the member still heard, not given up, not of the other
   * branch of the last merge it followed (excluded), whose acknowledged log
   * is the longest and goes further than its own; with none, it has caught up.
   */
  private nextSource(role: CatchingUpRole): void {
    const own = this.host.replica()?.session.last;
    if (own === undefined) return;
    const longest = Leadership.longestSource(
      role.acks.values(),
      own,
      (member) =>
        !role.givenUp.has(member) &&
        this.mesh.isHeard(member) &&
        // The other branch of the last merge it followed is never a source (Catching up).
        (this.excluded === undefined || !isAmong(this.excluded.members, member)),
    );
    role.source = longest;
    if (longest === undefined) this.caughtUp();
    else if (this.mesh.reaches(longest.member)) this.requestEntries(role);
    else this.giveUp(role);
  }

  /**
   * Asks the source for the page after its own last entry, and waits
   * ENTRIES_WAIT for it, counted from the first request for that page: a
   * request sent again on a route change does not count it again, so that
   * route changes do not extend it (Catching up, K4).
   */
  private requestEntries(role: CatchingUpRole, again = false): void {
    const last = this.host.replica()?.session.last;
    const { source } = role;
    if (last === undefined || source === undefined) return;
    this.mesh.sendTo(source.member, {
      t: 'EntriesRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    if (!again || this.timer === undefined) this.wait(ENTRIES_WAIT, () => this.giveUp(role));
  }

  /** A source that no route reaches, or that does not answer: the next longest log, or its own. */
  private giveUp(role: CatchingUpRole): void {
    if (role.source !== undefined) role.givenUp.add(role.source.member);
    role.source = undefined;
    this.nextSource(role);
  }

  /**
   * This device has the longest log of its group: it leads; as a merge's
   * kept leader, it numbers what the merge admits; then it numbers
   * participant-rejoined for itself if its replica lists it disconnected
   * (P-NEVERLEFT-06), removes the members that left, a leader that left
   * included, numbers
   * participant-disconnected for the members already silent, then numbers
   * what it kept aside, its own kept proposals first, and answers the
   * returners' JoinRequests kept aside (SC-19, SC-22, SC-29, DR-03, DR-17).
   */
  private caughtUp(): void {
    const keeping = this.parts.merges.keeping();
    this.parts.election.becomeLeader();
    if (keeping !== undefined) this.parts.kept.finishKeep(keeping);
    this.parts.election.leaderUpkeep();
    this.pipeline.leaderChanged();
    this.parts.merges.replayAside();
  }

  private wait(delay: number, then: () => void): void {
    this.cancelTimer();
    this.timer = this.clock.setTimer(delay, () => {
      this.timer = undefined;
      then();
    });
  }

  private cancelTimer(): void {
    if (this.timer !== undefined) this.clock.cancelTimer(this.timer);
    this.timer = undefined;
  }
}
