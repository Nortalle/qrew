import { Branches } from '../../domain/branches.ts';
import type { Epoch } from '../../domain/epoch.ts';
import { type GroupSummary, lists } from '../../domain/group-summary.ts';
import { type ParticipantId, ParticipantMap } from '../../domain/participant-id.ts';
import { Session } from '../../domain/session.ts';
import type { Clock, TimerId } from '../../ports/clock.ts';
import type { LinkId } from '../../ports/transport.ts';
import type { JoinRequestBody, Snapshot } from '../../protocol/messages.ts';
import { HEARTBEAT_INTERVAL, JOIN_RETRY, SILENCE_TIMEOUT } from '../../protocol/constants.ts';
import { type ActionPipeline, forkPointOf } from '../action-pipeline.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { Keeping } from './kept-branch.ts';
import type { LeadershipHost, MergeCoordinatorLinks, LeadershipPorts } from './parts.ts';

/** A returning member's JoinRequest and the link it came by, kept aside or answered as a merge's returner. */
export interface RejoinAside {
  readonly link: LinkId;
  readonly body: JoinRequestBody;
}

/**
 * A merge under way on this device, one at a time (message protocol,
 * Linking groups again): the latest summary of each leader; the partner,
 * the other leader of the pair, which its own leader's summary names in
 * `to`; on the leader that a returning participant's JoinRequest reached,
 * that request and the link it came by; on a returner that still follows a
 * leader, its view of that group, which pairs with nothing; on a member
 * that comes back, the summary that its JoinRequest carries; its phase; and
 * its timer: before the decision, the one that drops the merge without
 * evidence of the partner (step 1), after a decision against its own
 * group, JOIN_RETRY, after which it asks for its merge Snapshot (step 4),
 * the first once its kept leader showed its decision, else
 * HEARTBEAT_INTERVAL more before it abandons (P-VANISH-11).
 */
export interface Merge {
  summaries: GroupSummary[];
  partner?: ParticipantId;
  readonly returner?: RejoinAside;
  readonly view?: GroupSummary;
  /** On a member that comes back, the summary that its JoinRequest carries, the same for a repeat. */
  readonly returned?: GroupSummary;
  phase: MergePhase;
  timer?: TimerId;
}

/**
 * Where a merge is on this device (state-tobe-merge-phase): undecided, as
 * a leader that awaits its partner's summary (leaderAwaits), as a member
 * that comes back with no partner yet (returnerAwaits), or as a follower's
 * part of its own leader's merge (followerPart); decided for its own
 * branch, which it leads and catches up for (keeping), or which its own
 * leader leads, its part ending at that leader's EpochStarted, or as an
 * undecided part at its Heartbeat that shows it dropped the merge, or
 * replaced by its summary naming another leader (keptByOwnLeader,
 * P-KEPTFOLLOWER-04, P-KEPTFOLLOWER-05); decided against its own branch,
 * it follows the kept leader and awaits its merge Snapshot
 * (awaitsSnapshot), or, in both summaries, awaits none (inBoth); above is
 * the higher of the two summaries' epochs. In an undecided merge, the
 * partner is unset exactly in returnerAwaits.
 */
type MergePhase =
  | { readonly kind: 'leaderAwaits' }
  | { readonly kind: 'returnerAwaits' }
  | { readonly kind: 'followerPart' }
  | { readonly kind: 'keeping'; readonly keeping: Keeping }
  | { readonly kind: 'keptByOwnLeader' }
  | { readonly kind: 'awaitsSnapshot'; readonly keptLeader: ParticipantId; readonly above: Epoch }
  | { readonly kind: 'inBoth'; readonly keptLeader: ParticipantId; readonly above: Epoch };

const LEADER_AWAITS: MergePhase = { kind: 'leaderAwaits' };
const RETURNER_AWAITS: MergePhase = { kind: 'returnerAwaits' };
const FOLLOWER_PART: MergePhase = { kind: 'followerPart' };

/** Decided against its own branch or in both summaries: the kept leader that it follows, and the higher epoch. */
function decidedFor(
  merge: Merge | undefined,
): { keptLeader: ParticipantId; above: Epoch } | undefined {
  const phase = merge?.phase;
  return phase?.kind === 'awaitsSnapshot' || phase?.kind === 'inBoth' ? phase : undefined;
}

