import type { Epoch } from '../../domain/epoch.ts';
import { type ParticipantId, ParticipantMap } from '../../domain/participant-id.ts';
import type { Replica } from '../../domain/replica.ts';
import type { Clock, TimerId } from '../../ports/clock.ts';
import type { GroupSeenBody } from '../../protocol/messages.ts';
import { SILENCE_TIMEOUT } from '../../protocol/constants.ts';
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

  /** This device leaves (SC-29): it keeps no Heartbeat and tells its leader nothing more. */
  forget(): void {
    this.beats.clear();
    this.ledIn.clear();
    this.clearSeen();
  }

  /**
   * On the leader, a follower's GroupSeen: with no merge under way, as if
   * it had heard that leader itself, even while it catches up. Dropped when
   * it names this leader, during another merge, when it names the leader
   * and epoch of a summary in its records of a merge, or when the named
   * device no longer leads in that epoch, its last Heartbeat naming
   * another leader in an epoch not below (F5); a device that does not lead
   * drops it (Two groups meet).
   */
  groupSeen(sender: ParticipantId, { leader, epoch }: GroupSeenBody): void {
    const replica = this.host.replica();
    const election = this.parts.election;
    if (replica === undefined || !election.leads() || !election.isMember(sender)) return;
    if (leader.equals(replica.self) || this.parts.merges.merging()) return;
    if (this.parts.kept.merged(leader, epoch) || this.followsSince(leader, epoch)) return;
    this.meetAsLeader(leader);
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
    if (election.leads()) {
      if (!this.parts.kept.merged(other, e)) this.meetAsLeader(other);
    } else this.tellLeader(other, e);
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

  namesAsLeader(member: ParticipantId, leader: ParticipantId): boolean {
    return this.beats.get(member)?.leader.equals(leader) === true;
  }

  lastEpochOf(member: ParticipantId): Epoch | undefined {
    return this.beats.get(member)?.e;
  }

  /** A message shows that device leading epoch e: the latest such epoch is kept (F5). */
  private shownLeading(leader: ParticipantId, e: Epoch): void {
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
   * As a leader with no merge under way, it starts step 1 with that leader
   * when the other has a larger identifier and its last Heartbeat names no
   * other partner; otherwise it waits for that leader's summary (pairs).
   */
  private meetAsLeader(other: ParticipantId): void {
    const replica = this.host.replica();
    if (replica === undefined || this.parts.merges.merging()) return;
    if (replica.self.compare(other) >= 0 || this.namesOtherPartner(other)) return;
    const followers = this.ownGroup(replica);
    const own = replica.session.summary(followers, other);
    this.parts.merges.start(own, other);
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
