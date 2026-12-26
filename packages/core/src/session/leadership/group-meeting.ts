import type { Epoch } from '../../domain/epoch.ts';
import { type ParticipantId, ParticipantMap } from '../../domain/participant-id.ts';
import type { Replica } from '../../domain/replica.ts';
import type { Clock, TimerId } from '../../ports/clock.ts';
import type { GroupSeenBody } from '../../protocol/messages.ts';
import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../../protocol/constants.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { LeadershipHost, GroupMeetingLinks, LeadershipPorts } from './parts.ts';

/** A member's last Heartbeat: the leader it follows, in that epoch, and the partner it names. */
export interface Beat {
  readonly leader: ParticipantId;
  readonly merging: ParticipantId | undefined;
  readonly e: Epoch;
}

/** What the other parts read of the groups that this device hears. */
export interface GroupView {
  /**
   * The members of this device's group, itself included, in seniority
   * order: as its leader, the connected members it hears, without those
   * whose last Heartbeat names another leader that is alive; as a
   * follower, itself alone.
   */
  ownGroup(replica: Replica): ParticipantId[];
  /**
   * A returning follower's view of its leader's group: the members it hears
   * following that leader in its epoch, that leader and itself included
   * (Group summary).
   */
  viewOf(replica: Replica): ParticipantId[];
  /** Whether the leader's last Heartbeat names a partner other than this device in merging. */
  namesOtherPartner(leader: ParticipantId): boolean;
  /** Whether the leader's last Heartbeat names this device in merging (P-VANISH-12). */
  namesAsPartner(leader: ParticipantId): boolean;
  /**
   * Whether the latest Heartbeat of a member heard within SILENCE_TIMEOUT
   * names that device as its leader (P-PAIR-12).
   */
  namedAsLeader(leader: ParticipantId): boolean;
  /** Whether the member's last Heartbeat names this leader. */
  namesAsLeader(member: ParticipantId, leader: ParticipantId): boolean;
  /** The epoch of the member's last Heartbeat. */
  lastEpochOf(member: ParticipantId): Epoch | undefined;
}

/**
 * Two groups meet (message protocol, Two groups meet): a message from a
 * member shows another live leader; a leader starts the merge with it or
 * waits for its summary, a follower tells its leader with GroupSeen.
 */
export class GroupMeeting implements GroupView {
  /** Each member's last Heartbeat (Two groups meet, pairs). */
  private readonly beats = new ParticipantMap<Beat>();
  /**
   * The latest epoch in which a message that makes two groups meet showed
   * each device leading: its own Heartbeat, a member's naming it, its
   * EpochStarted or its summary, or a follower's part of a merge that ended
   * undecided with that device as partner; never one that the device's
   * last Heartbeat contradicts (F5).
   */
  private readonly ledIn = new ParticipantMap<Epoch>();
  /** When a message of a member, its own or naming it, last showed each device leading (P-PAIR-10). */
  private readonly shownAt = new ParticipantMap<number>();
  /** As a leader, when a follower's GroupSeen last named each device (P-PAIR-10). */
  private readonly seenAt = new ParticipantMap<number>();
  /** As a follower, the other leader that its GroupSeen named, until SILENCE_TIMEOUT later. */
  private seen: { readonly leader: ParticipantId; readonly timer: TimerId } | undefined;
  private readonly mesh: MeshRunner;
  private readonly clock: Clock;
  private readonly host: LeadershipHost;

  constructor(
    { mesh, clock, host }: LeadershipPorts,
    private readonly parts: GroupMeetingLinks,
  ) {
    this.mesh = mesh;
    this.clock = clock;
    this.host = host;
  }

  /** A member's Heartbeat: its last one is kept. */
  heard(sender: ParticipantId, beat: Beat): void {
    this.beats.set(sender, beat);
  }

  /**
   * On the leader, a member's EpochAck of its epoch, the envelope's epoch
   * being the leader's, from a member of its replica: kept as that member's
   * Heartbeat naming this leader in that epoch, until its next Heartbeat,
   * unless one of that epoch or a later one is kept already. A follower
   * that has just followed this leader's EpochStarted, its last Heartbeat
   * naming the leader of its former group, is so in this leader's next
   * summary, not in neither summary of the next merge (P-SUMMARY-17).
   */
  acknowledged(sender: ParticipantId, e: Epoch): void {
    const replica = this.host.replica();
    const { election } = this.parts;
    if (replica === undefined || !election.isLeader(replica.self)) return;
    const { epoch } = replica.session;
    if (e.number !== epoch.number || !election.isMember(sender)) return;
    const beat = this.beats.get(sender);
    if (beat !== undefined && !beat.e.isOlderThan(epoch)) return;
    this.beats.set(sender, { leader: replica.self, merging: undefined, e: epoch });
  }

