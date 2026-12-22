import type { Applied, DomainEvent } from '../domain/applied.ts';
import { Branches } from '../domain/branches.ts';
import type { Entry } from '../domain/entry.ts';
import { Epoch } from '../domain/epoch.ts';
import type { GroupSummary } from '../domain/group-summary.ts';
import { Leadership } from '../domain/leadership.ts';
import { LogPoint } from '../domain/log-point.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';
import { ENTRIES_PAGE, Session } from '../domain/session.ts';
import type { Clock, TimerId } from '../ports/clock.ts';
import type { LinkId } from '../ports/transport.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import {
  type EntriesBody,
  type EpochStartedBody,
  fitsInMessage,
  type HeartbeatBody,
  type JoinRequestBody,
  type LastEntryBody,
  type Snapshot,
} from '../protocol/codec.ts';
import {
  ELECTION_WAIT,
  ENTRIES_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  SILENCE_TIMEOUT,
} from '../protocol/constants.ts';
import { type ActionPipeline, forkPointOf } from './action-pipeline.ts';
import type { AppAdapter } from './app-adapter.ts';
import type { MeshRunner } from './mesh-runner.ts';

/** What the leadership runner asks of the session logic. */
export interface LeadershipHost {
  /** This device's replica, once it is a member. */
  replica(): Replica | undefined;
  /** The session's app, once there is a session. */
  app(): AppAdapter | undefined;
  /** The replica that a command gave becomes this device's and is saved, then the state is shown. */
  keep(replica: Replica, events: readonly DomainEvent[]): void;
  /** Whether this device's page is hidden: it is away in its own eyes, and ranks nobody (DR-07). */
  hidden(): boolean;
  /**
   * A merge reached its outcome on this device: its merge Snapshot, or its
   * own EpochStarted when its branch is kept (Linking groups again, step 4).
   */
  merged(bySnapshot: boolean): void;
  /** This device abandoned a merge whose kept leader vanished before its merge Snapshot (step 4). */
  mergeAbandoned(): void;
}

/**
 * A merge under way on this device (message protocol, Linking groups
 * again): the summaries it has, one per leader; on the leader that a
 * returning participant's JoinRequest reached, that participant and the
 * link it came by; once decided against its own group, the kept leader, the
 * higher of the two epochs, and JOIN_RETRY, after which it asks for its
 * merge Snapshot; before that, on a device that leads its group, the timer
 * that drops the merge once its returner and the other group stay silent.
 */
interface Merge {
  summaries: GroupSummary[];
  /** The members of this device's own group, itself included, when it leads it. */
  readonly followers: readonly ParticipantId[];
  readonly returner?: { readonly body: JoinRequestBody; readonly link: LinkId };
  keptLeader?: ParticipantId;
  above?: Epoch;
  timer?: TimerId;
}

/**
 * The kept leader's record of a participant of the other group that it
 * merged in (Linking groups again, step 4, A repeat or a new return): the
 * other group's summary that it merged, its own that it sent, and the
 * merge's epoch, in whose entry epoch the merge Snapshot's last entry is.
 */
interface MergedIn {
  readonly other: GroupSummary;
  readonly own: GroupSummary;
  readonly epoch: Epoch;
}

/** Whether two summaries have the same epoch, leader and last sequence number: a merge's repeat. */
const sameGroup = (one: GroupSummary, other: GroupSummary) =>
  one.epoch.number === other.epoch.number &&
  one.leader.compare(other.leader) === 0 &&
  one.lastSequence === other.lastSequence;

/**
 * Where this device is in the leadership (state-leadership): it follows a
 * leader, or leads one that has caught up; it is a candidate in an
 * election, waiting for the first in rank to start its epoch (or, its page
 * hidden, for any epoch that names it); or it leads a new epoch and catches
 * up. A merge decides between two groups linked again (Linking groups
 * again).
 */
type Role = 'leader' | 'follower' | 'candidate' | 'catchingUp';

/** A new leader's EpochStarted, as it arrived. */
interface Started {
  readonly sender: ParticipantId;
  readonly body: EpochStartedBody;
  readonly e: Epoch;
}

/** An acknowledgement of this device's epoch: the last entry of its sender's log. */
interface Ack {
  readonly member: ParticipantId;
  readonly last: LogPoint;
}

const key = (member: ParticipantId) => toBase64Url(member.bytes);

const includes = (members: readonly ParticipantId[], member: ParticipantId) =>
  members.some((one) => one.compare(member) === 0);

