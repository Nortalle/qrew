import type { Replica } from '../domain/replica.ts';
import type { SessionId } from '../domain/session-id.ts';
import type { LinkId } from '../ports/transport.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import type { Envelope, Snapshot } from '../protocol/messages.ts';
import type { ActionPipeline } from './action-pipeline.ts';
import type { HandshakeRunner } from './handshake-runner.ts';
import type { LeadershipRunner } from './leadership-runner.ts';
import type { MeshRunner } from './mesh-runner.ts';

/** A message of one type. */
type Of<T extends Envelope['t']> = Envelope & { readonly t: T };

/** The messages after which this device may have a new member, or a new route to one. */
const CHANGE_MEMBERS_OR_ROUTES: ReadonlySet<Envelope['t']> = new Set([
  'JoinRequest',
  'Welcome',
  'Entry',
  'Entries',
  'Snapshot',
  'EpochStarted',
  'LinkState',
]);

/** What the router reads from the session logic, and the one arm that the session logic keeps. */
export interface RouterHost {
  /** This device's replica, if it takes part in a session. */
  replica(): Replica | undefined;
  /** The newcomer is welcomed: the snapshot becomes its replica (SC-07). */
  welcomed(link: LinkId, snapshot: Snapshot): void;
}

/**
 * Gives each message that reaches this device to the runner that handles
 * it: one arm per message type, which the compiler checks, and named
 * guards (message protocol, Ordering).
 */
export class MessageRouter {
  constructor(
    private readonly mesh: MeshRunner,
    private readonly handshake: HandshakeRunner,
    private readonly pipeline: ActionPipeline,
    private readonly leadership: LeadershipRunner,
    private readonly host: RouterHost,
  ) {}

  /**
   * The message goes to its arm; then a new member, or a new route to one,
   * may start a forwarded handshake (SC-08). False when it was dropped
   * before any arm, being of another session.
   */
  route(link: LinkId, envelope: Envelope): boolean {
    if (this.ofOtherSession(envelope)) return false;
    if (this.returnsThroughOtherSession(envelope)) {
      // A return through another session's code: refused at once, before the link's peer is identified (SC-24).
      this.mesh.send(link, { t: 'JoinRefused', body: { reason: 'otherSession' } }, envelope.from);
      return false;
    }
    this.arm(link, envelope);
    if (CHANGE_MEMBERS_OR_ROUTES.has(envelope.t)) this.handshake.reconcile();
    return true;
  }

  private arm(link: LinkId, envelope: Envelope): void {
    const { from, e } = envelope;
    switch (envelope.t) {
      case 'JoinRequest':
        this.joinRequest(link, envelope);
        return;
      case 'Welcome':
        this.host.welcomed(link, envelope.body);
        return;
      case 'JoinRefused':
        // busy: the newcomer asks again after JOIN_RETRY, showing nothing (SC-28, slice 5e).
        if (envelope.body.reason === 'full') this.handshake.refused(link, envelope.body.max);
        if (envelope.body.reason === 'otherSession') this.handshake.refusedOtherSession(link);
        return;
      case 'ProposeAction':
        this.pipeline.proposal(from, envelope.body);
        return;
      case 'Entry':
        this.entry(envelope);
        return;
      case 'ActionRefused':
        if (this.fromLeader(envelope)) this.pipeline.refused(envelope.body, e);
        return;
      case 'LinkState':
        // The mesh runner took it before the router: it changes the routes only.
        return;
      case 'ForwardedOffer':
        void this.handshake.offered(from, link, envelope.body.data);
        return;
      case 'ForwardedAnswer':
        this.handshake.answered(from, envelope.body.data);
        return;
      case 'Heartbeat':
        this.heartbeat(envelope);
        return;
      case 'Away':
        this.leadership.awayOf(from);
        return;
      case 'Back':
        this.leadership.backOf(from);
        return;
      case 'Leave':
        this.leadership.leaveOf(from);
        return;
      case 'EpochStarted':
        this.leadership.epochStarted(from, envelope.body, e);
        return;
      case 'EpochAck':
        this.leadership.epochAck(from, envelope.body, e);
        return;
      case 'EntriesRequest':
        this.leadership.entriesRequest(from, envelope.body);
        return;
      case 'Entries':
        if (this.repairs(envelope)) this.pipeline.entries(envelope.body, e);
        else this.leadership.entries(from, envelope.body, e);
        return;
      case 'ResyncRequest':
        // A participant of a merge's other group may ask for its merge Snapshot again.
        if (!this.leadership.resyncRequest(from, e))
          this.pipeline.resyncRequest(from, envelope.body, e);
        return;
      case 'Snapshot':
        this.snapshot(envelope);
        return;
      case 'GroupSummary':
        this.leadership.groupSummary(from, envelope.body);
        return;
      case 'GroupSeen':
        this.leadership.groupSeen(from, envelope.body);
        return;
      default:
        unrouted(envelope);
    }
  }