  /** This device leaves (SC-29): it keeps no Heartbeat and tells its leader nothing more. */
  forget(): void {
    this.beats.clear();
    this.ledIn.clear();
    this.shownAt.clear();
    this.seenAt.clear();
    this.clearSeen();
  }

  /**
   * On the leader, a follower's GroupSeen: as if it had heard that leader
   * itself, even while it catches up, the named leader counting among the
   * live leaders, during another merge too, which it starts nothing during
   * (P-PAIR-10). Dropped when it names this leader, when it names the
   * leader and epoch of a summary in its records of a merge, or when the
   * named device no longer leads in that epoch, its last Heartbeat naming
   * another leader in an epoch not below (F5); a device that does not lead
   * drops it (Two groups meet).
   */
  groupSeen(sender: ParticipantId, { leader, epoch }: GroupSeenBody): void {
    const replica = this.host.replica();
    const election = this.parts.election;
    if (replica === undefined || !election.leads() || !election.isMember(sender)) return;
    if (leader.equals(replica.self)) return;
    if (this.parts.kept.merged(leader, epoch) || this.followsSince(leader, epoch)) return;
    this.ledAtLeast(leader, epoch);
    this.seenAt.set(leader, this.clock.now());
    this.meetAsLeader();
  }

  /**
   * A message from a member shows another leader, in that epoch: if that
   * leader is alive (heard, not away, not gone), its own last Heartbeat
   * naming no other leader in an epoch not below (F5), and is neither this
   * device's leader nor the sender of the EpochStarted kept aside in that
   * epoch (unless forced, its leader still heard SILENCE_TIMEOUT after it),
   * two groups meet. A leader starts the merge or waits for the other's
   * summary; a follower tells its leader (Two groups meet).
   */
  meets(sender: ParticipantId, other: ParticipantId, e: Epoch, force = false): void {
    const replica = this.host.replica();
    const election = this.parts.election;
    if (replica === undefined || election.candidate() || !election.isMember(sender)) return;
    if (other.equals(replica.session.leader) || other.equals(replica.self)) return;
    const held = election.held();
    if (!force && held?.sender.equals(other) === true && held.e.number === e.number) return;
    if (!election.canLead(other) || this.followsSince(other, e)) return;
    this.shownLeading(other, e);
    if (election.leads()) this.meetAsLeader();
    else this.tellLeader(other, e);
  }

  /**
   * On a leader, another leader's summary that does not name it, from a
   * member: it starts no merge, but shows that leader leading in its epoch
   * (P-PAIR-10).
   */
  summaryHeard(leader: ParticipantId, e: Epoch): void {
    this.shownLeading(leader, e);
  }

  /**
   * The live leaders that this leader hears, smallest identifier first
   * (P-PAIR-10): each device other than itself, not away, gone or leaving,
   * that a member's message, its own or naming it, showed leading within
   * SILENCE_TIMEOUT while a message of its own arrived within
   * SILENCE_TIMEOUT, never if none ever did, or that a GroupSeen named within
   * SILENCE_TIMEOUT + HEARTBEAT_INTERVAL; never one whose last Heartbeat
   * names another leader in an epoch not below the latest in which it was
   * shown leading, nor the leader of a summary in its records of a merge.
   */
  liveLeaders(): ParticipantId[] {
    const replica = this.host.replica();
    if (replica === undefined) return [];
    const election = this.parts.election;
    const now = this.clock.now();
    const within = (at: number | undefined, span: number) => at !== undefined && now - at < span;
    return [...this.ledIn.entries()]
      .filter(([id, e]) => {
        if (id.equals(replica.self) || this.followsSince(id, e)) return false;
        if (this.parts.kept.merged(id, e)) return false;
        const shown =
          within(this.shownAt.get(id), SILENCE_TIMEOUT) &&
          election.canLead(id) &&
          this.mesh.heardRecently(id);
        const seen =
          within(this.seenAt.get(id), SILENCE_TIMEOUT + HEARTBEAT_INTERVAL) && election.mayLead(id);
        return shown || seen;
      })
      .map(([id]) => id)
      .toSorted((one, other) => one.compare(other));
  }

  clearSeen(): void {
    if (this.seen !== undefined) this.clock.cancelTimer(this.seen.timer);
    this.seen = undefined;
  }

