import type { Entry } from '../../domain/entry.ts';
import { Epoch } from '../../domain/epoch.ts';
import { type Acknowledgement, Leadership } from '../../domain/leadership.ts';
import { type ParticipantId, ParticipantMap, ParticipantSet } from '../../domain/participant-id.ts';
import type { Replica } from '../../domain/replica.ts';
import { ENTRIES_PAGE, type Session } from '../../domain/session.ts';
import type { Clock, TimerId } from '../../ports/clock.ts';
import { ELECTION_WAIT, HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../../protocol/constants.ts';
import type { ActionPipeline } from '../action-pipeline.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { LeadershipHost, ElectionLinks, LeadershipPorts, Started } from './parts.ts';

/**
 * Where this device is in the leadership (state-leadership): it follows a
 * leader, or leads one that has caught up; it is a candidate in an
 * election, waiting for the first in rank to start its epoch (or, its page
 * hidden, for any epoch that names it); or it leads a new epoch and catches
 * up.
 */
type Role =
  { readonly kind: 'leader' } | { readonly kind: 'follower' } | CandidateRole | CatchingUpRole;

/**
 * A candidate: the participants that this election skipped, as it waited
 * for their epoch in vain, and the first in rank whose EpochStarted it
 * awaits, while the election's timer is that ELECTION_WAIT.
 */
interface CandidateRole {
  readonly kind: 'candidate';
  readonly skipped: ParticipantSet;
  awaited?: ParticipantId;
}

/**
 * A new leader that catches up: the members that its EpochStarted named,
 * itself left out, until the acknowledgements end; their acknowledgements;
 * the sources given up, as no route reached them or no answer came; and the
 * participant whose longer log it fetches, with that log's last entry.
 * CatchUp writes these, and only while the role is this one.
 */
export interface CatchingUpRole {
  readonly kind: 'catchingUp';
  named: readonly ParticipantId[];
  readonly acks: ParticipantMap<Acknowledgement>;
  readonly givenUp: ParticipantSet;
  source?: Acknowledgement;
}

const LEADER: Role = { kind: 'leader' };
const FOLLOWER: Role = { kind: 'follower' };

/** A new leader's catching up, which awaits the acknowledgements of these members. */
const catchingUp = (named: readonly ParticipantId[]): CatchingUpRole => ({
  kind: 'catchingUp',
  named,
  acks: new ParticipantMap(),
  givenUp: new ParticipantSet(),
});

/** What the other parts read of the election; only the election writes its role and epoch. */
export interface LeadershipView {
  /** Whether this device leads its group. */
  leads(): boolean;
  /** Whether the member is the leader that this device follows, as a follower with no election under way. */
  follows(member: ParticipantId): boolean;
  isLeader(member: ParticipantId): boolean;
  /** Whether the participant is a member of this device's replica: only a member makes two groups meet. */
  isMember(member: ParticipantId): boolean;
  /** Whether the member can lead: heard within SILENCE_TIMEOUT, not away and not gone; this device, if its page is visible. */
  canLead(member: ParticipantId): boolean;
  /** Whether the member may lead, heard or not: not away, not gone and not leaving; this device, if its page is visible. */
  mayLead(member: ParticipantId): boolean;
  /** Whether an election is under way on this device. */
  candidate(): boolean;
  /** Whether this device leads an epoch and has not caught up yet. */
  catchingUp(): boolean;
  /** The EpochStarted naming this device that it keeps aside. */
  held(): Started | undefined;
  /** The highest epoch that this device knows of. */
  known(): Epoch;
}

/**
 * Elections and epochs (message protocol, Epochs and leaders): when the
 * leader it follows goes silent or away, a participant follows the new
 * leader's EpochStarted that it kept aside, or ranks the present members by
 * seniority: the first starts an epoch, the others wait for it, skipping a
 * first in rank that does not start one within ELECTION_WAIT. As the leader,
 * it disconnects the silent members and removes those that left (SC-19,
 * SC-20, SC-22, SC-29, DR-07).
 */
export class Election implements LeadershipView {
  private role: Role = FOLLOWER;
  /** As a candidate, the timer of ELECTION_WAIT. */
  private timer: TimerId | undefined;
  /** A leader that no longer leads, its Heartbeat naming a newer leader: this election ranks it not. */
  private readonly gone = new ParticipantSet();
  /** The members that sent Leave: never ranked nor named, and removed by the leader (SC-29). */
  private readonly leaving = new ParticipantSet();
  /** The highest epoch that this device knows of. */
  private knownEpoch = Epoch.FIRST;
  /** The EpochStarted naming this device that came while its leader was still heard and not away. */
  private heldEpoch: Started | undefined;
  /** The entries that heldEpoch's sender numbered meanwhile, in their order. */
  private heldEntries: { readonly entry: Entry; readonly e: Epoch }[] = [];
  /** SILENCE_TIMEOUT after heldEpoch arrived: if its leader is still heard, two groups meet. */
  private heldTimer: TimerId | undefined;
  /**
   * The HEARTBEAT_INTERVAL that it waits, after its one ResyncRequest to the
   * leader it follows, seen leading an epoch above its own, for an
   * EpochStarted of it naming this device (P-RESUME-04).
   */
  private resumeWait: TimerId | undefined;
  private readonly mesh: MeshRunner;
  private readonly pipeline: ActionPipeline;
  private readonly clock: Clock;
  private readonly host: LeadershipHost;

  constructor(
    { mesh, pipeline, clock, host }: LeadershipPorts,
    private readonly parts: ElectionLinks,
  ) {
    this.mesh = mesh;
    this.pipeline = pipeline;
    this.clock = clock;
    this.host = host;
  }

  catchingUp(): boolean {
    return this.role.kind === 'catchingUp';
  }

  candidate(): boolean {
    return this.role.kind === 'candidate';
  }

  /** While this device catches up, the catching up's data, which CatchUp writes. */
  catchingUpRole(): CatchingUpRole | undefined {
    return this.role.kind === 'catchingUp' ? this.role : undefined;
  }

  held(): Started | undefined {
    return this.heldEpoch;
  }

  known(): Epoch {
    return this.knownEpoch;
  }

  /**
   * Nothing arrived from the member for SILENCE_TIMEOUT: if it is the
   * leader, an election starts (SC-19); on the leader, once caught up, the
   * member is disconnected (SC-22).
   */
  silenceOf(member: ParticipantId): void {
    const replica = this.host.replica();
    if (this.follows(member)) this.elect();
    else if (
      replica !== undefined &&
      this.isLeader(replica.self) &&
      this.role.kind !== 'catchingUp'
    ) {
      this.disconnectSilent();
    }
  }

  /** The member's page is hidden: if it is the leader, an election starts at once (DR-07). */
  awayOf(member: ParticipantId): void {
    if (this.follows(member)) this.elect();
  }

  /**
   * The member sent Leave: if it is the leader, an election starts at once,
   * whose new leader removes it as its first entry; the leader removes a
   * member that leaves at once, or once it has caught up (SC-19, SC-29).
   */
  leaveOf(member: ParticipantId): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    this.leaving.add(member);
    if (this.follows(member)) this.elect();
    else if (this.isLeader(replica.self) && this.role.kind !== 'catchingUp') this.removeLeaving();
  }

  /**
   * A member's Heartbeat that names this device, leading and caught up with
   * no merge under way, in its own epoch: a member that its replica lists
   * disconnected never left, and it numbers participant-rejoined for it at
   * once, with its kept realAddress (P-NEVERLEFT-02, P-ORDER-36). A member
   * that sent Leave is no longer listed: a leader caught up removes it at
   * once (leaveOf). One naming another leader, or this one in an older
   * epoch, comes back by a merge (P-NEVERLEFT-04).
   */
  memberBeat(member: ParticipantId, leader: ParticipantId, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { session, self } = replica;
    if (
      !leader.equals(self) ||
      !this.isLeader(self) ||
      this.role.kind === 'catchingUp' ||
      this.parts.merges.merging() ||
      e.isOlderThan(session.epoch) ||
      session.epoch.isOlderThan(e)
    ) {
      return;
    }
    this.readmit(member);
  }

  /** The member's page is visible again: if it is the leader, heard, an election under way ends (DR-07). */
  backOf(member: ParticipantId): void {
    if (this.role.kind === 'candidate' && this.isLeader(member) && this.canLead(member)) {
      this.settle(FOLLOWER);
    }
  }

  /**
   * A message from the leader it follows that shows it leading epoch e,
   * above this device's own, with no merge under way, a returner's own view
   * of its group aside: the known epoch rises to e, and it sends that leader
   * one ResyncRequest. That view ends as any follower's part does, at the
   * EpochStarted that it follows or at its election (P-RESUME-03).
   * Unless an EpochStarted of it naming this device answers within
   * HEARTBEAT_INTERVAL, which it follows, that leadership has ended: its
   * election starts, that leader not ranked (P-RESUME-04, P-ORDER-48).
   */
  leaderAbove(leader: ParticipantId, e: Epoch): void {
    // Its own leader never: a device takes no message of its own, nor catches up but as the leader.
    const replica = this.host.replica();
    if (
      replica === undefined ||
      !this.isLeader(leader) ||
      !replica.session.epoch.isOlderThan(e) ||
      this.gone.has(leader) ||
      this.resumeWait !== undefined ||
      !this.parts.merges.resumedLeaderApplies()
    ) {
      return;
    }
    // Its election, should it come, starts an epoch above that leader's (P-RESUME-04).
    this.raiseEpoch(e);
    const { last } = replica.session;
    this.mesh.sendTo(leader, {
      t: 'ResyncRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    // An EpochStarted followed meanwhile, or any role settled, cancels the wait (settle).
    this.resumeWait = this.clock.setTimer(HEARTBEAT_INTERVAL, () => {
      this.resumeWait = undefined;
      this.leaderGone(leader);
    });
  }

  /** Whether the leadership of the member has ended for this election: gone, or resumed with no answer (P-ELECT-04, P-RESUME-04). */
  ended(member: ParticipantId): boolean {
    return this.gone.has(member);
  }

  /** The leader it follows names another leader in a newer epoch: gone for this election, which starts. */
  leaderGone(leader: ParticipantId): void {
    this.gone.add(leader);
    this.elect();
  }

  /**
   * This device's page is visible again: its election starts if the leader
   * it follows is still silent, away or gone, the kept EpochStarted first (DR-07).
   */
  visible(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { leader } = replica.session;
    if (leader.equals(replica.self) || this.role.kind === 'catchingUp') return;
    if (this.role.kind === 'candidate' || !this.canLead(leader)) this.elect();
  }

  /**
   * A new leader's EpochStarted that names this device: it follows it if
   * forced (from its own leader, or from its merge's kept leader), if it is
   * a candidate, if its own page is hidden, or if the leader it follows is
   * silent, away or gone; otherwise it keeps a newer one aside until its own
   * election starts; its session's leader and epoch as the EpochStarted
   * found them. Whether it followed.
   */
  epochNaming({ leader, epoch }: Session, started: Started, forced: boolean): boolean {
    const free =
      forced || this.role.kind === 'candidate' || this.host.hidden() || !this.canLead(leader);
    if (free) return this.follow(started);
    if (epoch.isOlderThan(started.e)) this.hold(started);
    return false;
  }

  /**
   * An Entry from a leader of a newer epoch that it does not follow yet:
   * kept with its EpochStarted, one page at most, later ones dropped; a
   * resync fills their gap once the device follows its sender (slice 4's
   * implementation review, F12).
   */
  newerEntry(sender: ParticipantId, entry: Entry, e: Epoch): void {
    if (this.heldEpoch?.sender.equals(sender) !== true || this.heldEntries.length >= ENTRIES_PAGE) {
      return;
    }
    this.heldEntries.push({ entry, e });
  }

  /**
   * The session resumes from the saved record after a page reload: the
   * device starts an epoch of its own, higher than the saved one, as the
   * leader of its group of one, before it numbers anything or sends a
   * summary (Linking groups again, step 1; SC-25).
   */
  resume(): void {
    const replica = this.host.replica();
    if (replica !== undefined) this.lead(replica);
  }

  /** An epoch it heard of, or that a merge requires next: the known epoch rises to it. */
  raiseEpoch(e: Epoch): void {
    if (this.knownEpoch.isOlderThan(e)) this.knownEpoch = e;
  }

  /** It follows a leader again, the election ended (Linking groups again, step 4). */
  settleFollower(): void {
    this.settle(FOLLOWER);
  }

  /** It has the longest log of its group: it leads (Catching up). */
  becomeLeader(): void {
    this.settle(LEADER);
  }

  /**
   * As the new leader, caught up: it numbers participant-rejoined for itself
   * if its replica lists it disconnected (P-NEVERLEFT-06), removes the
   * members that left, then disconnects those already silent.
   */
  leaderUpkeep(): void {
    this.readmitSelf();
    this.removeLeaving();
    this.disconnectSilent();
  }

  /**
   * Its replica lists it disconnected: numbered so while it kept following
   * and then leading, after a reload, or in the log of another branch that
   * it caught up from, a merge's kept leader included. As the leader, it
   * numbers participant-rejoined for itself, as for a member that never left
   * (P-NEVERLEFT-06).
   */
  private readmitSelf(): void {
    const self = this.host.replica()?.self;
    if (self !== undefined) this.readmit(self);
  }

  /**
   * As the leader, it numbers participant-rejoined for the member that its
   * replica lists disconnected, with its kept realAddress, and sends it to
   * everyone (P-NEVERLEFT-02, P-NEVERLEFT-06).
   */
  private readmit(member: ParticipantId): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    const listed = replica.session.members.find(({ id }) => id.equals(member));
    if (listed?.status !== 'disconnected') return;
    const rejoined = replica.session.readmit(member, listed.realAddress, app);
    this.host.keep(replica.record(rejoined), rejoined.events);
    if (rejoined.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: rejoined.entry });
  }

  /** It leads the epoch that it started and catches up, awaiting these members' acknowledgements. */
  startCatchingUp(named: readonly ParticipantId[]): void {
    const role = catchingUp(named);
    this.settle(role);
    this.parts.catchUp.start(role);
  }

  /**
   * This device leaves (SC-29): a follower again, its timers cancelled, so
   * that no ELECTION_WAIT or ENTRIES_WAIT fires afterwards, and keeping
   * nothing of its elections, held epoch or the members that left; a session
   * joined next starts from the first epoch.
   */
  forget(): void {
    this.settle(FOLLOWER);
    this.leaving.clear();
    this.knownEpoch = Epoch.FIRST;
    this.clearHeld();
  }

  /** Its one ResyncRequest's wait to a leader that resumed is cancelled: no election from it. */
  private clearResumeWait(): void {
    if (this.resumeWait !== undefined) this.clock.cancelTimer(this.resumeWait);
    this.resumeWait = undefined;
  }

  leads(): boolean {
    const replica = this.host.replica();
    return replica !== undefined && this.isLeader(replica.self);
  }

  isMember(member: ParticipantId): boolean {
    return this.host.replica()?.session.members.some(({ id }) => id.equals(member)) === true;
  }

  follows(member: ParticipantId): boolean {
    const replica = this.host.replica();
    return (
      this.role.kind !== 'candidate' &&
      this.role.kind !== 'catchingUp' &&
      replica !== undefined &&
      this.isLeader(member) &&
      !replica.self.equals(member)
    );
  }

  isLeader(member: ParticipantId): boolean {
    return this.host.replica()?.session.leader.equals(member) === true;
  }

  canLead(member: ParticipantId): boolean {
    const self = this.host.replica()?.self.equals(member) === true;
    return (self || this.mesh.isHeard(member)) && this.mayLead(member);
  }

  mayLead(member: ParticipantId): boolean {
    if (this.host.replica()?.self.equals(member) === true) return !this.host.hidden();
    return !this.mesh.isAway(member) && !this.gone.has(member) && !this.leaving.has(member);
  }

  /** The EpochStarted kept aside, its entries and its timer are forgotten. */
  clearHeld(): void {
    if (this.heldTimer !== undefined) this.clock.cancelTimer(this.heldTimer);
    this.heldTimer = undefined;
    this.heldEpoch = undefined;
    this.heldEntries = [];
  }

  /**
   * Its election: the EpochStarted kept aside, if its sender is heard;
   * otherwise, its page hidden, it ranks nobody and waits; else it ranks by
   * seniority the members heard, not away, not gone and not skipped, itself
   * included. The first leads; another waits ELECTION_WAIT for its
   * EpochStarted, then skips it and ranks again (message protocol, Election).
   * Called again during that wait with the same first in rank, it lets the
   * wait go on, never restarted.
   * None while decided against its own branch, until the merge's outcome or
   * abandon (step 4).
   */
  private elect(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    this.parts.merges.stopsFollowing();
    // Decided against its own branch: no election until the merge's outcome or abandon (step 4);
    // the JOIN_RETRY ResyncRequest gets a lost merge EpochStarted or Snapshot again.
    if (this.parts.merges.awaitsSnapshot()) return;
    const held = this.heldEpoch;
    if (held !== undefined && this.mesh.isHeard(held.sender) && this.follow(held)) return;
    this.clearHeld();
    const previous = this.role;
    const awaited =
      previous.kind === 'candidate' && this.timer !== undefined ? previous.awaited : undefined;
    // An election goes on: what it skipped stays skipped.
    const skipped = previous.kind === 'candidate' ? previous.skipped : new ParticipantSet();
    const candidate: CandidateRole = { kind: 'candidate', skipped };
    this.role = candidate;
    if (this.host.hidden()) {
      this.cancelTimer();
      return;
    }
    const [leader] = Leadership.rank(
      replica.session.members,
      (id) => this.canLead(id) && !skipped.has(id),
    );
    if (leader === undefined) {
      this.cancelTimer();
      return;
    }
    if (leader.equals(replica.self)) {
      this.cancelTimer();
      this.lead(replica);
      return;
    }
    candidate.awaited = leader;
    // Still the first in rank that it awaits: its ELECTION_WAIT goes on, never restarted (SC-19).
    if (awaited?.equals(leader) === true) return;
    this.wait(ELECTION_WAIT, () => {
      skipped.add(leader);
      this.elect();
    });
  }

  /**
   * This device starts an epoch higher than any it knows and names every
   * member heard, itself and away ones included, but not those skipped; it
   * waits ELECTION_WAIT at most for their acknowledgements (Catching up);
   * after a merge abandoned, it names only itself and the members whose
   * latest Heartbeat names it as their leader (step 4).
   */
  lead(replica: Replica, abandoned = false): void {
    const started = replica.session.startEpoch(replica.self, this.knownEpoch);
    this.host.keep(replica.record(started), started.events);
    this.knownEpoch = started.session.epoch;
    const skipped = this.role.kind === 'candidate' ? this.role.skipped : undefined;
    const members = replica.session.members.flatMap(({ id }) =>
      id.equals(replica.self) ||
      (this.mesh.isHeard(id) &&
        skipped?.has(id) !== true &&
        !this.leaving.has(id) &&
        (!abandoned || this.parts.meeting.namesAsLeader(id, replica.self)))
        ? [id]
        : [],
    );
    const named = members.filter((member) => !member.equals(replica.self));
    const role = catchingUp(named);
    this.settle(role);
    const { last } = started.session;
    this.mesh.broadcast({
      t: 'EpochStarted',
      body: { members, refused: [], lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    this.parts.catchUp.start(role);
  }

  /**
   * Keeps aside an EpochStarted that names it while its leader is still
   * heard and not away: the one with the highest epoch, then the one whose
   * sender has the higher seniority, with that sender's entries meanwhile.
   */
  private hold(started: Started): void {
    const held = this.heldEpoch;
    const members = this.host.replica()?.session.members ?? [];
    if (!Leadership.prefers(held, started, members)) return;
    if (held?.sender.equals(started.sender) !== true) this.heldEntries = [];
    this.heldEpoch = started;
    if (this.heldTimer !== undefined) this.clock.cancelTimer(this.heldTimer);
    // Its leader still heard SILENCE_TIMEOUT later, two groups meet (Following a new epoch).
    this.heldTimer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.heldTimer = undefined;
      const leader = this.host.replica()?.session.leader;
      if (this.heldEpoch !== started || leader === undefined || !this.canLead(leader)) return;
      this.parts.meeting.meets(started.sender, started.sender, started.e, true);
    });
  }

  /**
   * Follows a new leader: acknowledges its epoch with its last entry,
   * applies the entries kept with it, then resends its pending proposal
   * (DR-03). Whether the domain let it.
   */
  private follow({ sender, e }: Started): boolean {
    const replica = this.host.replica();
    if (replica === undefined) return false;
    const another = !replica.session.leader.equals(sender);
    const followed = replica.session.follow(sender, e, e);
    if (typeof followed === 'string') return false;
    if (another) this.parts.merges.stopsFollowing();
    this.parts.merges.clearKeptPartEnded();
    const following = replica.record(followed);
    this.host.keep(following, followed.events);
    this.settle(FOLLOWER);
    const { last } = following.session;
    this.mesh.sendTo(sender, {
      t: 'EpochAck',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    const held = this.heldEpoch?.sender.equals(sender) === true ? this.heldEntries : [];
    this.clearHeld();
    this.parts.meeting.clearSeen();
    this.parts.merges.clearAside();
    for (const { entry, e: sent } of held) this.pipeline.entry(entry, sent);
    this.pipeline.leaderChanged();
    return true;
  }

  /**
   * As the leader, it numbers a participant-disconnected entry for each
   * connected member, itself and those leaving aside, from which nothing
   * arrived for SILENCE_TIMEOUT: the member keeps its place (SC-22, SC-26).
   */
  private disconnectSilent(): void {
    for (const { id, status } of this.host.replica()?.session.members ?? []) {
      const replica = this.host.replica();
      const app = this.host.app();
      if (replica === undefined || app === undefined || status !== 'connected') continue;
      if (id.equals(replica.self) || this.leaving.has(id) || this.mesh.isHeard(id)) {
        continue;
      }
      const disconnected = replica.session.disconnect(id, app);
      // A participant merged in and numbered disconnected: a later JoinRequest of it is a new return (step 4).
      this.parts.kept.forgetMember(id);
      this.host.keep(replica.record(disconnected), disconnected.events);
      if (disconnected.entry !== undefined) {
        this.mesh.broadcast({ t: 'Entry', body: disconnected.entry });
      }
    }
  }

  /** As the leader, it numbers a participant-left entry for each member that sent Leave (SC-29). */
  private removeLeaving(): void {
    for (const { id } of this.host.replica()?.session.members ?? []) {
      const replica = this.host.replica();
      const app = this.host.app();
      if (replica === undefined || app === undefined || !this.leaving.has(id)) continue;
      const removed = replica.session.remove(id, app);
      this.host.keep(replica.record(removed), removed.events);
      if (removed.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: removed.entry });
    }
  }

  /**
   * An election ends, or a new leader starts catching up: what the election
   * kept is forgotten, and the election's timer, the catching up's and the
   * wait of its one ResyncRequest to a leader that resumed are stopped.
   */
  private settle(role: Role): void {
    this.cancelTimer();
    this.clearResumeWait();
    this.parts.catchUp.stop();
    this.role = role;
    this.gone.clear();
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
