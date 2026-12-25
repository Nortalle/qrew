import type { Entry } from '../domain/entry.ts';
import type { Epoch } from '../domain/epoch.ts';
import type { GroupSummary } from '../domain/group-summary.ts';
import { isAmong, type ParticipantId } from '../domain/participant-id.ts';
import type { Clock } from '../ports/clock.ts';
import type { LinkId } from '../ports/transport.ts';
import type {
  EntriesBody,
  EpochStartedBody,
  GroupSeenBody,
  HeartbeatBody,
  JoinRequestBody,
  LastEntryBody,
  Snapshot,
} from '../protocol/messages.ts';
import type { ActionPipeline } from './action-pipeline.ts';
import { CatchUp } from './leadership/catch-up.ts';
import { Election } from './leadership/election.ts';
import { GroupMeeting } from './leadership/group-meeting.ts';
import { KeptBranch } from './leadership/kept-branch.ts';
import { MergeCoordinator } from './leadership/merge-coordinator.ts';
import type { LeadershipHost, LeadershipParts, LeadershipPorts } from './leadership/parts.ts';
import type { MeshRunner } from './mesh-runner.ts';

export type { LeadershipHost } from './leadership/parts.ts';

/** The five parts, each given this record to reach the others; none calls another while it is built. */
class Parts implements LeadershipParts {
  readonly election: Election;
  readonly catchUp: CatchUp;
  readonly meeting: GroupMeeting;
  readonly merges: MergeCoordinator;
  readonly kept: KeptBranch;

  constructor(ports: LeadershipPorts) {
    this.election = new Election(ports, this);
    this.catchUp = new CatchUp(ports, this);
    this.meeting = new GroupMeeting(ports, this);
    this.merges = new MergeCoordinator(ports, this);
    this.kept = new KeptBranch(ports, this);
  }
}

/**
 * Elections, epochs, catching up and merges (message protocol, Epochs and
 * leaders, Catching up, Two groups meet, Linking groups again), behind one
 * facade over five parts: the election, the catching up, the meeting of two
 * groups, the merge and the kept branch. An operation that concerns one
 * part goes to it; one that concerns several calls them in one written
 * order (SC-19 to SC-29, DR-07).
 */
export class LeadershipRunner {
  private readonly election: Election;
  private readonly catchUp: CatchUp;
  private readonly meeting: GroupMeeting;
  private readonly merges: MergeCoordinator;
  private readonly kept: KeptBranch;
  private readonly mesh: MeshRunner;
  private readonly host: LeadershipHost;

  constructor(mesh: MeshRunner, pipeline: ActionPipeline, clock: Clock, host: LeadershipHost) {
    const parts = new Parts({ mesh, pipeline, clock, host });
    this.election = parts.election;
    this.catchUp = parts.catchUp;
    this.meeting = parts.meeting;
    this.merges = parts.merges;
    this.kept = parts.kept;
    this.mesh = mesh;
    this.host = host;
  }

  /** This device leads an epoch and has not caught up yet: it numbers nothing (Catching up). */
  catchingUp(): boolean {
    return this.election.catchingUp();
  }

  /**
   * Nothing arrived from the member for SILENCE_TIMEOUT: if it is the kept
   * leader of a merge decided against this device's branch, the merge is
   * abandoned; then a follower that never followed the merge's EpochStarted
   * and still hears its own leader keeps following it, and any other device
   * leads an epoch of its own, naming the members whose latest Heartbeat
   * names it (step 4). Otherwise the election hears of it (SC-19, SC-22).
   */
  silenceOf(member: ParticipantId): void {
    const replica = this.host.replica();
    if (replica !== undefined && this.merges.awaitsMergeFrom(member)) {
      // The kept leader vanished before the merge's outcome: the merge is abandoned first, then
      // it leads an epoch of its own, never an election across branches (step 4).
      const { leader } = replica.session;
      const stays =
        this.election.follows(leader) && !leader.equals(member) && this.mesh.isHeard(leader);
      this.merges.abandon(true);
      if (!stays) this.election.lead(replica, true);
      return;
    }
    this.election.silenceOf(member);
  }

  /** The member's page is hidden: if it is the leader, an election starts at once (DR-07). */
  awayOf(member: ParticipantId): void {
    this.election.awayOf(member);
  }