/**
 * Linking groups again (message protocol, steps 1 to 5): the summaries that
 * pair, the decision that every device takes the same way, a returner's
 * JoinRequest, and each device's part until the merge's outcome, its drop
 * or its abandon.
 */
export class MergeCoordinator {
  /** The merge under way, one at a time (Linking groups again). */
  private merge: Merge | undefined;
  /** The returning participants' JoinRequests that reached it while it caught up, in their order. */
  private rejoinsAside: RejoinAside[] = [];
  /**
   * As a follower with no merge under way, other leaders' summaries, the
   * latest of each leader, each kept aside for SILENCE_TIMEOUT (P-MEET-03,
   * P-MEET-07).
   */
  private readonly summariesAside = new ParticipantMap<{
    readonly summary: GroupSummary;
    readonly timer: TimerId;
  }>();
  /**
   * JOIN_RETRY from the leader's Heartbeat that ended this follower's part
   * of a merge that kept that leader's branch: the rule of a leader that
   * resumed does not apply meanwhile (P-KEPTFOLLOWER-03).
   */
  private keptPartEnded: TimerId | undefined;
  private readonly mesh: MeshRunner;
  private readonly pipeline: ActionPipeline;
  private readonly clock: Clock;
  private readonly host: LeadershipHost;

  constructor(
    { mesh, pipeline, clock, host }: LeadershipPorts,
    private readonly parts: MergeCoordinatorLinks,
  ) {
    this.mesh = mesh;
    this.pipeline = pipeline;
    this.clock = clock;
    this.host = host;
  }

  /** The merge under way, which the facade reads once and passes back to the steps of one operation. */
  current(): Merge | undefined {
    return this.merge;
  }

  /** Whether a merge is under way on this device. */
  merging(): boolean {
    return this.merge !== undefined;
  }

  /**
   * Whether the rule of a leader that resumed applies to this follower:
   * no merge under way, a returner's own view of its leader's group aside,
   * which pairs with nothing, and no part ended at its leader's Heartbeat
   * within JOIN_RETRY (P-RESUME-03, P-RESUME-04, P-KEPTFOLLOWER-03).
   */
  resumedLeaderApplies(): boolean {
    const merge = this.merge;
    return (
      this.keptPartEnded === undefined &&
      (merge === undefined || (merge.view !== undefined && merge.partner === undefined))
    );
  }

  /**
   * Whether this follower asks its leader for the merge's EpochStarted
   * again: within JOIN_RETRY of the leader's Heartbeat that ended its part
   * of a merge that kept that leader's branch (P-KEPTFOLLOWER-01,
   * P-KEPTFOLLOWER-03).
   */
  asksEpochStartedAgain(): boolean {
    return this.keptPartEnded !== undefined;
  }

  /** Whether this device waits for its merge Snapshot from this kept leader (step 4). */
  awaitsMergeFrom(sender: ParticipantId): boolean {
    return decidedFor(this.merge)?.keptLeader.equals(sender) === true;
  }

  /** Whether the merge was decided against this device's own branch, its merge Snapshot awaited (step 4). */
  awaitsSnapshot(): boolean {
    return this.merge?.phase.kind === 'awaitsSnapshot';
  }

  /** As the kept leader that catches up from its own group first, its merge (step 4). */
  keeping(): Keeping | undefined {
    return this.merge?.phase.kind === 'keeping' ? this.merge.phase.keeping : undefined;
  }

  /** On the leader that a returner's JoinRequest reached, the link it came by. */
  returnerLink(): LinkId | undefined {
    return this.merge?.returner?.link;
  }

  /**
   * The partner that this device's Heartbeat names in merging: as a leader
   * with a merge under way, until it ends or is dropped, the decision and
   * its catching up as kept leader included (step 1, pairs).
   */
  partnerShown(): ParticipantId | undefined {
    return this.parts.election.leads() ? this.merge?.partner : undefined;
  }