  /**
   * Any participant takes a newcomer's request: the leader admits it, and
   * another participant forwards it to the leader it follows, `to` naming
   * that leader, so that the relays on its route pass it on (SC-08). A
   * request whose group shows that leader leading an epoch above this
   * device's is the rule of a leader that resumed, and goes nowhere, nor
   * does any while that leadership has ended for its election
   * (P-RESUME-04). The newcomer's first message names the participant at
   * the other end of its QR handshake's link.
   */
  private joinRequest(link: LinkId, envelope: Of<'JoinRequest'>): void {
    if (this.mesh.peerOf(link) === undefined) this.mesh.identify(link, envelope.from);
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { leader, members } = replica.session;
    const { group, participant } = envelope.body;
    const returns = group !== undefined && members.some(({ id }) => id.equals(participant));
    if (!leader.equals(replica.self)) {
      const ownLeaderRead =
        participant.equals(leader) &&
        group?.leader.equals(leader) === true &&
        group.epoch.number === replica.session.epoch.number;
      if (ownLeaderRead) {
        // The leader it follows read its code: nothing to merge, nothing forwarded (P-SUMMARY-14).
        const body = replica.session.summary([leader, replica.self]);
        this.mesh.send(link, { t: 'GroupSummary', body }, participant);
        this.handshake.admitted(link);
      } else if (
        group?.leader.equals(leader) === true &&
        replica.session.epoch.isOlderThan(group.epoch)
      ) {
        this.leadership.leaderAbove(leader, group.epoch);
      } else if (!this.leadership.ended(leader)) this.mesh.forward(leader, envelope);
    }
    // A member that comes back starts a merge, keeping its place (SC-24, SC-26).
    else if (returns) this.leadership.joinRequest(link, envelope.body);
    else this.pipeline.admit(link, envelope.body);
  }

  /**
   * An Entry counts from the leader that this device follows; one from a
   * leader of a newer epoch is kept with that leader's EpochStarted, if
   * this device kept it aside (message protocol, Ordering).
   */
  private entry(envelope: Of<'Entry'>): void {
    const epoch = this.host.replica()?.session.epoch;
    const newer = epoch?.isOlderThan(envelope.e) === true;
    // From its own leader in an epoch above its own, not followed yet: as from any newer leader (P-ORDER-08).
    if (this.fromLeader(envelope) && !newer) this.pipeline.entry(envelope.body, envelope.e);
    else if (newer) {
      this.leadership.newerEntry(envelope.from, envelope.body, envelope.e);
    }
  }

  /** A Heartbeat: to the leadership runner, and from the leader it follows, to the action pipeline. */
  private heartbeat(envelope: Of<'Heartbeat'>): void {
    const { from, e, body } = envelope;
    const above = this.host.replica()?.session.epoch.isOlderThan(e) === true;
    const leader = this.fromLeader(envelope) && body.leader.equals(from);
    this.leadership.heartbeat(from, body, e);
    // Its leader in an epoch above its own, under the rule of a leader that resumed, repairs no log (P-RESUME-04).
    if (above && this.leadership.resumedLeaderApplies()) return;
    // Still in an older epoch while it asks for the merge's EpochStarted again, it resyncs at each Heartbeat (P-KEPTFOLLOWER-01).
    const asks = above && this.leadership.asksEpochStartedAgain();
    if (leader && this.fromLeader(envelope)) this.pipeline.leaderHeartbeat(body, asks);
  }

  /**
   * A Snapshot: the merge's, from the kept leader this device waits for; from
   * the leader it follows, a repair of its log; otherwise to the leadership
   * runner, which catches up from it as a new leader.
   */
  private snapshot(envelope: Of<'Snapshot'>): void {
    const { from, e, body } = envelope;
    if (this.leadership.awaitsMergeFrom(from)) this.leadership.mergeSnapshot(from, body, e);
    else if (this.repairs(envelope)) this.pipeline.resync(body, e);
    else this.leadership.snapshot(from, body, e);
  }

  /** A Welcome or a Snapshot of another session is dropped before any runner sees it (Ordering). */
  private ofOtherSession(envelope: Envelope): boolean {
    return (
      (envelope.t === 'Welcome' || envelope.t === 'Snapshot') && this.otherSession(envelope.body.id)
    );
  }

  /** A JoinRequest of a member that comes back through another session's code (SC-24). */
  private returnsThroughOtherSession(envelope: Envelope): boolean {
    const { rejoin } = envelope.t === 'JoinRequest' ? envelope.body : {};
    return rejoin !== undefined && this.otherSession(rejoin.session);
  }

  /** Whether a message comes from the leader that this device follows: only its entries and refusals count. */
  private fromLeader({ from }: Envelope): boolean {
    return this.host.replica()?.session.leader.equals(from) === true;
  }

  /** From the leader it follows, Entries and a Snapshot repair the log, unless this device catches up as a new leader. */
  private repairs(envelope: Envelope): boolean {
    return this.fromLeader(envelope) && !this.leadership.catchingUp();
  }

  /** Whether this device is a member of a session other than this one (message protocol, Session identifier). */
  private otherSession(id: SessionId): boolean {
    const own = this.host.replica()?.session.id;
    return own !== undefined && toBase64Url(own.bytes) !== toBase64Url(id.bytes);
  }
}

/** The compiler checks that no message type is left without its arm. */
function unrouted(envelope: never): never {
  throw new Error(`no arm for ${JSON.stringify(envelope)}`);
}