  /** The member sent Leave (SC-19, SC-29). */
  leaveOf(member: ParticipantId): void {
    this.election.leaveOf(member);
  }

  /**
   * This device leaves (SC-29): every part forgets, its timers cancelled,
   * so that no ELECTION_WAIT or ENTRIES_WAIT fires afterwards; a session
   * joined next starts from the first epoch.
   */
  forget(): void {
    this.election.forget();
    this.merges.forget();
    this.kept.forget();
    this.catchUp.forget();
    this.meeting.forget();
  }

  /** The member's page is visible again: if it is the leader, heard, an election under way ends (DR-07). */
  backOf(member: ParticipantId): void {
    this.election.backOf(member);
  }

  /**
   * A Heartbeat, in this order: the catching up and the kept branch hear its
   * last entry, the meeting keeps it; then, on a leader, from the partner of
   * its undecided merge, evidence or an unpairing (step 1, pairs). From the
   * leader it follows: one that names another leader, in a newer epoch,
   * starts its election as if that leader were gone; one that names
   * itself in an epoch above this device's, where the rule of a leader
   * that resumed applies, goes to it (P-RESUME-04); otherwise it ends an
   * election under way, if that leader is not away (DR-07), then the
   * merge hears it (step 4). From any other member: on its leader, a member
   * listed disconnected that names it in its epoch is readmitted
   * (P-NEVERLEFT-02); a leader other than its own that is alive means that
   * two groups meet.
   */
  heartbeat(sender: ParticipantId, body: HeartbeatBody, e: Epoch): void {
    const { leader, lastEntryEpoch, merging } = body;
    this.catchUp.heardFrom(sender, lastEntryEpoch);
    this.kept.heardFrom(sender, lastEntryEpoch);
    this.meeting.heard(sender, { leader, merging, e });
    const replica = this.host.replica();
    if (replica === undefined || replica.self.equals(sender)) return;
    this.merges.partnerBeat(sender, merging, replica.self);
    if (!this.election.isLeader(sender)) {
      this.election.memberBeat(sender, leader, e);
      this.meeting.meets(sender, leader, e);
      return;
    }
    const above = replica.session.epoch.isOlderThan(e);
    if (!leader.equals(sender) && above) {
      this.election.leaderGone(sender);
    } else if (leader.equals(sender) && above && this.merges.resumedLeaderApplies()) {
      this.election.leaderAbove(sender, e);
    } else if (leader.equals(sender)) {
      this.election.backOf(sender);
      this.merges.leaderBeat(e, merging);
    }
  }

  /** This device's page is visible again (DR-07). */
  visible(): void {
    this.election.visible();
  }