  ownGroup(replica: Replica): ParticipantId[] {
    const election = this.parts.election;
    if (!election.isLeader(replica.self)) return [replica.self];
    return replica.session.members.flatMap(({ id, status }) => {
      if (id.equals(replica.self)) return [id];
      const leader = this.beats.get(id)?.leader;
      const another =
        leader !== undefined && !leader.equals(replica.self) && election.canLead(leader);
      return status === 'connected' && this.mesh.isHeard(id) && !another ? [id] : [];
    });
  }

  viewOf(replica: Replica): ParticipantId[] {
    const { leader, epoch } = replica.session;
    return replica.session.members.flatMap(({ id }) => {
      const beat = this.beats.get(id);
      const follows =
        beat !== undefined &&
        beat.leader.equals(leader) &&
        beat.e.number === epoch.number &&
        this.mesh.isHeard(id);
      return id.equals(leader) || id.equals(replica.self) || follows ? [id] : [];
    });
  }

  namesAsPartner(leader: ParticipantId): boolean {
    const merging = this.beats.get(leader)?.merging;
    const self = this.host.replica()?.self;
    return merging !== undefined && self !== undefined && merging.equals(self);
  }

  namesOtherPartner(leader: ParticipantId): boolean {
    const merging = this.beats.get(leader)?.merging;
    const self = this.host.replica()?.self;
    return (
      merging !== undefined &&
      self !== undefined &&
      !merging.equals(self) &&
      this.mesh.isHeard(leader)
    );
  }

  namedAsLeader(leader: ParticipantId): boolean {
    const election = this.parts.election;
    return [...this.beats.entries()].some(
      ([member, beat]) =>
        beat.leader.equals(leader) && election.isMember(member) && this.mesh.heardRecently(member),
    );
  }

  namesAsLeader(member: ParticipantId, leader: ParticipantId): boolean {
    return this.beats.get(member)?.leader.equals(leader) === true;
  }

  lastEpochOf(member: ParticipantId): Epoch | undefined {
    return this.beats.get(member)?.e;
  }

  /** A message shows that device leading epoch e: the latest such epoch is kept (F5). */
  private shownLeading(leader: ParticipantId, e: Epoch): void {
    this.ledAtLeast(leader, e);
    this.shownAt.set(leader, this.clock.now());
  }

  /** The latest epoch in which that device was shown leading is at least e. */
  private ledAtLeast(leader: ParticipantId, e: Epoch): void {
    const known = this.ledIn.get(leader);
    if (known === undefined || known.isOlderThan(e)) this.ledIn.set(leader, e);
  }

  /**
   * Whether that device's last Heartbeat names another leader in an epoch
   * not below e: it does not lead in e, or no longer (F5).
   */
  private followsSince(device: ParticipantId, e: Epoch): boolean {
    const beat = this.beats.get(device);
    return beat !== undefined && !beat.leader.equals(device) && beat.e.number >= e.number;
  }

  /**
   * As a leader with no merge under way, it starts step 1 only when its
   * identifier is smaller than that of every live leader that it hears, and
   * then with the smallest of them, once that leader's last Heartbeat names
   * no other partner; otherwise it waits for a summary that names it
   * (P-PAIR-11, P-PAIR-06).
   */
  private meetAsLeader(): void {
    const replica = this.host.replica();
    if (replica === undefined || this.parts.merges.merging()) return;
    const [partner] = this.liveLeaders();
    if (partner === undefined || replica.self.compare(partner) >= 0) return;
    const merging = this.beats.get(partner)?.merging;
    if (merging !== undefined && !merging.equals(replica.self)) return;
    const followers = this.ownGroup(replica);
    const own = replica.session.summary(followers, partner);
    this.parts.merges.start(own, partner);
  }

  /**
   * As a follower with no merge under way, it tells its leader that two
   * groups meet, GroupSeen naming the other leader and its epoch, and again
   * SILENCE_TIMEOUT later while it still hears that group and no merge has
   * started, each naming the latest epoch in which a message showed it
   * leading; never for a device whose last Heartbeat names another leader
   * in an epoch not below that one (F5).
   */
  private tellLeader(other: ParticipantId, shown: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined || this.parts.merges.merging()) return;
    const e = this.ledIn.get(other) ?? shown;
    if (this.seen?.leader.equals(other) === true || this.followsSince(other, e)) return;
    this.clearSeen();
    this.mesh.sendTo(replica.session.leader, { t: 'GroupSeen', body: { leader: other, epoch: e } });
    const timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.seen = undefined;
      const now = this.host.replica();
      if (now === undefined || this.parts.merges.merging() || this.parts.election.leads()) return;
      if (other.equals(now.session.leader) || !this.parts.election.canLead(other)) return;
      this.tellLeader(other, e);
    });
    this.seen = { leader: other, timer };
  }
}