  /**
   * A member that comes back starts its merge: as a leader, the summary of
   * its group, a group of one when it hears no other member; as a follower,
   * its view of its leader's group, which pairs with nothing; the same one
   * again for a repeat, until the merge's outcome or its drop (Linking
   * groups again, step 1). As a kept leader whose merge is still under way,
   * none: its JoinRequest waits for the end of that merge (P-KEPTLEADER-08);
   * nor, decided against its own branch or in both summaries, in a merge
   * that is not its own return, until that merge ends: its merge Snapshot,
   * its kept leader's EpochStarted, or the abandon (P-SUMMARY-16). Any
   * other merge, undecided or decided for its own leader's branch, the
   * return replaces (P-SUMMARY-15).
   */
  returning(): GroupSummary | undefined {
    const replica = this.host.replica();
    if (replica === undefined || this.keeping() !== undefined) return undefined;
    const mine = this.merge?.returned;
    if (mine !== undefined) return mine;
    if (decidedFor(this.merge) !== undefined) return undefined;
    const leads = this.parts.election.leads();
    const followers = leads
      ? this.parts.meeting.ownGroup(replica)
      : this.parts.meeting.viewOf(replica);
    const summary = replica.session.summary(followers);
    this.endMerge();
    const merge: Merge = {
      phase: RETURNER_AWAITS,
      summaries: [summary],
      returned: summary,
      ...(leads ? {} : { view: summary }),
    };
    this.merge = merge;
    this.armEvidence(merge);
    return summary;
  }

  /**
   * As a leader with no merge under way, it starts step 1 with the other
   * leader: its own summary, which names that leader, to everyone (pairs).
   */
  start(own: GroupSummary, partner: ParticipantId): void {
    const merge: Merge = { summaries: [own], partner, phase: LEADER_AWAITS };
    this.merge = merge;
    this.armEvidence(merge);
    this.mesh.broadcast({ t: 'GroupSummary', body: own });
  }