  /**
   * A new leader started its epoch. The merge under way and whether its
   * sender is the awaited kept leader are read once, then:
   * 1. the election raises the known epoch, whatever follows;
   * 2. the merge: a device named in refused may leave the session, and a
   *    device decided against its own branch lets no EpochStarted go on but
   *    its kept leader's and its own leader's, at which it abandons first;
   * 3. the meeting: from another leader, one that does not name it, or one
   *    with the epoch number of the leader it follows, two groups meet;
   *    from its own leader, one above its epoch that does not name it is
   *    the rule of a leader that resumed (P-RESUME-04);
   * 4. the election follows it or keeps it aside;
   * 5. the merge, if it followed: a part that ends at that EpochStarted ends
   *    (Linking groups again, step 4).
   */
  epochStarted(sender: ParticipantId, body: EpochStartedBody, e: Epoch): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    this.election.raiseEpoch(e);
    const merge = this.merges.current();
    const awaited = this.merges.awaitsMergeFrom(sender);
    if (isAmong(body.refused, replica.self)) {
      this.merges.refusedIn(merge, awaited, e);
      return;
    }
    const found = replica.session;
    const { leader, epoch } = found;
    if (!this.merges.letsFollow(merge, awaited, { sender, e }, found)) return;
    const named = isAmong(body.members, replica.self);
    const ownLeader = leader.equals(sender);
    if (!ownLeader && !awaited && (!named || epoch.number === e.number)) {
      this.meeting.meets(sender, sender, e);
      return;
    }
    if (!named) {
      // From its own leader above its epoch only, which the election checks (P-RESUME-04).
      this.election.leaderAbove(sender, e);
      return;
    }
    if (this.election.epochNaming(found, { sender, body, e }, awaited || ownLeader)) {
      this.merges.followed(merge, ownLeader && !leader.equals(replica.self));
    }
  }

  /** An Entry from a leader of a newer epoch that it does not follow yet. */
  newerEntry(sender: ParticipantId, entry: Entry, e: Epoch): void {
    this.election.newerEntry(sender, entry, e);
  }

  /** A member named in this device's epoch acknowledged it (Catching up). */
  epochAck(sender: ParticipantId, body: LastEntryBody): void {
    this.catchUp.epochAck(sender, body);
  }

  /** As a source, it answers a new leader (Catching up). */
  entriesRequest(sender: ParticipantId, body: LastEntryBody): void {
    this.catchUp.entriesRequest(sender, body);
  }

  /** Its source's Snapshot, while it catches up (DR-03, SC-28). */
  snapshot(sender: ParticipantId, body: Snapshot, e: Epoch): void {
    this.catchUp.snapshot(sender, body, e);
  }

  /** A page from its source (Catching up). */
  entries(sender: ParticipantId, body: EntriesBody, e: Epoch): void {
    this.catchUp.entries(sender, body, e);
  }

  /** The route to the member changed (Catching up). */
  routeChanged(member: ParticipantId): void {
    this.catchUp.routeChanged(member);
  }

  /** A member that comes back starts its merge (Linking groups again, step 1). */
  returning(): GroupSummary | undefined {
    return this.merges.returning();
  }

  /** On the leader, a returning participant's JoinRequest (Linking groups again, steps 1 and 4). */
  joinRequest(link: LinkId, body: JoinRequestBody): void {
    this.merges.joinRequest(link, body);
  }

  /** A GroupSummary from a member (step 1, pairs). */
  groupSummary(sender: ParticipantId, summary: GroupSummary): void {
    this.merges.groupSummary(sender, summary);
  }

  /** On the leader, a follower's GroupSeen (Two groups meet). */
  groupSeen(sender: ParticipantId, body: GroupSeenBody): void {
    this.meeting.groupSeen(sender, body);
  }

  /** The partner that this device's Heartbeat names in merging (step 1, pairs). */
  partnerShown(): ParticipantId | undefined {
    return this.merges.partnerShown();
  }

  /** This device starts a new QR handshake (Linking groups again, step 4, A new QR handshake). */
  newHandshake(): void {
    this.merges.newHandshake();
  }

  /** The session resumes from the saved record after a page reload (SC-25). */
  resume(): void {
    this.election.resume();
  }

  /**
   * The leader it follows shows it leading epoch e, above this device's, in
   * its JoinRequest's group (P-RESUME-04).
   */
  leaderAbove(leader: ParticipantId, e: Epoch): void {
    this.election.leaderAbove(leader, e);
  }

  /** Whether the rule of a leader that resumed applies to this follower (P-RESUME-04). */
  resumedLeaderApplies(): boolean {
    return this.merges.resumedLeaderApplies();
  }

  /** Whether this follower asks its leader for the merge's EpochStarted again (P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03). */
  asksEpochStartedAgain(): boolean {
    return this.merges.asksEpochStartedAgain();
  }

  /** Whether the leadership of the member has ended for this device's election (P-ELECT-04, P-RESUME-04). */
  ended(member: ParticipantId): boolean {
    return this.election.ended(member);
  }

  /** Whether a merge is under way on this device. */
  merging(): boolean {
    return this.merges.merging();
  }

  /** Whether this device waits for its merge Snapshot from this kept leader (step 4). */
  awaitsMergeFrom(sender: ParticipantId): boolean {
    return this.merges.awaitsMergeFrom(sender);
  }

  /** The kept leader's Snapshot in the merge's epoch (Linking groups again, steps 4 and 5). */
  mergeSnapshot(sender: ParticipantId, body: Snapshot, e: Epoch): void {
    this.merges.mergeSnapshot(sender, body, e);
  }

  /** On the leader, a ResyncRequest from a participant of a merge's other group (step 4). Whether it answered. */
  resyncRequest(sender: ParticipantId, e: Epoch): boolean {
    return this.kept.resyncRequest(sender, e);
  }
}
