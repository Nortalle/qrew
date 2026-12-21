import type { DomainEvent } from '../domain/applied.ts';
import type { Entry } from '../domain/entry.ts';
import { Epoch } from '../domain/epoch.ts';
import { Leadership } from '../domain/leadership.ts';
import { LogPoint } from '../domain/log-point.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';
import { ENTRIES_PAGE, Session } from '../domain/session.ts';
import type { Clock, TimerId } from '../ports/clock.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import {
  type EntriesBody,
  type EpochStartedBody,
  fitsInMessage,
  type HeartbeatBody,
  type LastEntryBody,
  type Snapshot,
} from '../protocol/codec.ts';
import { ELECTION_WAIT, ENTRIES_WAIT } from '../protocol/constants.ts';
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
}

/**
 * Where this device is in the leadership (state-leadership): it follows a
 * leader, or leads one that has caught up; it is a candidate in an
 * election, waiting for the first in rank to start its epoch (or, its page
 * hidden, for any epoch that names it); or it leads a new epoch and catches
 * up. Merging comes with slice 5.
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
   * (DR-07). Two groups meeting, and the resync, come with slice 5.
   */
  heartbeat(sender: ParticipantId, { leader }: HeartbeatBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined || !this.isLeader(sender) || replica.self.compare(sender) === 0) {
      return;
    }
    if (leader.compare(sender) !== 0 && replica.session.epoch.isOlderThan(e)) {
      this.gone.add(key(sender));
      this.elect();
    } else if (leader.compare(sender) === 0) {
      this.backOf(sender);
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
   * that two groups meet, which the merge decides (slice 5).
   */
  epochStarted(sender: ParticipantId, body: EpochStartedBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    if (this.knownEpoch.isOlderThan(e)) this.knownEpoch = e;
    if (!includes(body.members, replica.self)) return;
    const { leader, epoch } = replica.session;
    const free =
      this.role === 'candidate' ||
      this.host.hidden() ||
      !this.canLead(leader) ||
      leader.compare(sender) === 0 ||
      epoch.number === e.number;
    if (free) this.follow({ sender, body, e });
    else if (epoch.isOlderThan(e)) this.hold({ sender, body, e });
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
   * actions in the entries replaced told discarded and its kept proposals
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

  /** The route to the member changed: a source is asked again, or given up when no route reaches it. */
  routeChanged(member: ParticipantId): void {
    if (this.role !== 'catchingUp' || this.source?.member.compare(member) !== 0) return;
    if (this.mesh.reaches(member)) this.requestEntries();
    else this.giveUp();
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

  /** Asks the source for the page after its own last entry, and waits ENTRIES_WAIT for it. */
  private requestEntries(): void {
    const last = this.host.replica()?.session.last;
    const source = this.source;
    if (last === undefined || source === undefined) return;
    this.mesh.sendTo(source.member, {
      t: 'EntriesRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    this.wait(ENTRIES_WAIT, () => this.giveUp());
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