  /**
   * On the leader, a returning participant's JoinRequest, which carries the
   * summary of its group. One whose group names this leader in its own
   * epoch comes from a participant that still follows it: it gets this
   * leader's summary alone, and no merge starts. While the kept leader of a
   * merge catches up, one from the other summary is dropped and another
   * refused with busy; while it catches up after an election, kept aside;
   * during another merge, refused with busy, the merge's returner answered
   * with its summary again. The kept branch's records answer a member
   * refused over the maximum and a repeat of a merge; any other starts a
   * new merge: with the returner when it leads its group, a pair at once;
   * with the leader that its view names otherwise (Linking groups again,
   * steps 1 and 4).
   */
  joinRequest(link: LinkId, body: JoinRequestBody): void {
    const replica = this.host.replica();
    const { group, participant } = body;
    if (replica === undefined || group === undefined) return;
    const { session, self } = replica;
    // A follower of its saved epoch read its code: it ends this leadership at its messages (P-RESUME-03).
    if (group.leader.equals(self) && group.epoch.isOlderThan(session.epoch)) return;
    if (group.leader.equals(self) && group.epoch.number === session.epoch.number) {
      this.mesh.send(
        link,
        { t: 'GroupSummary', body: session.summary(this.parts.meeting.ownGroup(replica)) },
        participant,
      );
      return;
    }
    const merge = this.merge;
    const keeping = this.keeping();
    if (keeping !== undefined) {
      if (!lists(keeping.other, participant)) {
        this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'busy' } }, participant);
      }
      return;
    }
    if (this.parts.election.catchingUp()) {
      this.rejoinsAside.push({ link, body });
      return;
    }
    if (merge !== undefined) {
      if (merge.returner?.body.participant.equals(participant) === true) {
        const own = merge.summaries[0];
        if (own !== undefined) this.mesh.send(link, { t: 'GroupSummary', body: own }, participant);
      } else {
        this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'busy' } }, participant);
      }
      return;
    }
    if (this.parts.kept.answersRepeat(link, participant, group, session)) return;
    const followers = this.parts.meeting.ownGroup(replica).filter((id) => !id.equals(participant));
    if (!group.leader.equals(participant)) {
      // Its view of another leader's group pairs with nothing: that leader answers this summary.
      if (this.parts.meeting.namesOtherPartner(group.leader)) return;
      const own = session.summary(followers, group.leader);
      const started: Merge = {
        phase: LEADER_AWAITS,
        summaries: [own],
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
      phase: LEADER_AWAITS,
      summaries: [own, group],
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

  /** The returners' JoinRequests kept aside while it caught up are answered, in their order. */
  replayAside(): void {
    const aside = this.rejoinsAside;
    this.rejoinsAside = [];
    for (const { link, body } of aside) this.joinRequest(link, body);
  }

  /**
   * A GroupSummary. With no merge under way, only a member's makes two groups
   * meet, but for the two of a sender that is no member (P-MEET-06): on a
   * leader, one naming it from a leader that a member's Heartbeat names
   * (P-PAIR-12); on a follower, one naming its own leader, kept aside, a
   * later one of that leader naming another taking it out (P-MEET-07). On a
   * leader: with no merge under way, one that names it in `to` starts the
   * merge, its sender's leader the partner, and any other shows its leader
   * leading (P-PAIR-10); during a merge, its partner's summary naming it is
   * evidence and makes the pair, naming another partner unpairs it, and a
   * third leader's is dropped. On a follower: its own leader's summary starts
   * or replaces its part of the merge, one with no `to` answering its return
   * as a participant that still follows that leader, nothing to merge;
   * another leader's, the latest of each leader, is kept aside for
   * SILENCE_TIMEOUT with no merge under way, its leader told with GroupSeen
   * when the sender is a member. With a pair, every device decides (step 1,
   * pairs).
   */
  groupSummary(sender: ParticipantId, summary: GroupSummary): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { self, session } = replica;
    const merge = this.merge;
    if (summary.leader.equals(self)) {
      const answered =
        merge?.returned !== undefined &&
        merge.view === undefined &&
        merge.phase.kind === 'returnerAwaits' &&
        summary.to === undefined &&
        summary.epoch.number === session.epoch.number &&
        !sender.equals(self) &&
        this.parts.election.isMember(sender) &&
        summary.members.some(({ participant }) => participant.equals(sender));
      if (answered) {
        // It read the code of a participant that follows it: nothing to merge (P-SUMMARY-14).
        this.endMerge();
        this.host.merged(false);
      }
      return;
    }
    // With no merge under way, only a member makes two groups meet, but for a summary naming this
    // leader from a leader that a member names (P-MEET-06, P-PAIR-12); a returner's merge hears any
    // leader. A follower keeps a summary from a sender that is no member aside, the latest of each
    // leader, with no GroupSeen: one that does not name its own leader never pairs, and replaces
    // the one kept, as P-MEET-07 takes it out.
    const outsider = merge === undefined && !this.parts.election.isMember(sender);
    if (outsider && this.parts.election.leads()) {
      if (summary.to?.equals(self) !== true || !this.parts.meeting.namedAsLeader(sender)) return;
    }
    if (this.parts.election.leads()) {
      if (merge === undefined) {
        if (summary.to?.equals(self) !== true) {
          this.parts.meeting.summaryHeard(summary.leader, summary.epoch);
          return;
        }
        // A merge that it kept paired another summary of that leader in that epoch: that leader decided it on its own pair (P-PAIR-13).
        if (this.parts.kept.mergedOtherwise(summary)) return;
        const followers = this.parts.meeting.ownGroup(replica);
        const own = session.summary(followers, summary.leader);
        const started: Merge = {
          summaries: [own, summary],
          partner: summary.leader,
          phase: LEADER_AWAITS,
        };
        this.merge = started;
        this.armEvidence(started);
        this.mesh.broadcast({ t: 'GroupSummary', body: own });
        this.decide();
        return;
      }
      if (!this.undecided(merge)) return;
      if (merge.partner === undefined && summary.to?.equals(self) === true) {
        // A returner leading its group: the leader whose code it read answers.
        merge.partner = summary.leader;
        merge.phase = LEADER_AWAITS;
      }
      if (merge.partner?.equals(summary.leader) !== true) return;
      if (summary.to?.equals(self) !== true) {
        this.endMerge();
        return;
      }
      this.armEvidence(merge);
      this.keepLatest(merge, summary);
      this.decide();
      return;
    }
    const ownLeader = summary.leader.equals(session.leader);
    if (ownLeader && session.epoch.isOlderThan(summary.epoch) && this.resumedLeaderApplies()) {
      // Its leader leads an epoch above its own: the rule of a leader that resumed (P-RESUME-04).
      this.parts.election.leaderAbove(sender, summary.epoch);
      return;
    }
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
      // From a sender that is no member, meets sends no GroupSeen: its leader received the same summary (P-MEET-07).
      this.parts.meeting.meets(sender, summary.leader, summary.epoch);
      return;
    }
    if (merge !== undefined && ownLeader && this.droppedFor(merge, summary)) {
      // Its leader dropped the merge before deciding it, for another: the new part replaces it (P-KEPTFOLLOWER-05).
      this.endMerge();
      this.groupSummary(sender, summary);
      return;
    }
    const part: Merge = merge ?? { summaries: [], phase: FOLLOWER_PART };
    if (!this.undecided(part)) return;
    this.merge = part;
    this.keepLatest(part, summary);
    if (ownLeader) {
      part.partner = summary.to;
      part.phase = FOLLOWER_PART;
      const aside = this.summariesAside.get(summary.to ?? self);
      if (aside !== undefined) this.keepLatest(part, aside.summary);
      this.clearAside();
      this.parts.meeting.clearSeen();
      this.armFollower(part);
    }
    this.decide();
  }

  /**
   * On a leader, a Heartbeat from the partner of its undecided merge:
   * naming this leader in merging, evidence that keeps the merge; naming
   * another partner, the leader is unpaired and drops it (step 1, pairs).
   */
  partnerBeat(
    sender: ParticipantId,
    merging: ParticipantId | undefined,
    self: ParticipantId,
  ): void {
    const merge = this.merge;
    if (merge?.partner?.equals(sender) !== true || !this.undecided(merge)) return;
    if (!this.parts.election.leads()) return;
    if (merging?.equals(self) === true) this.armEvidence(merge);
    else if (merging !== undefined) this.endMerge();
  }

  /**
   * A follower's Heartbeat from the leader it follows: with no partner in
   * merging, it ends this follower's undecided merge; above the summaries'
   * epochs, its part of a merge that kept that leader's branch (step 4);
   * not above, with no partner or another than its leader's summary names,
   * a part decided for that leader's branch, which its leader dropped
   * before deciding it, ends as an undecided part does, told nothing
   * (P-KEPTFOLLOWER-04).
   */
  leaderBeat(e: Epoch, merging: ParticipantId | undefined): void {
    const merge = this.merge;
    if (merge === undefined || decidedFor(merge) !== undefined) return;
    if (merge.summaries.every((one) => one.epoch.isOlderThan(e))) {
      // Its leader's EpochStarted lost, a Heartbeat above the summaries' epochs ends its part (step 4).
      this.endMerge();
      this.armKeptPartEnded();
      this.host.merged(false);
    } else if (
      this.undecided(merge) &&
      merge.partner !== undefined &&
      merging === undefined &&
      merge.view === undefined
    ) {
      // Its leader dropped the merge: its part ends undecided (A follower's undecided merge).
      this.endUndecided(merge);
    } else if (
      merge.phase.kind === 'keptByOwnLeader' &&
      !(merge.partner !== undefined && merging?.equals(merge.partner) === true)
    ) {
      // Its leader dropped the merge before deciding it: the decision is forgotten (P-KEPTFOLLOWER-04).
      // The catching-up exclusion stays, as after any such decision: it names the other group only.
      this.endUndecided(merge);
    }
  }

  /**
   * An EpochStarted that names this device in refused: from the kept leader
   * of the merge that it decided, above both summaries' epochs, it leaves
   * the session (step 4).
   */
  refusedIn(merge: Merge | undefined, awaited: boolean, e: Epoch): void {
    if (awaited && decidedFor(merge)?.above.isOlderThan(e) === true) {
      this.endMerge();
      this.host.refusedInMerge();
    }
  }

  /**
   * Decided against its own branch, it follows no EpochStarted but its kept
   * leader's and, while it still follows it, its own leader's in a newer
   * epoch, at which it abandons the merge first (step 4), its session's
   * leader and epoch as the EpochStarted found them. Whether this
   * EpochStarted goes on.
   */
  letsFollow(
    merge: Merge | undefined,
    awaited: boolean,
    { sender, e }: { readonly sender: ParticipantId; readonly e: Epoch },
    { leader, epoch }: Session,
  ): boolean {
    if (merge?.phase.kind !== 'awaitsSnapshot' || awaited) return true;
    if (!leader.equals(sender) || !this.parts.election.follows(sender) || !epoch.isOlderThan(e)) {
      return false;
    }
    this.abandon(true);
    return true;
  }

  /**
   * It followed an EpochStarted: a follower whose own leader's branch a
   * merge kept ends its part at that leader's EpochStarted, even with one
   * summary of the two, and so does a device in both summaries at the kept
   * leader's (step 4). A kept leader still catching up that follows
   * another's abandons its merge, told nothing: no record of it is kept and
   * nothing is numbered for it (P-KEPTLEADER-07).
   */
  followed(merge: Merge | undefined, ownLeader: boolean): void {
    // Called once the device follows another leader: a keeping phase is its own, as a kept leader.
    if (merge?.phase.kind === 'keeping') {
      this.parts.kept.dropKeep(merge.phase.keeping);
      this.endMerge();
      return;
    }
    const ends = ownLeader && decidedFor(merge) === undefined;
    if (merge !== undefined && this.merge === merge && (ends || merge.phase.kind === 'inBoth')) {
      this.endMerge();
      this.host.merged(false);
    }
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
    if (replica === undefined || decidedFor(this.merge) === undefined) return;
    this.abandon(false);
    this.parts.election.lead(replica);
  }

  /**
   * The kept leader's Snapshot in the merge's epoch, the first one being
   * the merge's: adopted at the fork point (Replica.adoptAfterMerge), its
   * kept proposals following it unless its log held an action entry after
   * the fork point; then this device follows the kept leader, and the
   * merge reaches its outcome (Linking groups again, steps 4 and 5). It
   * holds the kept branch: no member of an earlier merge stays excluded as
   * a source (P-CATCH-03).
   */
  mergeSnapshot(sender: ParticipantId, body: Snapshot, e: Epoch): void {
    const replica = this.host.replica();
    const app = this.host.app();
    const above = decidedFor(this.merge)?.above;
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
    this.parts.catchUp.adoptedMerge();
    this.parts.election.raiseEpoch(e);
    this.parts.election.settleFollower();
    this.parts.election.clearHeld();
    this.endMerge();
    this.pipeline.merged();
    this.host.merged(true);
  }

  /**
   * Decided against its own branch, with no merge Snapshot and nothing heard
   * from the kept leader for SILENCE_TIMEOUT: the merge is abandoned, the
   * kept leader and the decision forgotten, the entries kept aside from it
   * dropped, its own log kept; any epoch it starts next is above the
   * merge's, at least two above the higher epoch of the two summaries
   * (Linking groups again, step 4). Told: the host hears of it, which ends
   * the QR handshake screens and says that it could not link again, as
   * when the kept leader vanished (vanished, P-VANISH-10 to P-VANISH-12); an
   * abandon at a new QR handshake is not told.
   */
  abandon(told: boolean): void {
    const above = decidedFor(this.merge)?.above;
    const kept = decidedFor(this.merge)?.keptLeader;
    this.endMerge();
    if (above !== undefined) this.parts.election.raiseEpoch(above.next());
    if (kept !== undefined && this.parts.election.held()?.sender.equals(kept) === true) {
      this.parts.election.clearHeld();
    }
    this.pipeline.mergeAbandoned();
    if (told) this.host.mergeAbandoned();
  }

  /**
   * Decided for the other leader's branch, a Heartbeat of its kept leader
   * that names another leader, in an epoch not below that of the kept
   * leader's summary: the kept leader no longer leads, as if it fell silent
   * (P-VANISH-10). An older Heartbeat, arriving late by another route, is
   * not.
   */
  keptLeaderGone(sender: ParticipantId, leader: ParticipantId, e: Epoch): boolean {
    const merge = this.merge;
    if (!this.awaitsMergeFrom(sender) || leader.equals(sender)) return false;
    const summary = merge?.summaries.find((one) => one.leader.equals(sender));
    return summary !== undefined && !e.isOlderThan(summary.epoch);
  }

  /**
   * Its kept leader vanished before the merge's outcome, fallen silent or
   * gone, or shows the merge undecided at a later JOIN_RETRY (P-VANISH-10 to
   * P-VANISH-12): the merge is abandoned first, then a
   * follower that still follows and hears its own leader, another device
   * than the kept leader, keeps following it, and any other device leads an
   * epoch of its own, never an election across branches (step 4).
   */
  vanished(kept: ParticipantId): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { leader } = replica.session;
    const stays =
      this.parts.election.follows(leader) && !leader.equals(kept) && this.mesh.isHeard(leader);
    this.abandon(true);
    if (!stays) this.parts.election.lead(replica, true);
  }

  /**
   * A follower that no longer follows its leader, by an election or another
   * leader's EpochStarted: its part of a merge, undecided or decided for its
   * own leader's branch, ends, with nothing told; a part decided for the
   * other leader's branch, against its own or in both summaries, ends by the
   * rules of step 4 (P-KEPTFOLLOWER-02).
   */
  stopsFollowing(): void {
    const merge = this.merge;
    // As a follower or a candidate: a part decided while its election was under way included.
    if (this.parts.election.leads() || merge === undefined || decidedFor(merge) !== undefined) {
      return;
    }
    this.endMerge();
  }

  /** The kept leader numbered what the merge admits: the merge ends (step 4). */
  end(): void {
    this.endMerge();
  }

  clearAside(): void {
    for (const { timer } of this.summariesAside.values()) this.clock.cancelTimer(timer);
    this.summariesAside.clear();
  }

  /** This device leaves (SC-29): no merge, no JoinRequest nor summary kept aside. */
  forget(): void {
    this.endMerge();
    this.rejoinsAside = [];
    this.clearAside();
    this.clearKeptPartEnded();
  }

  /** It follows an EpochStarted: a part ended at its leader's Heartbeat no longer holds the rule of a leader that resumed back. */
  clearKeptPartEnded(): void {
    if (this.keptPartEnded !== undefined) this.clock.cancelTimer(this.keptPartEnded);
    this.keptPartEnded = undefined;
  }

  /** JOIN_RETRY from the Heartbeat that ended its part (P-KEPTFOLLOWER-03). */
  private armKeptPartEnded(): void {
    this.clearKeptPartEnded();
    this.keptPartEnded = this.clock.setTimer(JOIN_RETRY, () => {
      this.keptPartEnded = undefined;
    });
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
   * JOIN_RETRY after the decision, again after each such wait, or abandons
   * when its kept leader shows no decision (steps 1 to 4, P-VANISH-11).
   */
  private decide(): void {
    const replica = this.host.replica();
    const merge = this.merge;
    if (replica === undefined || merge === undefined || !this.undecided(merge)) return;
    const { self } = replica;
    const own = merge.summaries.find((one) => one.leader.equals(replica.session.leader));
    if (own === undefined || own === merge.view) return;
    if (own.to === undefined && !own.leader.equals(self)) return;
    const other = Branches.partner(own, merge.summaries);
    if (other === undefined) return;
    const outcome = Branches.decide(own, other, self);
    const { above } = outcome;
    this.cancelMergeTimer(merge);
    if (outcome.kind === 'leadAlone') {
      // In neither summary: disconnected from both, it leads its group of one above the merge's epoch.
      this.endMerge();
      this.parts.election.raiseEpoch(above.next());
      this.parts.election.lead(replica);
      return;
    }
    if (outcome.kind === 'keepOwnBranch') {
      merge.phase = { kind: 'keeping', keeping: this.parts.kept.keepBranch(replica, own, other) };
      this.parts.kept.catchUpFirst(replica, own, other);
      return;
    }
    if (outcome.kind === 'followKeptOwnLeader') {
      // Its own leader leads the merge's epoch, which it follows as any epoch, unless that leader
      // dropped the merge before deciding it (leaderBeat, groupSummary, P-KEPTFOLLOWER-04, -05).
      merge.phase = { kind: 'keptByOwnLeader' };
      this.parts.catchUp.exclude({ leader: own.leader, above, members: outcome.outsiders });
      return;
    }
    const { keptLeader } = outcome;
    merge.phase =
      outcome.kind === 'inBoth'
        ? { kind: 'inBoth', keptLeader, above }
        : { kind: 'awaitsSnapshot', keptLeader, above };
    if (outcome.kind === 'inBoth') {
      // In both summaries: it counts in the kept leader's own list, and awaits no merge Snapshot,
      // but asks the kept leader for its EpochStarted should it be lost.
      this.askForMergeSnapshot(merge);
      return;
    }
    this.pipeline.awaitMerge();
    this.askForMergeSnapshot(merge);
  }

  /**
   * JOIN_RETRY after the decision, and after each such wait, a ResyncRequest
   * asks for the merge Snapshot, or, in both summaries, for the merge's
   * EpochStarted (step 4). At the first, with no decision of the kept leader
   * shown yet, it sends none and waits HEARTBEAT_INTERVAL more, then
   * abandons the merge if still none is shown (P-VANISH-11). At each
   * JOIN_RETRY after its first ResyncRequest, a kept leader whose latest
   * Heartbeat names this device in merging shows this merge undecided, or
   * is still catching up: abandoned (P-VANISH-12).
   */
  private askForMergeSnapshot(merge: Merge, first = true): void {
    merge.timer = this.clock.setTimer(JOIN_RETRY, () => {
      const kept = decidedFor(merge)?.keptLeader;
      if (!first && kept !== undefined && this.parts.meeting.namesAsPartner(kept)) {
        this.vanished(kept);
        return;
      }
      if (first && !this.decisionShown(merge)) this.awaitDecision(merge);
      else this.askAgain(merge);
    });
  }

  /** HEARTBEAT_INTERVAL more for the kept leader's decision: none shown, the merge is abandoned (P-VANISH-11). */
  private awaitDecision(merge: Merge): void {
    merge.timer = this.clock.setTimer(HEARTBEAT_INTERVAL, () => {
      const kept = decidedFor(merge)?.keptLeader;
      if (kept === undefined) return;
      if (this.decisionShown(merge)) this.askAgain(merge);
      else this.vanished(kept);
    });
  }

  /** A ResyncRequest to the kept leader, then again after JOIN_RETRY (step 4). */
  private askAgain(merge: Merge): void {
    const replica = this.host.replica();
    const kept = decidedFor(merge)?.keptLeader;
    if (replica === undefined || kept === undefined) return;
    const { last } = replica.session;
    this.mesh.sendTo(kept, {
      t: 'ResyncRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    this.askForMergeSnapshot(merge, false);
  }

  /**
   * The kept leader showed its decision of this merge: its latest Heartbeat
   * heard is in an epoch above both summaries', or this device followed its
   * EpochStarted of the merge (P-VANISH-11).
   */
  private decisionShown(merge: Merge): boolean {
    const decided = decidedFor(merge);
    const replica = this.host.replica();
    if (decided === undefined || replica === undefined) return false;
    const { keptLeader, above } = decided;
    const beat = this.parts.meeting.lastEpochOf(keptLeader);
    if (beat !== undefined && above.isOlderThan(beat)) return true;
    const { leader, epoch } = replica.session;
    return leader.equals(keptLeader) && above.isOlderThan(epoch);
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

  /**
   * Whether its own leader's summary shows a part decided for that leader's
   * branch dropped for a merge with another leader: it names another in
   * to, in an epoch not above the highest of the summaries' (P-KEPTFOLLOWER-05).
   */
  private droppedFor(merge: Merge, summary: GroupSummary): boolean {
    const { to } = summary;
    return (
      merge.phase.kind === 'keptByOwnLeader' &&
      to !== undefined &&
      merge.partner?.equals(to) !== true &&
      !merge.summaries.every((one) => one.epoch.isOlderThan(summary.epoch))
    );
  }

  /** Whether the merge has not decided yet. */
  private undecided(merge: Merge): boolean {
    const { kind } = merge.phase;
    return kind === 'leaderAwaits' || kind === 'returnerAwaits' || kind === 'followerPart';
  }

  /** Another leader's summary, the latest of that leader, kept aside for SILENCE_TIMEOUT for its own leader's merge. */
  private keepAside(summary: GroupSummary): void {
    const earlier = this.summariesAside.get(summary.leader);
    if (earlier !== undefined) this.clock.cancelTimer(earlier.timer);
    const timer = this.clock.setTimer(SILENCE_TIMEOUT, () => {
      this.summariesAside.delete(summary.leader);
    });
    this.summariesAside.set(summary.leader, { summary, timer });
  }

  /** The merge keeps the latest summary of each leader, a later one replacing the earlier. */
  private keepLatest(merge: Merge, summary: GroupSummary): void {
    merge.summaries = [
      ...merge.summaries.filter((one) => !one.leader.equals(summary.leader)),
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

  /**
   * A follower's part ends undecided, or decided for its own leader's branch
   * that leader dropped (P-KEPTFOLLOWER-04): it tells its leader again if
   * the groups still meet (step 1).
   */
  private endUndecided(merge: Merge): void {
    const { partner } = merge;
    this.endMerge();
    const epoch = partner === undefined ? undefined : this.parts.meeting.lastEpochOf(partner);
    const self = this.host.replica()?.self;
    if (partner !== undefined && epoch !== undefined && self !== undefined) {
      this.parts.meeting.meets(self, partner, epoch);
    }
  }
}