/**
 * Elections, epochs and catching up (message protocol, Epochs and leaders,
 * Catching up): when the leader it follows goes silent or away, a
 * participant follows the new leader's EpochStarted that it kept aside, or
 * ranks the present members by seniority: the first starts an epoch, the
 * others wait for it, skipping a first in rank that does not start one
 * within ELECTION_WAIT. A new leader numbers nothing before it has the
 * longest log acknowledged by the members it still hears (SC-19, SC-20, DR-07).
 */
export class LeadershipRunner {
  private role: Role = 'follower';
  /** The timer of ELECTION_WAIT, or of ENTRIES_WAIT while it fetches entries. */
  private timer: TimerId | undefined;
  /** The participants that this election skipped, as it waited for their epoch in vain. */
  private readonly skipped = new Set<string>();
  /** A leader that no longer leads, its Heartbeat naming a newer leader: this election ranks it not. */
  private readonly gone = new Set<string>();
  /** The members that sent Leave: never ranked nor named, and removed by the leader (SC-29). */
  private readonly leaving = new Set<string>();
  /** The highest epoch that this device knows of. */
  private knownEpoch = Epoch.FIRST;
  /** The members that this device's EpochStarted named, itself left out, until the acknowledgements end. */
  private named: readonly ParticipantId[] = [];
  private readonly acks = new Map<string, Ack>();
  /** The sources that this catching up gave up, as no route reached them or no answer came. */
  private readonly givenUp = new Set<string>();
  /** The participant whose longer log this device fetches, and that log's last entry. */
  private source: Ack | undefined;
  /** The EpochStarted naming this device that came while its leader was still heard and not away. */
  private heldEpoch: Started | undefined;
  /** The entries that heldEpoch's sender numbered meanwhile, in their order. */
  private heldEntries: { readonly entry: Entry; readonly e: Epoch }[] = [];
  /** The merge under way, one at a time (Linking groups again). */
  private merge: Merge | undefined;
  /** As a merge's kept leader, its record of each participant of the other group, until it follows (step 4). */
  private readonly mergedIn = new Map<string, MergedIn>();
  /** The returning participants' JoinRequests that reached it while it caught up, in their order. */
  private rejoinsAside: { readonly link: LinkId; readonly body: JoinRequestBody }[] = [];

  constructor(
    private readonly mesh: MeshRunner,
    private readonly pipeline: ActionPipeline,
    private readonly clock: Clock,
    private readonly host: LeadershipHost,
  ) {}

  /** This device leads an epoch and has not caught up yet: it numbers nothing (Catching up). */
  catchingUp(): boolean {
    return this.role === 'catchingUp';
  }

