import type { Applied, DomainEvent, Refusal } from '../domain/applied.ts';
import { Branches } from '../domain/branches.ts';
import type { Entry } from '../domain/entry.ts';
import { Epoch } from '../domain/epoch.ts';
import type { GroupSummary, MergeAdmission } from '../domain/group-summary.ts';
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
  type GroupSeenBody,
  type HeartbeatBody,
  type JoinRequestBody,
  type LastEntryBody,
  type Snapshot,
} from '../protocol/codec.ts';
import { ELECTION_WAIT, ENTRIES_WAIT, JOIN_RETRY, SILENCE_TIMEOUT } from '../protocol/constants.ts';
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
  /** The kept leader's EpochStarted named this device in refused, over the app's maximum (step 4). */
  refusedInMerge(): void;
}

/**
 * A merge under way on this device, one at a time (message protocol,
 * Linking groups again): the latest summary of each leader; the partner,
 * the other leader of the pair, which its own leader's summary names in
 * `to`; its own summary's members; on the leader that a returning
 * participant's JoinRequest reached, that request and the link it came by;
 * on a returner that still follows a leader, its view of that group, which
 * pairs with nothing; once decided against its own group, the kept leader,
 * the higher of the two epochs, and JOIN_RETRY, after which it asks for its
 * merge Snapshot, or, in both summaries, no merge Snapshot awaited; on the
 * kept leader while it catches up, what it numbers once caught up; before
 * the decision, the timer that drops the merge without evidence of the
 * partner (step 1).
 */
interface Merge {
  summaries: GroupSummary[];
  partner?: ParticipantId;
  /** The members of this device's own summary, itself included. */
  readonly followers: readonly ParticipantId[];
  readonly returner?: { readonly body: JoinRequestBody; readonly link: LinkId };
  readonly view?: GroupSummary;
  /** On a member that comes back, the summary that its JoinRequest carries, the same for a repeat. */
  readonly returned?: GroupSummary;
  keptLeader?: ParticipantId;
  above?: Epoch;
  inBoth?: boolean;
  /** Decided for its own leader's branch: its part ends at that leader's EpochStarted (step 4). */
  kept?: boolean;
  keeping?: Keeping;
  timer?: TimerId;
}

/** The kept leader's merge while it catches up from its own group first (step 4). */
interface Keeping {
  readonly own: GroupSummary;
  readonly other: GroupSummary;
  readonly admission: MergeAdmission;
  readonly epoch: Epoch;
}

/**
 * The kept leader's record of a participant of the other group that it
 * merged in, or refused over the app's maximum (Linking groups again,
 * step 4, A repeat or a new return): the other group's summary that it
 * merged, its own that it sent, the merge's epoch, in whose entry epoch the
 * merge Snapshot's last entry is, and for a member refused, the
 * EpochStarted that names it in refused.
 */
interface MergedIn {
  readonly other: GroupSummary;
  readonly own: GroupSummary;
  readonly epoch: Epoch;
  readonly refused?: EpochStartedBody;
}

/** A member's last Heartbeat: the leader it follows, in that epoch, and the partner it names. */
interface Beat {
  readonly leader: ParticipantId;
  readonly merging: ParticipantId | undefined;
  readonly e: Epoch;
}

/** Whether two summaries have the same epoch, leader and last sequence number: a merge's repeat. */
const sameGroup = (one: GroupSummary, other: GroupSummary) =>
  one.epoch.number === other.epoch.number &&
  one.leader.compare(other.leader) === 0 &&
  one.lastSequence === other.lastSequence;

/** Whether the summary lists the participant among its members. */
const lists = (summary: GroupSummary, member: ParticipantId) =>
  summary.members.some(({ participant }) => participant.compare(member) === 0);