  /**
   * Nothing arrived from the member for SILENCE_TIMEOUT: if it is the
   * leader, an election starts (SC-19); on the leader, once caught up, the
   * member is disconnected (SC-22).
   */
  silenceOf(member: ParticipantId): void {
    const replica = this.host.replica();
    if (replica !== undefined && this.awaitsMergeFrom(member)) {
      // The kept leader vanished before the merge's outcome: the merge is abandoned first (step 4).
      this.abandon(true);
      if (this.follows(member)) this.elect();
      else if (this.isLeader(replica.self)) this.lead(replica);
      return;
    }
    if (this.follows(member)) this.elect();
    else if (replica !== undefined && this.isLeader(replica.self) && this.role !== 'catchingUp') {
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
    this.leaving.add(key(member));
    if (this.follows(member)) this.elect();
    else if (this.isLeader(replica.self) && this.role !== 'catchingUp') this.removeLeaving();
  }

  /**
   * This device leaves (SC-29): a follower again, its timer cancelled, so
   * that no ELECTION_WAIT or ENTRIES_WAIT fires afterwards, and keeping
   * nothing of its elections, catching up or held epoch; a session joined
   * next starts from the first epoch.
   */
  forget(): void {
    this.settle('follower');
    this.endMerge();
    this.mergedIn.clear();
    this.rejoinsAside = [];
    this.leaving.clear();
    this.knownEpoch = Epoch.FIRST;
    this.heldEpoch = undefined;
    this.heldEntries = [];
  }

  /** The member's page is visible again: if it is the leader, heard, an election under way ends (DR-07). */
  backOf(member: ParticipantId): void {
    if (this.role === 'candidate' && this.isLeader(member) && this.canLead(member)) {
      this.settle('follower');
    }
  }

  /**
   * A Heartbeat from the leader it follows: one that names another leader,
   * in a newer epoch, starts its election as if that leader were gone;
   * otherwise it ends an election under way, if that leader is not away
   * (DR-07). As a merge's kept leader, a Heartbeat of a participant that it
   * merged in, whose last entry is in the merge's entry epoch or a later
   * one, shows that it adopted its merge Snapshot: the record goes (step 4).
   */
  heartbeat(sender: ParticipantId, { leader, lastEntryEpoch }: HeartbeatBody, e: Epoch): void {
    const record = this.mergedIn.get(key(sender));
    if (record !== undefined && lastEntryEpoch.epoch.number >= record.epoch.number) {
      this.mergedIn.delete(key(sender));
    }
    const replica = this.host.replica();
    if (replica === undefined || !this.isLeader(sender) || replica.self.compare(sender) === 0) {
      return;
    }
    if (leader.compare(sender) !== 0 && replica.session.epoch.isOlderThan(e)) {
      this.gone.add(key(sender));
      this.elect();
    } else if (leader.compare(sender) === 0) {
      this.backOf(sender);
      // Its leader's EpochStarted lost, a Heartbeat above the summaries' epochs ends its part of the merge (step 4).
      const merge = this.merge;
      if (
        merge?.keptLeader === undefined &&
        merge?.summaries.every((one) => one.epoch.isOlderThan(e))
      ) {
        this.endMerge();
      }
    }
  }

  /**
   * This device's page is visible again: its election starts if the leader
   * it follows is still silent, away or gone, the kept EpochStarted first (DR-07).
   */
  visible(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { leader } = replica.session;
    if (leader.compare(replica.self) === 0 || this.role === 'catchingUp') return;
    if (this.role === 'candidate' || !this.canLead(leader)) this.elect();
  }

  /**
   * A new leader started its epoch. A participant that it names follows it
   * if the leader it follows is silent, away, gone or the sender, if its own
   * page is hidden, if it is a candidate, or if both started the same epoch,
   * where the domain keeps the leader ranked first; otherwise it keeps it
   * aside until its own election starts. One that does not name it means
   * that two groups meet, which the merge decides (5e). A follower whose
   * own leader's branch a merge kept ends its part of the merge at that
   * leader's EpochStarted that it follows, even with one summary of the two
   * (Linking groups again, step 4).
   */
  epochStarted(sender: ParticipantId, body: EpochStartedBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    if (this.knownEpoch.isOlderThan(e)) this.knownEpoch = e;
    if (!includes(body.members, replica.self)) return;
    const { leader, epoch } = replica.session;
    const free =
      this.awaitsMergeFrom(sender) ||
      this.role === 'candidate' ||
      this.host.hidden() ||
      !this.canLead(leader) ||
      leader.compare(sender) === 0 ||
      epoch.number === e.number;
    const ownLeader = leader.compare(sender) === 0 && leader.compare(replica.self) !== 0;
    if (free && this.follow({ sender, body, e })) {
      if (ownLeader && this.merge !== undefined && this.merge.keptLeader === undefined) {
        this.endMerge();
      }
    } else if (!free && epoch.isOlderThan(e)) this.hold({ sender, body, e });
  }

  /**
   * An Entry from a leader of a newer epoch that it does not follow yet:
   * kept with its EpochStarted, one page at most, later ones dropped; a
   * resync fills their gap once the device follows its sender (slice 4's
   * implementation review, F12).
   */
  newerEntry(sender: ParticipantId, entry: Entry, e: Epoch): void {
    if (this.heldEpoch?.sender.compare(sender) !== 0 || this.heldEntries.length >= ENTRIES_PAGE) {
      return;
    }
    this.heldEntries.push({ entry, e });
  }

  /** A member named in this device's epoch acknowledged it; once all have, it catches up (Catching up). */
  epochAck(sender: ParticipantId, { lastSequence, lastEntryEpoch }: LastEntryBody): void {
    if (this.role !== 'catchingUp' || !includes(this.named, sender)) return;
    this.acks.set(key(sender), {
      member: sender,
      last: new LogPoint(lastSequence, lastEntryEpoch),
    });
    if (this.acks.size === this.named.length) this.acksEnded();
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
    if (this.role !== 'catchingUp' || this.source?.member.compare(sender) !== 0) return;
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
    const source = this.source;
    if (this.role !== 'catchingUp' || source?.member.compare(sender) !== 0) return;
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
    else if (before !== undefined && !last.isAfter(before)) this.giveUp();
    else this.requestEntries();
  }

  /**
   * The route to the member changed: a source is asked again, within the
   * same ENTRIES_WAIT, or given up when no route reaches it (Catching up).
   */
  routeChanged(member: ParticipantId): void {
    if (this.role !== 'catchingUp' || this.source?.member.compare(member) !== 0) return;
    if (this.mesh.reaches(member)) this.requestEntries(true);
    else this.giveUp();
  }

  /**
   * A member that comes back starts its merge: the summary of the group it
   * comes from, a group of one when it hears no other member, which its
   * JoinRequest carries; the same one again for a repeat (Linking groups
   * again, step 1).
   */
  returning(): GroupSummary | undefined {
    const replica = this.host.replica();
    if (replica === undefined) return undefined;
    const own = this.merge?.summaries.find(
      (one) => one.leader.compare(replica.session.leader) === 0,
    );
    if (own !== undefined) return own;
    const followers = this.ownGroup(replica);
    const summary = replica.session.summary(followers);
    this.endMerge();
    this.merge = { summaries: [summary], followers };
    this.watchUndecided(this.merge);
    return summary;
  }

  /**
   * On the leader, a returning participant's JoinRequest, which carries the
   * summary of its group: kept aside while it catches up; refused with busy
   * during another merge; otherwise it sends its own group's summary to the
   * participant and both summaries to its group, then decides (Linking
   * groups again, steps 1 and 2). A repeat, whose group has the epoch,
   * leader and last sequence number of the summary merged, gets the same
   * answer; any other JoinRequest of a participant merged in starts a new
   * merge (step 4). Its own group's size leaves the returner out, which
   * follows another leader even while still heard (Group summary).
   */
  joinRequest(link: LinkId, body: JoinRequestBody): void {
    const replica = this.host.replica();
    const { group, participant } = body;
    if (replica === undefined || group === undefined) return;
    if (this.role === 'catchingUp') {
      this.rejoinsAside.push({ link, body });
      return;
    }
    const merge = this.merge;
    if (merge !== undefined) {
      if (merge.returner?.body.participant.compare(participant) === 0) {
        const own = merge.summaries[0];
        if (own !== undefined) this.mesh.send(link, { t: 'GroupSummary', body: own }, participant);
      } else {
        this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'busy' } }, participant);
      }
      return;
    }
    const record = this.mergedIn.get(key(participant));
    if (record !== undefined && sameGroup(record.other, group)) {
      // Its GroupSummary or its merge Snapshot was lost: both go again.
      this.mesh.send(link, { t: 'GroupSummary', body: record.own }, participant);
      this.mesh.send(link, { t: 'Snapshot', body: replica.session }, participant);
      return;
    }
    this.mergedIn.delete(key(participant));
    const followers = this.ownGroup(replica).filter((id) => id.compare(participant) !== 0);
    const own = replica.session.summary(followers);
    this.merge = { summaries: [own, group], followers, returner: { body, link } };
    this.watchUndecided(this.merge);
    this.mesh.send(link, { t: 'GroupSummary', body: own }, participant);
    this.mesh.broadcast({ t: 'GroupSummary', body: own }, participant);
    this.mesh.broadcast({ t: 'GroupSummary', body: group }, participant);
    this.decide();
  }

  /**
   * A GroupSummary of a group linked again: kept, one per leader; once this
   * device has its own group's and the other's, it decides.
   */
  groupSummary(summary: GroupSummary): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    // With no merge under way, only its own leader's summary of its current epoch starts one.
    const starts =
      summary.leader.compare(replica.session.leader) === 0 &&
      summary.epoch.number === replica.session.epoch.number;
    if (this.merge === undefined && !starts) return;
    const merge = this.merge ?? { summaries: [], followers: [] };
    this.merge = merge;
    if (merge.keptLeader !== undefined) return;
    if (merge.summaries.some(({ leader }) => leader.compare(summary.leader) === 0)) return;
    merge.summaries.push(summary);
    this.decide();
  }

  /**
   * This device starts a new QR handshake: decided against its own branch
   * and still without its merge Snapshot, it abandons the merge first,
   * before returning takes its new JoinRequest's summary, then starts an
   * epoch of its own at once, above the merge's, never an election, whether
   * or not it still hears the kept leader. That abandon says nothing and
   * ends no screen (Linking groups again, step 4, A new QR handshake).
   */
  newHandshake(): void {
    const replica = this.host.replica();
    if (replica === undefined || this.merge?.keptLeader === undefined) return;
    this.abandon(false);
    this.lead(replica);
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

  /** Whether a merge is under way on this device. */
  merging(): boolean {
    return this.merge !== undefined;
  }

  /** Whether this device waits for its merge Snapshot from this kept leader (step 4). */
  awaitsMergeFrom(sender: ParticipantId): boolean {
    return this.merge?.keptLeader?.compare(sender) === 0;
  }

  /**
   * The kept leader's Snapshot in the merge's epoch, the first one being
   * the merge's: adopted at the fork point (Replica.adoptAfterMerge), its
   * kept proposals following it unless its log held an action entry after
   * the fork point; then this device follows the kept leader, and the
   * merge reaches its outcome (Linking groups again, steps 4 and 5).
   */
  mergeSnapshot(sender: ParticipantId, body: Snapshot, e: Epoch): void {
    const replica = this.host.replica();
    const app = this.host.app();
    const above = this.merge?.above;
    if (replica === undefined || app === undefined || above === undefined) return;
    if (!this.awaitsMergeFrom(sender) || !above.isOlderThan(e)) return;
    const session = Session.restore({
      ...body,
      baseLastAction: body.lastAction,
      limits: app.limits(),
    });
    const adopted = replica.adoptAfterMerge(session, e, forkPointOf(replica.session, session));
    if (typeof adopted === 'string') return;
    this.host.keep(adopted.replica, adopted.applied.events);
    if (this.knownEpoch.isOlderThan(e)) this.knownEpoch = e;
    this.settle('follower');
    this.heldEpoch = undefined;
    this.heldEntries = [];
    this.endMerge();
    this.pipeline.merged();
    this.host.merged(true);
  }

  /**
   * On the leader, a ResyncRequest from a participant of a merge's other
   * group, whose merge Snapshot may have been lost: its Snapshot goes again,
   * the merge's (step 4). Whether it answered.
   */
  resyncRequest(sender: ParticipantId): boolean {
    const replica = this.host.replica();
    if (replica === undefined || !this.mergedIn.has(key(sender))) return false;
    this.mesh.sendTo(sender, { t: 'Snapshot', body: replica.session });
    return true;
  }

  /**
   * With both summaries, every device decides the same way (D-15): the
   * kept leader starts the merge's epoch; a device of the kept group goes
   * on; a device of the other group follows the kept leader, keeps its
   * entries aside until its merge Snapshot and asks for it JOIN_RETRY
   * after the decision, again after each such wait (steps 2 to 4).
   */
  private decide(): void {
    const replica = this.host.replica();
    const merge = this.merge;
    if (replica === undefined || merge === undefined) return;
    const { leader } = replica.session;
    const own = merge.summaries.find((one) => one.leader.compare(leader) === 0);
    const other = merge.summaries.find((one) => one.leader.compare(leader) !== 0);
    if (own === undefined || other === undefined) return;
    const kept = Branches.chooseKeptBranch(own, other);
    if (kept.leader.compare(replica.self) === 0) {
      this.keepBranch(replica, merge, own, other);
      return;
    }
    if (kept === own) {
      // Its own leader leads the merge's epoch, which it follows as any epoch.
      this.endMerge();
      return;
    }
    merge.keptLeader = other.leader;
    merge.above = own.epoch.isOlderThan(other.epoch) ? other.epoch : own.epoch;
    if (merge.timer !== undefined) this.clock.cancelTimer(merge.timer);
    this.pipeline.awaitMerge();
    this.askForMergeSnapshot(merge);
  }

  /**
   * On a device that leads its group, a merge not decided yet is dropped
   * once it hears neither its returner nor any participant of the other
   * group for SILENCE_TIMEOUT, so that it refuses no later returner for good
   * (Linking groups again, step 1).
   */
  private watchUndecided(merge: Merge, delay = SILENCE_TIMEOUT): void {
    const replica = this.host.replica();
    if (replica === undefined || !this.isLeader(replica.self)) return;
    merge.timer = this.clock.setTimer(delay, () => {
      merge.timer = undefined;
      const now = this.host.replica();
      if (this.merge !== merge || merge.keptLeader !== undefined || now === undefined) return;
      const others = now.session.members.flatMap(({ id }) =>
        includes(merge.followers, id) ? [] : [id],
      );
      const returner = merge.returner?.body.participant;
      const heard = [...others, ...(returner === undefined ? [] : [returner])].some(
        (id) => this.mesh.isHeard(id) && id.compare(now.self) !== 0,
      );
      if (heard) this.watchUndecided(merge, HEARTBEAT_INTERVAL);
      else this.endMerge();
    });
  }

  /**
   * Decided against its own branch, with no merge Snapshot and nothing heard
   * from the kept leader for SILENCE_TIMEOUT: the merge is abandoned, the
   * kept leader and the decision forgotten, the entries kept aside from it
   * dropped, its own log kept; any epoch it starts next is above the
   * merge's, at least two above the higher epoch of the two summaries
   * (Linking groups again, step 4). Told: the host hears of it, which ends
   * the QR handshake screens and says that it could not link again; an
   * abandon at a new QR handshake is not told.
   */
  private abandon(told: boolean): void {
    const above = this.merge?.above;
    const kept = this.merge?.keptLeader;
    this.endMerge();
    if (above !== undefined && this.knownEpoch.isOlderThan(above.next())) {
      this.knownEpoch = above.next();
    }
    if (kept !== undefined && this.heldEpoch?.sender.compare(kept) === 0) {
      this.heldEpoch = undefined;
      this.heldEntries = [];
    }
    this.pipeline.mergeAbandoned();
    if (told) this.host.mergeAbandoned();
  }

  /** JOIN_RETRY after the decision, and after each such wait, a ResyncRequest asks for the merge Snapshot. */
  private askForMergeSnapshot(merge: Merge): void {
    merge.timer = this.clock.setTimer(JOIN_RETRY, () => {
      const replica = this.host.replica();
      const kept = merge.keptLeader;
      if (this.merge !== merge || replica === undefined || kept === undefined) return;
      const { last } = replica.session;
      this.mesh.sendTo(kept, {
        t: 'ResyncRequest',
        body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
      });
      this.askForMergeSnapshot(merge);
    });
  }

  /**
   * Its branch is kept: it starts an epoch higher than both and names its
   * group and the other's participants; it numbers participant-rejoined for
   * each of them, in their seniority order, and participant-left for each
   * member that the other group saw leave; it sends each its merge
   * Snapshot. Its own group's logs extend no further than its own, a
   * caught-up leader's: it has caught up (steps 4 and 6).
   */
  private keepBranch(replica: Replica, merge: Merge, own: GroupSummary, other: GroupSummary): void {
    const others = this.otherGroup(replica, merge, other);
    const above = own.epoch.isOlderThan(other.epoch) ? other.epoch : own.epoch;
    const started = replica.session.startEpoch(
      replica.self,
      this.knownEpoch.isOlderThan(above) ? above : this.knownEpoch,
    );
    this.host.keep(replica.record(started), started.events);
    this.knownEpoch = started.session.epoch;
    this.settle('leader');
    const { last } = started.session;
    // A participant of the other group is named once, even while still heard by this device.
    const members = [...merge.followers.filter((id) => !includes(others, id)), ...others];
    this.mesh.broadcast({
      t: 'EpochStarted',
      body: { members, lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    for (const id of others)
      this.number((session, app) => session.readmit(id, this.realAddressOf(merge, id), app));
    for (const id of other.left) {
      const member = this.host.replica()?.session.members.some((one) => one.id.compare(id) === 0);
      if (member === true && id.compare(replica.self) !== 0) {
        this.number((session, app) => session.remove(id, app));
      }
    }
    const snapshot = this.host.replica()?.session;
    if (snapshot !== undefined) {
      for (const id of others) {
        this.mergedIn.set(key(id), { other, own, epoch: started.session.epoch });
        const link = merge.returner?.link;
        if (!this.mesh.reaches(id) && link !== undefined) {
          this.mesh.send(link, { t: 'Snapshot', body: snapshot }, id);
        } else {
          this.mesh.sendTo(id, { t: 'Snapshot', body: snapshot });
        }
      }
    }
    this.endMerge();
    this.host.merged(false);
    this.pipeline.leaderChanged();
  }

  /** As the leader, numbers an entry with this command and sends it to everyone it reaches. */
  private number(command: (session: Session, app: AppAdapter) => Applied): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    const applied = command(replica.session, app);
    this.host.keep(replica.record(applied), applied.events);
    if (applied.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: applied.entry });
  }

  /** Whether the returning participant, or a member of its replica, publishes its real address (DR-02). */
  private realAddressOf(merge: Merge, id: ParticipantId): boolean {
    const { returner } = merge;
    if (returner?.body.participant.compare(id) === 0) return returner.body.realAddress;
    const member = this.host.replica()?.session.members.find((one) => one.id.compare(id) === 0);
    return member?.realAddress ?? false;
  }

  /**
   * The participants of the other group, in seniority order: its leader
   * alone for a group of one; otherwise the members heard that are not of
   * its own group (step 4).
   */
  private otherGroup(replica: Replica, merge: Merge, other: GroupSummary): ParticipantId[] {
    const ours = (id: ParticipantId) => includes(merge.followers, id);
    const members = replica.session.members.map(({ id }) => id);
    const theirs =
      other.size === 1
        ? [other.leader]
        : members.filter((id) => !ours(id) && this.mesh.isHeard(id));
    const rank = (id: ParticipantId) => {
      const at = members.findIndex((member) => member.compare(id) === 0);
      return at === -1 ? members.length : at;
    };
    return theirs.toSorted((a, b) => rank(a) - rank(b));
  }

  /**
   * The members of this device's group, itself included: as its leader,
   * the connected members it hears; as a follower, itself alone.
   */
  private ownGroup(replica: Replica): ParticipantId[] {
    if (!this.isLeader(replica.self)) return [replica.self];
    return replica.session.members.flatMap(({ id, status }) =>
      id.compare(replica.self) === 0 || (status === 'connected' && this.mesh.isHeard(id))
        ? [id]
        : [],
    );
  }

  /** The merge ends: its timer cancelled. */
  private endMerge(): void {
    if (this.merge?.timer !== undefined) this.clock.cancelTimer(this.merge.timer);
    this.merge = undefined;
  }

  /** Whether the member is the leader that this device follows, as a follower with no election under way. */
  private follows(member: ParticipantId): boolean {
    const replica = this.host.replica();
    return (
      this.role !== 'candidate' &&
      this.role !== 'catchingUp' &&
      replica !== undefined &&
      this.isLeader(member) &&
      replica.self.compare(member) !== 0
    );
  }

  private isLeader(member: ParticipantId): boolean {
    return this.host.replica()?.session.leader.compare(member) === 0;
  }

  /**
   * Whether the member can lead: heard within SILENCE_TIMEOUT, not away and
   * not gone; this device, if its page is visible.
   */
  private canLead(member: ParticipantId): boolean {
    if (this.host.replica()?.self.compare(member) === 0) return !this.host.hidden();
    const known = key(member);
    return (
      this.mesh.isHeard(member) &&
      !this.mesh.isAway(member) &&
      !this.gone.has(known) &&
      !this.leaving.has(known)
    );
  }

  /**
   * Keeps aside an EpochStarted that names it while its leader is still
   * heard and not away: the one with the highest epoch, then the one whose
   * sender has the higher seniority, with that sender's entries meanwhile.
   */
  private hold(started: Started): void {
    const held = this.heldEpoch;
    const members = this.host.replica()?.session.members ?? [];
    const rank = (member: ParticipantId) => members.findIndex(({ id }) => id.compare(member) === 0);
    const replaces =
      held === undefined ||
      held.e.isOlderThan(started.e) ||
      (held.e.number === started.e.number && rank(started.sender) < rank(held.sender));
    if (!replaces) return;
    if (held?.sender.compare(started.sender) !== 0) this.heldEntries = [];
    this.heldEpoch = started;
  }

  /**
   * Follows a new leader: acknowledges its epoch with its last entry,
   * applies the entries kept with it, then resends its pending proposal
   * (DR-03). Whether the domain let it.
   */
  private follow({ sender, e }: Started): boolean {
    const replica = this.host.replica();
    if (replica === undefined) return false;
    const followed = replica.session.follow(sender, e, e);
    if (typeof followed === 'string') return false;
    const following = replica.record(followed);
    this.host.keep(following, followed.events);
    this.settle('follower');
    const { last } = following.session;
    this.mesh.sendTo(sender, {
      t: 'EpochAck',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    const held = this.heldEpoch?.sender.compare(sender) === 0 ? this.heldEntries : [];
    this.heldEpoch = undefined;
    this.heldEntries = [];
    for (const { entry, e: sent } of held) this.pipeline.entry(entry, sent);
    this.pipeline.leaderChanged();
    return true;
  }

  /**
   * Its election: the EpochStarted kept aside, if its sender is heard;
   * otherwise, its page hidden, it ranks nobody and waits; else it ranks by
   * seniority the members heard, not away, not gone and not skipped, itself
   * included. The first leads; another waits ELECTION_WAIT for its
   * EpochStarted, then skips it and ranks again (message protocol, Election).
   */
  private elect(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const held = this.heldEpoch;
    if (held !== undefined && this.mesh.isHeard(held.sender) && this.follow(held)) return;
    this.heldEpoch = undefined;
    this.heldEntries = [];
    this.role = 'candidate';
    this.cancelTimer();
    if (this.host.hidden()) return;
    const present = replica.session.members.filter(
      ({ id }) => this.canLead(id) && !this.skipped.has(key(id)),
    );
    const [first, ...rest] = present;
    if (first === undefined) return;
    const leader = Leadership.chooseLeader([first, ...rest]);
    if (leader.compare(replica.self) === 0) {
      this.lead(replica);
      return;
    }
    this.wait(ELECTION_WAIT, () => {
      this.skipped.add(key(leader));
      this.elect();
    });
  }

  /**
   * This device starts an epoch higher than any it knows and names every
   * member heard, itself and away ones included, but not those skipped; it
   * waits ELECTION_WAIT at most for their acknowledgements (Catching up).
   */
  private lead(replica: Replica): void {
    const started = replica.session.startEpoch(replica.self, this.knownEpoch);
    this.host.keep(replica.record(started), started.events);
    this.knownEpoch = started.session.epoch;
    const members = replica.session.members.flatMap(({ id }) =>
      this.mesh.isHeard(id) && !this.skipped.has(key(id)) && !this.leaving.has(key(id)) ? [id] : [],
    );
    this.settle('catchingUp');
    this.named = members.filter((member) => member.compare(replica.self) !== 0);
    const { last } = started.session;
    this.mesh.broadcast({
      t: 'EpochStarted',
      body: { members, lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    if (this.named.length === 0) this.acksEnded();
    else this.wait(ELECTION_WAIT, () => this.acksEnded());
  }

  /** Every member named acknowledged, or ELECTION_WAIT passed: a later EpochAck changes no source. */
  private acksEnded(): void {
    this.cancelTimer();
    this.named = [];
    this.nextSource();
  }

  /**
   * The source: the member still heard, not given up, whose acknowledged log
   * is the longest and goes further than its own; with none, it has caught up.
   */
  private nextSource(): void {
    const own = this.host.replica()?.session.last;
    if (own === undefined) return;
    let longest: Ack | undefined;
    for (const ack of this.acks.values()) {
      if (this.givenUp.has(key(ack.member)) || !this.mesh.isHeard(ack.member)) continue;
      if (ack.last.isAfter(longest?.last ?? own)) longest = ack;
    }
    this.source = longest;
    if (longest === undefined) this.caughtUp();
    else if (this.mesh.reaches(longest.member)) this.requestEntries();
    else this.giveUp();
  }

  /**
   * Asks the source for the page after its own last entry, and waits
   * ENTRIES_WAIT for it, counted from the first request for that page: a
   * request sent again on a route change does not count it again, so that
   * route changes do not extend it (Catching up, K4).
   */
  private requestEntries(again = false): void {
    const last = this.host.replica()?.session.last;
    const source = this.source;
    if (last === undefined || source === undefined) return;
    this.mesh.sendTo(source.member, {
      t: 'EntriesRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    if (!again || this.timer === undefined) this.wait(ENTRIES_WAIT, () => this.giveUp());
  }

  /** A source that no route reaches, or that does not answer: the next longest log, or its own. */
  private giveUp(): void {
    if (this.source !== undefined) this.givenUp.add(key(this.source.member));
    this.source = undefined;
    this.nextSource();
  }

  /**
   * This device has the longest log of its group: it removes the members
   * that left, a leader that left included, numbers participant-disconnected
   * for the members already silent, then numbers what it kept aside, its
   * own kept proposals first (SC-19, SC-22, SC-29, DR-03, DR-17).
   */
  private caughtUp(): void {
    this.settle('leader');
    this.removeLeaving();
    this.disconnectSilent();
    this.pipeline.leaderChanged();
    const aside = this.rejoinsAside;
    this.rejoinsAside = [];
    for (const { link, body } of aside) this.joinRequest(link, body);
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
      if (id.compare(replica.self) === 0 || this.leaving.has(key(id)) || this.mesh.isHeard(id)) {
        continue;
      }
      const disconnected = replica.session.disconnect(id, app);
      // A participant merged in and numbered disconnected: a later JoinRequest of it is a new return (step 4).
      this.mergedIn.delete(key(id));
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
      if (replica === undefined || app === undefined || !this.leaving.has(key(id))) continue;
      const removed = replica.session.remove(id, app);
      this.host.keep(replica.record(removed), removed.events);
      if (removed.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: removed.entry });
    }
  }

  /** An election ends, or a new leader starts catching up: what the election kept is forgotten. */
  private settle(role: Role): void {
    this.cancelTimer();
    this.role = role;
    this.skipped.clear();
    this.gone.clear();
    this.named = [];
    this.acks.clear();
    this.givenUp.clear();
    this.source = undefined;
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