/** The higher of two epochs. */
const higher = (one: Epoch, other: Epoch) => (one.isOlderThan(other) ? other : one);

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
  /**
   * As a candidate, the first in rank whose EpochStarted it awaits: while it is
   * a candidate, the timer is always that ELECTION_WAIT.
   */
  private awaited: ParticipantId | undefined;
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
  /** As the kept leader of a merge, the EpochStarted that it sent, in that merge's epoch (step 4). */
  private mergeStarted: { readonly body: EpochStartedBody; readonly epoch: Epoch } | undefined;
  /** The returning participants' JoinRequests that reached it while it caught up, in their order. */
  private rejoinsAside: { readonly link: LinkId; readonly body: JoinRequestBody }[] = [];
  /** Each member's last Heartbeat (Two groups meet, pairs). */
  private readonly beats = new Map<string, Beat>();
  /** As a follower, the other leader that its GroupSeen named, until SILENCE_TIMEOUT later. */
  private seen: { readonly leader: ParticipantId; readonly timer: TimerId } | undefined;
  /** As a follower with no merge under way, another leader's summary, kept aside for SILENCE_TIMEOUT. */
  private summaryAside: { readonly summary: GroupSummary; readonly timer: TimerId } | undefined;
  /** SILENCE_TIMEOUT after heldEpoch arrived: if its leader is still heard, two groups meet. */
  private heldTimer: TimerId | undefined;
  /**
   * As a follower of a merge's kept group, the other branch's members, never a source of its
   * catching up until a Heartbeat of the kept leader shows its last entry above `above`, in the
   * merge's epoch or a later one (Catching up).
   */
  private outsiders:
    | { readonly leader: ParticipantId; readonly above: Epoch; readonly members: ParticipantId[] }
    | undefined;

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
   * leader, an election starts (SC-19); if it is the kept leader of a merge
   * decided against this device's branch, the merge is abandoned; then a
   * follower that never followed the merge's EpochStarted and still hears
   * its own leader keeps following it, and any other device leads an epoch
   * of its own, naming the members whose latest Heartbeat names it (step
   * 4); on the leader, once caught up, the member is disconnected (SC-22).
   */
  silenceOf(member: ParticipantId): void {
    const replica = this.host.replica();
    if (replica !== undefined && this.awaitsMergeFrom(member)) {
      // The kept leader vanished before the merge's outcome: the merge is abandoned first, then
      // it leads an epoch of its own, never an election across branches (step 4).
      const { leader } = replica.session;
      const stays =
        this.follows(leader) && leader.compare(member) !== 0 && this.mesh.isHeard(leader);
      this.abandon(true);
      if (!stays) this.lead(replica, true);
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
   * nothing of its elections, catching up, held epoch or merges; a session
   * joined next starts from the first epoch.
   */
  forget(): void {
    this.settle('follower');
    this.endMerge();
    this.mergedIn.clear();
    this.outsiders = undefined;
    this.rejoinsAside = [];
    this.leaving.clear();
    this.beats.clear();
    this.knownEpoch = Epoch.FIRST;
    this.clearHeld();
    this.clearSeen();
    this.clearAside();
  }

  /** The member's page is visible again: if it is the leader, heard, an election under way ends (DR-07). */
  backOf(member: ParticipantId): void {
    if (this.role === 'candidate' && this.isLeader(member) && this.canLead(member)) {
      this.settle('follower');
    }
  }

  /**
   * A Heartbeat. From the partner of its undecided merge, on a leader:
   * naming this leader in merging, evidence that keeps the merge; naming
   * another partner, the leader is unpaired and drops it (step 1, pairs).
   * From the leader it follows: one that names another leader, in a newer
   * epoch, starts its election as if that leader were gone; otherwise it
   * ends an election under way, if that leader is not away (DR-07); with no
   * partner in merging, it ends this follower's undecided merge, and above
   * the summaries' epochs, its part of a merge that kept that leader's
   * branch (step 4). From any other member, a leader other than its own
   * that is alive means that two groups meet. As a merge's kept leader, a
   * Heartbeat of a participant that it merged in, whose last entry is in
   * the merge's entry epoch or a later one, shows that it adopted its merge
   * Snapshot: the record goes (step 4).
   */
  heartbeat(sender: ParticipantId, body: HeartbeatBody, e: Epoch): void {
    const { leader, lastEntryEpoch, merging } = body;
    if (
      this.outsiders?.leader.compare(sender) === 0 &&
      this.outsiders.above.isOlderThan(lastEntryEpoch.epoch)
    ) {
      this.outsiders = undefined;
    }
    const record = this.mergedIn.get(key(sender));
    if (record !== undefined && lastEntryEpoch.epoch.number >= record.epoch.number) {
      this.mergedIn.delete(key(sender));
    }
    this.beats.set(key(sender), { leader, merging, e });
    const replica = this.host.replica();
    if (replica === undefined || replica.self.compare(sender) === 0) return;
    const merge = this.merge;
    if (merge?.partner?.compare(sender) === 0 && this.undecided(merge) && this.leads()) {
      if (merging?.compare(replica.self) === 0) this.armEvidence(merge);
      else if (merging !== undefined) this.endMerge();
    }
    if (!this.isLeader(sender)) {
      this.meets(sender, leader, e);
      return;
    }
    if (leader.compare(sender) !== 0 && replica.session.epoch.isOlderThan(e)) {
      this.gone.add(key(sender));
      this.elect();
    } else if (leader.compare(sender) === 0) {
      this.backOf(sender);
      if (merge === undefined || merge.keptLeader !== undefined) return;
      if (merge.summaries.every((one) => one.epoch.isOlderThan(e))) {
        // Its leader's EpochStarted lost, a Heartbeat above the summaries' epochs ends its part (step 4).
        this.endMerge();
        this.host.merged(false);
      } else if (
        this.undecided(merge) &&
        merge.partner !== undefined &&
        merging === undefined &&
        merge.view === undefined
      ) {
        // Its leader dropped the merge: its part ends undecided (A follower's undecided merge).
        this.endUndecided(merge);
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
   * A new leader started its epoch. A device that it names in refused, from
   * the kept leader of the merge that it decided, above both summaries'
   * epochs, leaves the session (step 4). Decided against its own branch, it
   * follows no EpochStarted but its kept leader's and, while it still
   * follows it, its own leader's, at which it abandons the merge first
   * (step 4). From another leader, one that does
   * not name it, or one with the epoch number of the leader it follows,
   * named or not, means that two groups meet: it follows one leader per
   * epoch number. A participant that it names follows it if the leader it
   * follows is silent, away, gone or the sender, if its own page is hidden,
   * if it is a candidate, or if the merge kept the sender's branch;
   * otherwise it keeps it aside until its own election starts. A follower
   * whose own leader's branch a merge kept ends its part of the merge at
   * that leader's EpochStarted that it follows, even with one summary of
   * the two, and so does a device in both summaries at the kept leader's
   * (Linking groups again, step 4).
   */
  epochStarted(sender: ParticipantId, body: EpochStartedBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    if (this.knownEpoch.isOlderThan(e)) this.knownEpoch = e;
    const merge = this.merge;
    const awaited = this.awaitsMergeFrom(sender);
    if (includes(body.refused, replica.self)) {
      if (awaited && merge?.above?.isOlderThan(e) === true) {
        this.endMerge();
        this.host.refusedInMerge();
      }
      return;
    }
    const { leader, epoch } = replica.session;
    if (merge?.keptLeader !== undefined && merge.inBoth !== true && !awaited) {
      // Decided against its own branch: it follows no EpochStarted but its kept leader's, and its
      // own leader's, which abandoned the merge, at which it abandons it too (step 4).
      if (leader.compare(sender) !== 0 || !this.follows(sender) || !epoch.isOlderThan(e)) return;
      this.abandon(true);
    }
    const named = includes(body.members, replica.self);
    const ownLeader = leader.compare(sender) === 0;
    if (!ownLeader && !awaited && (!named || epoch.number === e.number)) {
      this.meets(sender, sender, e);
      return;
    }
    if (!named) return;
    const free =
      awaited ||
      this.role === 'candidate' ||
      this.host.hidden() ||
      !this.canLead(leader) ||
      ownLeader;
    if (free && this.follow({ sender, body, e })) {
      const ends =
        ownLeader && leader.compare(replica.self) !== 0 && merge?.keptLeader === undefined;
      if (merge !== undefined && this.merge === merge && (ends || merge.inBoth === true)) {
        this.endMerge();
        this.host.merged(false);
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
   * A member that comes back starts its merge: as a leader, the summary of
   * its group, a group of one when it hears no other member; as a follower,
   * its view of its leader's group, which pairs with nothing; the same one
   * again for a repeat, until the merge's outcome or its drop (Linking
   * groups again, step 1).
   */
  returning(): GroupSummary | undefined {
    const replica = this.host.replica();
    if (replica === undefined) return undefined;
    const mine = this.merge?.returned;
    if (mine !== undefined) return mine;
    const leads = this.leads();
    const followers = leads ? this.ownGroup(replica) : this.viewOf(replica);
    const summary = replica.session.summary(followers);
    this.endMerge();
    const merge: Merge = {
      summaries: [summary],
      followers,
      returned: summary,
      ...(leads ? {} : { view: summary }),
    };
    this.merge = merge;
    this.armEvidence(merge);
    return summary;
  }

  /**
   * On the leader, a returning participant's JoinRequest, which carries the
   * summary of its group. One whose group names this leader in its own
   * epoch comes from a participant that still follows it: it gets this
   * leader's summary alone, and no merge starts. While the kept leader of a
   * merge catches up, one from the other summary is dropped and another
   * refused with busy; while it catches up after an election, kept aside;
   * during another merge, refused with busy, the merge's returner answered
   * with its summary again. A member refused over the maximum gets its
   * EpochStarted again; a repeat of a merge, whose group has the epoch,
   * leader and last sequence number of the summary merged, gets its summary
   * and Snapshot again; any other starts a new merge: with the returner
   * when it leads its group, a pair at once; with the leader that its view
   * names otherwise (Linking groups again, steps 1 and 4).
   */
  joinRequest(link: LinkId, body: JoinRequestBody): void {
    const replica = this.host.replica();
    const { group, participant } = body;
    if (replica === undefined || group === undefined) return;
    const { session, self } = replica;
    if (group.leader.compare(self) === 0 && group.epoch.number === session.epoch.number) {
      this.mesh.send(
        link,
        { t: 'GroupSummary', body: session.summary(this.ownGroup(replica)) },
        participant,
      );
      return;
    }
    const merge = this.merge;
    if (merge?.keeping !== undefined) {
      if (!lists(merge.keeping.other, participant)) {
        this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'busy' } }, participant);
      }
      return;
    }
    if (this.role === 'catchingUp') {
      this.rejoinsAside.push({ link, body });
      return;
    }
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
    if (record?.refused !== undefined) {
      this.mesh.send(link, { t: 'EpochStarted', body: record.refused }, participant);
      return;
    }
    if (record !== undefined && sameGroup(record.other, group)) {
      // Its GroupSummary or its merge Snapshot was lost: both go again.
      this.mesh.send(link, { t: 'GroupSummary', body: record.own }, participant);
      this.mesh.send(link, { t: 'Snapshot', body: session }, participant);
      return;
    }
    this.mergedIn.delete(key(participant));
    const followers = this.ownGroup(replica).filter((id) => id.compare(participant) !== 0);
    if (group.leader.compare(participant) !== 0) {
      // Its view of another leader's group pairs with nothing: that leader answers this summary.
      if (this.namesOtherPartner(group.leader)) return;
      const own = session.summary(followers, group.leader);
      const started: Merge = {
        summaries: [own],
        followers,
        partner: group.leader,
        returner: { body, link },
      };
      this.merge = started;
      this.armEvidence(started);
      this.mesh.broadcast({ t: 'GroupSummary', body: own });
      return;
    }
    const own = session.summary(followers, participant);
    const started: Merge = {
      summaries: [own, group],
      followers,
      partner: participant,
      returner: { body, link },
    };
    this.merge = started;
    this.armEvidence(started);
    this.mesh.send(link, { t: 'GroupSummary', body: own }, participant);
    this.mesh.broadcast({ t: 'GroupSummary', body: own }, participant);
    this.mesh.broadcast({ t: 'GroupSummary', body: group }, participant);
    this.decide();
  }

  /**
   * A GroupSummary from a member. On a leader: with no merge under way, one
   * that names it in `to` starts the merge, its sender's leader the
   * partner, and any other is dropped; during a merge, its partner's summary
   * naming it is evidence and makes the pair, naming another partner
   * unpairs it, and a third leader's is dropped. On a follower: its own
   * leader's summary starts or replaces its part of the merge, one with no
   * `to` answering its return as a participant that still follows that
   * leader, nothing to merge; another leader's, the latest kept, is kept
   * aside for SILENCE_TIMEOUT with no merge under way, its leader told with
   * GroupSeen. With a pair, every device decides (step 1, pairs).
   */
  groupSummary(sender: ParticipantId, summary: GroupSummary): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { self, session } = replica;
    const merge = this.merge;
    // With no merge under way, only a member makes two groups meet; a returner's merge hears any leader.
    if (summary.leader.compare(self) === 0 || (merge === undefined && !this.isMember(sender)))
      return;
    if (this.leads()) {
      if (merge === undefined) {
        if (summary.to?.compare(self) !== 0) return;
        const followers = this.ownGroup(replica);
        const own = session.summary(followers, summary.leader);
        const started: Merge = { summaries: [own, summary], followers, partner: summary.leader };
        this.merge = started;
        this.armEvidence(started);
        this.mesh.broadcast({ t: 'GroupSummary', body: own });
        this.decide();
        return;
      }
      if (!this.undecided(merge)) return;
      if (merge.partner === undefined && summary.to?.compare(self) === 0) {
        // A returner leading its group: the leader whose code it read answers.
        merge.partner = summary.leader;
      }
      if (merge.partner?.compare(summary.leader) !== 0) return;
      if (summary.to?.compare(self) !== 0) {
        this.endMerge();
        return;
      }
      this.armEvidence(merge);
      this.keepLatest(merge, summary);
      this.decide();
      return;
    }
    const ownLeader = summary.leader.compare(session.leader) === 0;
    if (ownLeader && summary.to === undefined) {
      if (merge?.view !== undefined && summary.epoch.number === session.epoch.number) {
        // A participant that still follows its leader read a code: nothing to merge.
        this.endMerge();
        this.host.merged(false);
      }
      return;
    }
    if (merge === undefined && !ownLeader) {
      this.keepAside(summary);
      this.meets(sender, summary.leader, summary.epoch);
      return;
    }
    const part = merge ?? { summaries: [], followers: [self] };
    if (!this.undecided(part)) return;
    this.merge = part;
    this.keepLatest(part, summary);
    if (ownLeader) {
      part.partner = summary.to;
      const aside = this.summaryAside;
      if (aside?.summary.leader.compare(summary.to ?? self) === 0) {
        this.keepLatest(part, aside.summary);
      }
      this.clearAside();
      this.clearSeen();
      this.armFollower(part);
    }
    this.decide();
  }

  /**
   * On the leader, a follower's GroupSeen: with no merge under way, as if
   * it had heard that leader itself, even while it catches up. Dropped when
   * it names this leader, during another merge, when it names the leader
   * and epoch of a summary in its records of a merge, or when the named
   * leader's last Heartbeat names this leader in its epoch; a device that
   * does not lead drops it (Two groups meet).
   */
  groupSeen(sender: ParticipantId, { leader, epoch }: GroupSeenBody): void {
    const replica = this.host.replica();
    if (replica === undefined || !this.leads() || !this.isMember(sender)) return;
    if (leader.compare(replica.self) === 0 || this.merge !== undefined) return;
    if (this.merged(leader, epoch)) return;
    const beat = this.beats.get(key(leader));
    if (
      beat?.leader.compare(replica.self) === 0 &&
      beat.e.number === replica.session.epoch.number &&
      this.mesh.isHeard(leader)
    ) {
      return;
    }
    this.meetAsLeader(leader);
  }

  /**
   * The partner that this device's Heartbeat names in merging: as a leader
   * with a merge under way, until it ends or is dropped, the decision and
   * its catching up as kept leader included (step 1, pairs).
   */
  partnerShown(): ParticipantId | undefined {
    return this.leads() ? this.merge?.partner : undefined;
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
    this.clearHeld();
    this.endMerge();
    this.pipeline.merged();
    this.host.merged(true);
  }

  /**
   * On the leader, a ResyncRequest from a participant of a merge's other
   * group: dropped while the kept leader catches up; a member refused over
   * the maximum gets its EpochStarted again; one whose merge Snapshot may
   * have been lost gets it again; a member that the merge's EpochStarted
   * names, still in an epoch below it with no record, a device in both
   * summaries, gets that EpochStarted again (step 4). Whether it answered.
   */
  resyncRequest(sender: ParticipantId, e: Epoch): boolean {
    const replica = this.host.replica();
    if (replica === undefined) return false;
    const keeping = this.merge?.keeping;
    if (keeping !== undefined && lists(keeping.other, sender)) return true;
    const record = this.mergedIn.get(key(sender));
    const started = this.mergeStarted;
    if (
      record === undefined &&
      started !== undefined &&
      started.epoch.number === replica.session.epoch.number &&
      e.isOlderThan(started.epoch) &&
      includes(started.body.members, sender)
    ) {
      this.mesh.sendTo(sender, { t: 'EpochStarted', body: started.body });
      return true;
    }
    if (record === undefined) return false;
    if (record.refused !== undefined) {
      this.mesh.sendTo(sender, { t: 'EpochStarted', body: record.refused });
    } else {
      this.mesh.sendTo(sender, { t: 'Snapshot', body: replica.session });
    }
    return true;
  }

  /**
   * With a pair of summaries, every device decides the same way (D-15): a
   * leader on its own summary and its partner's, a follower on its own
   * leader's latest summary and the summary of the leader that it names.
   * The kept leader starts the merge's epoch; a follower of the kept group
   * ends its part at that epoch; a device in both summaries applies the
   * decision as of the kept group, one in neither leads an epoch of its own
   * above the merge's; a device of the other group follows the kept leader,
   * keeps its entries aside until its merge Snapshot and asks for it
   * JOIN_RETRY after the decision, again after each such wait (steps 1 to 4).
   */
  private decide(): void {
    const replica = this.host.replica();
    const merge = this.merge;
    if (replica === undefined || merge === undefined || !this.undecided(merge)) return;
    const { self } = replica;
    const own = merge.summaries.find((one) => one.leader.compare(replica.session.leader) === 0);
    if (own === undefined || own === merge.view) return;
    if (own.to === undefined && own.leader.compare(self) !== 0) return;
    const other = merge.summaries.find(
      (one) =>
        one !== own &&
        (own.to === undefined
          ? one.to?.compare(own.leader) === 0
          : one.leader.compare(own.to) === 0 &&
            (one.to === undefined || one.to.compare(own.leader) === 0)),
    );
    if (other === undefined) return;
    const above = higher(own.epoch, other.epoch);
    this.cancelMergeTimer(merge);
    if (!lists(own, self) && !lists(other, self)) {
      // In neither summary: disconnected from both, it leads its group of one above the merge's epoch.
      this.endMerge();
      if (this.knownEpoch.isOlderThan(above.next())) this.knownEpoch = above.next();
      this.lead(replica);
      return;
    }
    const kept = Branches.chooseKeptBranch(own, other);
    if (kept.leader.compare(self) === 0) {
      this.keepBranch(replica, merge, own, other);
      return;
    }
    if (kept === own) {
      // Its own leader leads the merge's epoch, which it follows as any epoch.
      merge.kept = true;
      this.outsiders = {
        leader: own.leader,
        above,
        members: other.members.flatMap(({ participant }) =>
          lists(own, participant) ? [] : [participant],
        ),
      };
      return;
    }
    merge.keptLeader = other.leader;
    merge.above = above;
    if (lists(other, self)) {
      // In both summaries: it counts in the kept leader's own list, and awaits no merge Snapshot,
      // but asks the kept leader for its EpochStarted should it be lost.
      merge.inBoth = true;
      this.askForMergeSnapshot(merge);
      return;
    }
    this.pipeline.awaitMerge();
    this.askForMergeSnapshot(merge);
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
    if (kept !== undefined && this.heldEpoch?.sender.compare(kept) === 0) this.clearHeld();
    this.pipeline.mergeAbandoned();
    if (told) this.host.mergeAbandoned();
  }

  /**
   * JOIN_RETRY after the decision, and after each such wait, a ResyncRequest
   * asks for the merge Snapshot, or, in both summaries, for the merge's
   * EpochStarted (step 4).
   */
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
   * Its branch is kept: it starts an epoch higher than both, sends
   * EpochStarted naming both summaries' members, each once, its own first,
   * without the members refused over the app's maximum, which it names in
   * refused and records; then it catches up from its own group first, the
   * members in both summaries never its source, the merge still under way
   * (step 4).
   */
  private keepBranch(replica: Replica, merge: Merge, own: GroupSummary, other: GroupSummary): void {
    const admission = replica.session.mergeAdmission(own, other);
    const above = higher(own.epoch, other.epoch);
    const started = replica.session.startEpoch(replica.self, higher(this.knownEpoch, above));
    this.host.keep(replica.record(started), started.events);
    this.knownEpoch = started.session.epoch;
    const ours = own.members.map(({ participant }) => participant);
    const theirs = [
      ...admission.rejoined,
      ...admission.joined.map(({ participant }) => participant),
    ];
    const { last } = started.session;
    const body: EpochStartedBody = {
      members: [...ours, ...theirs],
      refused: admission.refused,
      lastSequence: last.n,
      lastEntryEpoch: last.entryEpoch,
    };
    this.mesh.broadcast({ t: 'EpochStarted', body });
    this.mergeStarted = { body, epoch: started.session.epoch };
    for (const id of admission.refused) {
      this.mergedIn.set(key(id), { other, own, epoch: started.session.epoch, refused: body });
    }
    merge.keeping = { own, other, admission, epoch: started.session.epoch };
    this.settle('catchingUp');
    this.named = ours.filter(
      (id) => id.compare(replica.self) !== 0 && !lists(other, id) && this.mesh.isHeard(id),
    );
    if (this.named.length === 0) this.acksEnded();
    else this.wait(ELECTION_WAIT, () => this.acksEnded());
  }

  /**
   * The kept leader has caught up: it numbers participant-rejoined for each
   * of the other summary's members that its replica holds, in that order,
   * participant-left for each member that the other summary's left names,
   * then participant-joined for each that it does not hold, with the
   * summary's display name or a new default and realAddress, so that admit
   * counts the places after the departures, as mergeAdmission does; it sends each of
   * those members its merge Snapshot, by the returner's link when no route
   * reaches it, and keeps its record of each (steps 4 and 6).
   */
  private finishKeep(keeping: Keeping): void {
    const { own, other, admission, epoch } = keeping;
    const merge = this.merge;
    for (const id of admission.rejoined) {
      this.number((session, app) => session.readmit(id, this.realAddressOf(other, id), app));
    }
    const self = this.host.replica()?.self;
    for (const id of other.left) {
      const member = this.host.replica()?.session.members.some((one) => one.id.compare(id) === 0);
      if (member === true && self?.compare(id) !== 0) {
        this.number((session, app) => session.remove(id, app));
      }
    }
    for (const { participant, displayName, realAddress } of admission.joined) {
      this.number((session, app) => session.admit(participant, displayName, realAddress, app));
    }
    const snapshot = this.host.replica()?.session;
    if (snapshot !== undefined) {
      for (const id of [...admission.rejoined, ...admission.joined.map((one) => one.participant)]) {
        this.mergedIn.set(key(id), { other, own, epoch });
        const link = merge?.returner?.link;
        if (!this.mesh.reaches(id) && link !== undefined) {
          this.mesh.send(link, { t: 'Snapshot', body: snapshot }, id);
        } else {
          this.mesh.sendTo(id, { t: 'Snapshot', body: snapshot });
        }
      }
    }
    this.endMerge();
    this.host.merged(false);
  }

  /** As the leader, numbers an entry with this command and sends it to everyone it reaches. */
  private number(command: (session: Session, app: AppAdapter) => Applied | Refusal): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    const applied = command(replica.session, app);
    if (typeof applied === 'string') return;
    this.host.keep(replica.record(applied), applied.events);
    if (applied.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: applied.entry });
  }

  /** Whether a member of the other summary publishes its real address, as that summary says (DR-02). */
  private realAddressOf(other: GroupSummary, id: ParticipantId): boolean {
    return (
      other.members.find(({ participant }) => participant.compare(id) === 0)?.realAddress ?? false
    );
  }

  /**
   * The members of this device's group, itself included, in seniority
   * order: as its leader, the connected members it hears, without those
   * whose last Heartbeat names another leader that is alive; as a
   * follower, itself alone.
   */
  private ownGroup(replica: Replica): ParticipantId[] {
    if (!this.isLeader(replica.self)) return [replica.self];
    return replica.session.members.flatMap(({ id, status }) => {
      if (id.compare(replica.self) === 0) return [id];
      const leader = this.beats.get(key(id))?.leader;
      const another =
        leader !== undefined && leader.compare(replica.self) !== 0 && this.canLead(leader);
      return status === 'connected' && this.mesh.isHeard(id) && !another ? [id] : [];
    });
  }

  /**
   * A returning follower's view of its leader's group: the members it hears
   * following that leader in its epoch, that leader and itself included
   * (Group summary).
   */
  private viewOf(replica: Replica): ParticipantId[] {
    const { leader, epoch } = replica.session;
    return replica.session.members.flatMap(({ id }) => {
      const beat = this.beats.get(key(id));
      const follows =
        beat !== undefined &&
        beat.leader.compare(leader) === 0 &&
        beat.e.number === epoch.number &&
        this.mesh.isHeard(id);
      return id.compare(leader) === 0 || id.compare(replica.self) === 0 || follows ? [id] : [];
    });
  }

  /**
   * A follower that no longer follows its leader, by an election or another
   * leader's EpochStarted: its part of a merge, undecided or decided for its
   * own leader's branch, ends, with nothing told; a part decided for the
   * other leader's branch, against its own or in both summaries, ends by the
   * rules of step 4 (P-KEPTFOLLOWER-02).
   */
  private stopsFollowing(): void {
    const merge = this.merge;
    // As a follower or a candidate: a part decided while its election was under way included.
    if (this.leads() || merge === undefined || merge.keptLeader !== undefined) return;
    this.endMerge();
  }

  /** The merge ends: its timer cancelled. */
  private endMerge(): void {
    if (this.merge !== undefined) this.cancelMergeTimer(this.merge);
    this.merge = undefined;
  }

  private cancelMergeTimer(merge: Merge): void {
    if (merge.timer !== undefined) this.clock.cancelTimer(merge.timer);
    merge.timer = undefined;
  }

  /** Whether the merge has not decided yet: no kept leader, no catching up as kept leader, not kept by its own leader. */
  private undecided(merge: Merge): boolean {
    return merge.keptLeader === undefined && merge.keeping === undefined && merge.kept !== true;
  }

  /** Whether this device leads its group. */
  private leads(): boolean {
    const replica = this.host.replica();
    return replica !== undefined && this.isLeader(replica.self);
  }

  /** Whether the participant is a member of this device's replica: only a member makes two groups meet. */
  private isMember(member: ParticipantId): boolean {
    return this.host.replica()?.session.members.some(({ id }) => id.compare(member) === 0) === true;
  }

  /** Whether the leader's last Heartbeat names a partner other than this device in merging. */
  private namesOtherPartner(leader: ParticipantId): boolean {
    const merging = this.beats.get(key(leader))?.merging;
    const self = this.host.replica()?.self;
    return (
      merging !== undefined &&
      self !== undefined &&
      merging.compare(self) !== 0 &&
      this.mesh.isHeard(leader)
    );
  }

  /** Whether a record of a merge holds the other summary of this leader, in this epoch. */
  private merged(leader: ParticipantId, epoch: Epoch): boolean {
    return [...this.mergedIn.values()].some(
      ({ other }) => other.leader.compare(leader) === 0 && other.epoch.number === epoch.number,
    );
  }

  /**
   * A message from a member shows another leader, in that epoch: if that
   * leader is alive (heard, not away, not gone), and is neither this
   * device's leader nor the sender of the EpochStarted kept aside in that
   * epoch (unless forced, its leader still heard SILENCE_TIMEOUT after it),
   * two groups meet. A leader starts the merge or waits for the other's
   * summary; a follower tells its leader (Two groups meet).
   */
  private meets(sender: ParticipantId, other: ParticipantId, e: Epoch, force = false): void {
    const replica = this.host.replica();
    if (replica === undefined || this.role === 'candidate' || !this.isMember(sender)) return;
    if (other.compare(replica.session.leader) === 0 || other.compare(replica.self) === 0) return;
    const held = this.heldEpoch;
    if (!force && held?.sender.compare(other) === 0 && held.e.number === e.number) return;
    if (!this.canLead(other)) return;
    if (this.leads()) {
      if (!this.merged(other, e)) this.meetAsLeader(other);
    } else this.tellLeader(other, e);
  }

  /**
   * As a leader with no merge under way, it starts step 1 with that leader
   * when the other has a larger identifier and its last Heartbeat names no
   * other partner; otherwise it waits for that leader's summary (pairs).
   */
  private meetAsLeader(other: ParticipantId): void {
    const replica = this.host.replica();
    if (replica === undefined || this.merge !== undefined) return;
    if (replica.self.compare(other) >= 0 || this.namesOtherPartner(other)) return;
    const followers = this.ownGroup(replica);
    const own = replica.session.summary(followers, other);
    const merge: Merge = { summaries: [own], followers, partner: other };
    this.merge = merge;
    this.armEvidence(merge);
    this.mesh.broadcast({ t: 'GroupSummary', body: own });
  }

  /**
   * As a follower with no merge under way, it tells its leader that two
   * groups meet, GroupSeen naming the other leader and its epoch, and again
   * SILENCE_TIMEOUT later while it still hears that group and no merge has
   * started (Two groups meet).
   */
  private tellLeader(other: ParticipantId, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined || this.merge !== undefined) return;
    if (this.seen?.leader.compare(other) === 0) return;
    this.clearSeen();
    this.mesh.sendTo(replica.session.leader, { t: 'GroupSeen', body: { leader: other, epoch: e } });
    const timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.seen = undefined;
      const now = this.host.replica();
      if (now === undefined || this.merge !== undefined || this.leads()) return;
      if (other.compare(now.session.leader) === 0 || !this.canLead(other)) return;
      this.tellLeader(other, this.beats.get(key(other))?.e ?? e);
    });
    this.seen = { leader: other, timer };
  }

  private clearSeen(): void {
    if (this.seen !== undefined) this.clock.cancelTimer(this.seen.timer);
    this.seen = undefined;
  }

  /** Another leader's summary, the latest, kept aside for SILENCE_TIMEOUT for its own leader's merge. */
  private keepAside(summary: GroupSummary): void {
    this.clearAside();
    const timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.summaryAside = undefined;
    });
    this.summaryAside = { summary, timer };
  }

  private clearAside(): void {
    if (this.summaryAside !== undefined) this.clock.cancelTimer(this.summaryAside.timer);
    this.summaryAside = undefined;
  }

  /** The merge keeps the latest summary of each leader, a later one replacing the earlier. */
  private keepLatest(merge: Merge, summary: GroupSummary): void {
    merge.summaries = [
      ...merge.summaries.filter((one) => one.leader.compare(summary.leader) !== 0),
      summary,
    ];
  }

  /**
   * On a leader, an undecided merge lasts only on evidence of its partner:
   * it is dropped SILENCE_TIMEOUT after its own summary, or after the last
   * evidence, which calls this again. A follower's merge with no summary of
   * its leader, a returner's view, ends the same way (step 1).
   */
  private armEvidence(merge: Merge): void {
    this.cancelMergeTimer(merge);
    merge.timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      merge.timer = undefined;
      if (this.merge === merge && this.undecided(merge)) this.endMerge();
    });
  }

  /** A follower's part ends undecided SILENCE_TIMEOUT after its leader's latest summary without the partner's. */
  private armFollower(merge: Merge): void {
    this.cancelMergeTimer(merge);
    merge.timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      merge.timer = undefined;
      if (this.merge === merge && this.undecided(merge)) this.endUndecided(merge);
    });
  }

  /** A follower's part ends undecided: it tells its leader again if the groups still meet (step 1). */
  private endUndecided(merge: Merge): void {
    const { partner } = merge;
    this.endMerge();
    const epoch = partner === undefined ? undefined : this.beats.get(key(partner))?.e;
    const self = this.host.replica()?.self;
    if (partner !== undefined && epoch !== undefined && self !== undefined) {
      this.meets(self, partner, epoch);
    }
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
    if (this.heldTimer !== undefined) this.clock.cancelTimer(this.heldTimer);
    // Its leader still heard SILENCE_TIMEOUT later, two groups meet (Following a new epoch).
    this.heldTimer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.heldTimer = undefined;
      const leader = this.host.replica()?.session.leader;
      if (this.heldEpoch !== started || leader === undefined || !this.canLead(leader)) return;
      this.meets(started.sender, started.sender, started.e, true);
    });
  }

  /** The EpochStarted kept aside, its entries and its timer are forgotten. */
  private clearHeld(): void {
    if (this.heldTimer !== undefined) this.clock.cancelTimer(this.heldTimer);
    this.heldTimer = undefined;
    this.heldEpoch = undefined;
    this.heldEntries = [];
  }

  /**
   * Follows a new leader: acknowledges its epoch with its last entry,
   * applies the entries kept with it, then resends its pending proposal
   * (DR-03). Whether the domain let it.
   */
  private follow({ sender, e }: Started): boolean {
    const replica = this.host.replica();
    if (replica === undefined) return false;
    const another = replica.session.leader.compare(sender) !== 0;
    const followed = replica.session.follow(sender, e, e);
    if (typeof followed === 'string') return false;
    if (another) this.stopsFollowing();
    const following = replica.record(followed);
    this.host.keep(following, followed.events);
    this.settle('follower');
    const { last } = following.session;
    this.mesh.sendTo(sender, {
      t: 'EpochAck',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    const held = this.heldEpoch?.sender.compare(sender) === 0 ? this.heldEntries : [];
    this.clearHeld();
    this.clearSeen();
    this.clearAside();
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
   * Called again during that wait with the same first in rank, it lets the
   * wait go on, never restarted.
   * None while decided against its own branch, until the merge's outcome or
   * abandon (step 4).
   */
  private elect(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    this.stopsFollowing();
    // Decided against its own branch: no election until the merge's outcome or abandon (step 4);
    // the JOIN_RETRY ResyncRequest gets a lost merge EpochStarted or Snapshot again.
    if (this.merge?.keptLeader !== undefined && this.merge.inBoth !== true) return;
    const held = this.heldEpoch;
    if (held !== undefined && this.mesh.isHeard(held.sender) && this.follow(held)) return;
    this.clearHeld();
    const awaited =
      this.role === 'candidate' && this.timer !== undefined ? this.awaited : undefined;
    this.role = 'candidate';
    this.awaited = undefined;
    if (this.host.hidden()) {
      this.cancelTimer();
      return;
    }
    const present = replica.session.members.filter(
      ({ id }) => this.canLead(id) && !this.skipped.has(key(id)),
    );
    const [first, ...rest] = present;
    if (first === undefined) {
      this.cancelTimer();
      return;
    }
    const leader = Leadership.chooseLeader([first, ...rest]);
    if (leader.compare(replica.self) === 0) {
      this.cancelTimer();
      this.lead(replica);
      return;
    }
    this.awaited = leader;
    // Still the first in rank that it awaits: its ELECTION_WAIT goes on, never restarted (SC-19).
    if (awaited?.compare(leader) === 0) return;
    this.wait(ELECTION_WAIT, () => {
      this.skipped.add(key(leader));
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
  private lead(replica: Replica, abandoned = false): void {
    const started = replica.session.startEpoch(replica.self, this.knownEpoch);
    this.host.keep(replica.record(started), started.events);
    this.knownEpoch = started.session.epoch;
    const members = replica.session.members.flatMap(({ id }) =>
      id.compare(replica.self) === 0 ||
      (this.mesh.isHeard(id) &&
        !this.skipped.has(key(id)) &&
        !this.leaving.has(key(id)) &&
        (!abandoned || this.beats.get(key(id))?.leader.compare(replica.self) === 0))
        ? [id]
        : [],
    );
    this.settle('catchingUp');
    this.named = members.filter((member) => member.compare(replica.self) !== 0);
    const { last } = started.session;
    this.mesh.broadcast({
      t: 'EpochStarted',
      body: { members, refused: [], lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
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
   * The source: the member still heard, not given up, not of the other
   * branch of the last merge it followed (outsiders), whose acknowledged log
   * is the longest and goes further than its own; with none, it has caught up.
   */
  private nextSource(): void {
    const own = this.host.replica()?.session.last;
    if (own === undefined) return;
    let longest: Ack | undefined;
    for (const ack of this.acks.values()) {
      if (this.givenUp.has(key(ack.member)) || !this.mesh.isHeard(ack.member)) continue;
      // The other branch of the last merge it followed is never a source (Catching up).
      if (this.outsiders !== undefined && includes(this.outsiders.members, ack.member)) continue;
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
    const keeping = this.merge?.keeping;
    this.settle('leader');
    if (keeping !== undefined) this.finishKeep(keeping);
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
    this.awaited = undefined;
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
