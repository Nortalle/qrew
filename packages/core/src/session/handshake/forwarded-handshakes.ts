import {
  ForwardedHandshake,
  type ForwardedHandshakeState,
} from '../../domain/forwarded-handshake.ts';
import { isAmong, type ParticipantId } from '../../domain/participant-id.ts';
import type { TimerId } from '../../ports/clock.ts';
import type { LinkId } from '../../ports/transport.ts';
import {
  decodeConnectionData,
  encodeConnectionData,
  encodeRefusal,
  Impossible,
  Invalid,
  toDescription,
} from '../../protocol/connection-data.ts';
import { LINK_OPEN_TIMEOUT } from '../../protocol/constants.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { Ports } from '../ports.ts';
import type { HandshakeHost } from './handshake-host.ts';
import { compatible } from './version-check.ts';

/**
 * One forwarded handshake of this device, with the participant at the other
 * end. It ends when its link closes, or once the participant is no longer a
 * member (SC-29); one that ended relayed or refused forgets its link and
 * stays, so that this device does not offer to that participant again (DR-02). Slice 5 ends
 * those at a comeback or a merge.
 */
interface Forwarded {
  handshake: ForwardedHandshake;
  readonly peer: ParticipantId;
  /** The link it opens, once the transport gives it, until it ends relayed. */
  link?: LinkId;
  /** LINK_OPEN_TIMEOUT, from its offer or answer sent. */
  timer?: TimerId;
}

/**
 * Runs one device's part of its forwarded handshakes (SC-08, DR-02): the
 * device that DR-02 chooses offers to each member it has no link with,
 * through the relays of its route, and the other answers by the way the
 * offer came. Each end counts LINK_OPEN_TIMEOUT from sending its offer or
 * its answer: past it, or with connection data that no message can carry,
 * the handshake ends relayed, and a relay carries the pair's messages (SC-09).
 */
export class ForwardedHandshakes {
  /** At most one per other member: MAX_PARTICIPANTS - 1. */
  private readonly forwarded: Forwarded[] = [];
  /**
   * The members at the last reconcile: a participant missing from them now
   * is no longer a member, while a newcomer whose offer came before the
   * entry that admits it is not one yet (SC-08, SC-29).
   */
  private members: readonly ParticipantId[] = [];

  constructor(
    private readonly ports: Ports,
    private readonly mesh: MeshRunner,
    private readonly host: Pick<HandshakeHost, 'replica' | 'merging'>,
    /** The newcomer's participant identifier, until Welcome: it answers offers before it has a replica. */
    private readonly selfWhileJoining: () => ParticipantId | undefined,
  ) {}

  /** The link of one of its forwarded handshakes opened: whether it was one. */
  linkOpen(link: LinkId): boolean {
    const forwarded = this.forwardedOn(link);
    if (forwarded === undefined) return false;
    forwarded.handshake = forwarded.handshake.on('linkOpen');
    // Naming the link's peer sends this device's LinkState.
    this.mesh.identify(link, forwarded.peer);
    return true;
  }

  /** A forwarded handshake's link closed: its entry ends, and a later one may link the pair (SC-09). */
  linkClosed(link: LinkId): void {
    const forwarded = this.forwardedOn(link);
    if (forwarded !== undefined) this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
  }

  /**
   * Drops the entry of a participant that is no longer a member, closing its
   * link and cancelling its timer if its handshake was under way (SC-29);
   * the entry of a newcomer whose offer came before the entry that admits
   * it stays while under way or linked, since it is not a member yet
   * (SC-08), and goes once it ended relayed, as endRelayed drops it then.
   * Starts the forwarded
   * handshakes in which this member offers: one with each member it has no
   * link and no entry with, and a route to (SC-08, DR-02); an entry that
   * ended relayed stays, so the pair is offered once.
   */
  reconcile(): void {
    const replica = this.host.replica();
    if (replica === undefined) return;
    const { members } = replica.session;
    const now = members.map(({ id }) => id);
    const left = this.forwarded.filter(
      ({ peer, handshake }) =>
        !isAmong(now, peer) && (isAmong(this.members, peer) || unlinked(handshake.state)),
    );
    this.members = now;
    for (const forwarded of left) this.drop(forwarded);
    const self = members.find((member) => member.id.equals(replica.self));
    if (self === undefined || this.host.merging()) return;
    for (const member of members) {
      // A member marked disconnected waits for its participant-rejoined entry (SC-24).
      if (member === self || member.status === 'disconnected' || this.busyWith(member.id)) continue;
      const handshake = ForwardedHandshake.between(self, member);
      if (!handshake.offerer.equals(self.id) || !this.mesh.reaches(member.id)) continue;
      const forwarded: Forwarded = { handshake, peer: member.id };
      this.forwarded.push(forwarded);
      void this.offer(forwarded);
    }
  }

  /**
   * This device leaves (SC-29): every forwarded handshake ends, its timer
   * cancelled and its link closed unless linked, a link that the mesh
   * runner closes with the others; its entry goes, so that no link opens
   * afterwards and a session joined next offers to every member again.
   */
  forget(): void {
    for (const forwarded of this.forwarded.splice(0)) this.stop(forwarded);
    this.members = [];
  }

  /** The other end's offer, which this device answers by the way it came. */
  async offered(offerer: ParticipantId, arrival: LinkId, data: string): Promise<void> {
    const offer = decodeConnectionData(data);
    if (offer instanceof Invalid || offer.kind !== 'offer') return;
    // Its offer replaces a handshake that ended relayed or refused (DR-02).
    this.forgetUnlinked((peer) => peer.equals(offerer));
    if (this.busyWith(offerer)) return;
    const self = this.host.replica()?.self ?? this.selfWhileJoining();
    if (self === undefined) return;
    const forwarded: Forwarded = {
      handshake: ForwardedHandshake.answered(offerer, self),
      peer: offerer,
    };
    this.forwarded.push(forwarded);
    if (!compatible(offer.versions)) {
      // Refusal data as its answer, and no link: the pair is relayed (SC-13).
      this.mesh.send(arrival, { t: 'ForwardedAnswer', body: { data: encodeRefusal() } }, offerer);
      this.endUnlinked(forwarded, 'versionsIncompatible');
      return;
    }
    const { link, description } = await this.ports.transport.acceptOffer(toDescription(offer));
    if (this.ended(forwarded, link)) return;
    forwarded.link = link;
    // Forwarded, the connection data are whole: only a QR code drops candidates (message protocol).
    const answer = encodeConnectionData(description, 'answer');
    if (answer instanceof Impossible) {
      this.endRelayed(forwarded);
      return;
    }
    this.mesh.send(arrival, { t: 'ForwardedAnswer', body: { data: answer } }, offerer);
    this.awaitLink(forwarded);
  }

  /** The other end's answer to this device's offer. */
  answered(answerer: ParticipantId, data: string): void {
    const answer = decodeConnectionData(data);
    const forwarded = this.forwarded.find(
      ({ handshake, peer }) => handshake.state === 'offerSent' && peer.equals(answerer),
    );
    if (answer instanceof Invalid || answer.kind === 'offer' || forwarded?.link === undefined) {
      return;
    }
    if (answer.kind === 'refusal' || !compatible(answer.versions)) {
      if (forwarded.timer !== undefined) this.ports.clock.cancelTimer(forwarded.timer);
      forwarded.timer = undefined;
      this.endUnlinked(
        forwarded,
        answer.kind === 'refusal' ? 'refusalRead' : 'versionsIncompatible',
      );
      return;
    }
    this.ports.transport.acceptAnswer(forwarded.link, toDescription(answer));
    forwarded.handshake = forwarded.handshake.on('answerRead');
  }

  /**
   * The forwarded handshakes that ended relayed or refused end for good,
   * with these members, so that the pair is offered again: a member's
   * participant-rejoined entry ends its own; this device's own Snapshot
   * after a merge ends them all (Linking groups again, step 6).
   */
  forgetUnlinked(among: (peer: ParticipantId) => boolean = () => true): void {
    for (const forwarded of this.forwarded.filter(
      ({ peer, handshake }) => among(peer) && unlinked(handshake.state),
    )) {
      this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
    }
  }

  /**
   * Whether this device has a link or an entry with the participant: a
   * forwarded handshake under way, or one that ended relayed or refused
   * (SC-09, SC-13), whose offer slice 5c lets the other end replace.
   */
  private busyWith(peer: ParticipantId): boolean {
    return (
      this.mesh.linkedWith(peer) || this.forwarded.some((forwarded) => forwarded.peer.equals(peer))
    );
  }

  /** Sends this device's offer to the other end, through the relays of its route. */
  private async offer(forwarded: Forwarded): Promise<void> {
    const { link, description } = await this.ports.transport.createOffer();
    if (this.ended(forwarded, link)) return;
    forwarded.link = link;
    // Forwarded, the connection data are whole: only a QR code drops candidates (message protocol).
    const offer = encodeConnectionData(description, 'offer');
    if (offer instanceof Impossible) {
      this.endRelayed(forwarded);
      return;
    }
    this.mesh.sendTo(forwarded.peer, { t: 'ForwardedOffer', body: { data: offer } });
    this.awaitLink(forwarded);
  }

  /** The link has LINK_OPEN_TIMEOUT from this device's offer or answer sent: past it, the pair is relayed (SC-09). */
  private awaitLink(forwarded: Forwarded): void {
    forwarded.timer = this.ports.clock.setTimer(LINK_OPEN_TIMEOUT, () => {
      forwarded.timer = undefined;
      if (forwarded.handshake.state !== 'linked' && this.forwarded.includes(forwarded)) {
        this.endRelayed(forwarded);
      }
    });
  }

  /** The entry of a participant that left ends; a handshake under way closes its link. */
  private drop(forwarded: Forwarded): void {
    this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
    this.stop(forwarded);
  }

  /** Its timer is cancelled and, if the handshake was under way, its link closed. */
  private stop(forwarded: Forwarded): void {
    if (forwarded.timer !== undefined) this.ports.clock.cancelTimer(forwarded.timer);
    const { state } = forwarded.handshake;
    const underWay = state === 'offerSent' || state === 'linking';
    if (underWay && forwarded.link !== undefined) this.ports.transport.close(forwarded.link);
  }

  /** The transport gave the link of an entry that ended meanwhile (SC-29): it closes at once. */
  private ended(forwarded: Forwarded, link: LinkId): boolean {
    if (this.forwarded.includes(forwarded)) return false;
    this.ports.transport.close(link);
    return true;
  }

  /**
   * The link did not open, or no message can carry the connection data: the
   * handshake ends relayed. Its entry forgets the link before the runner
   * closes it, so that a linkClosed that the transport may report ends
   * nothing, and stays, so that this device offers once only (DR-02); this
   * device tells its links, which hold none with the other end (SC-09,
   * message protocol, LinkState).
   */
  private endRelayed(forwarded: Forwarded): void {
    this.endUnlinked(forwarded, 'linkFailed');
  }

  /** The handshake ends relayed, or refused for incompatible versions (SC-13), the pair unlinked either way. */
  private endUnlinked(
    forwarded: Forwarded,
    event: 'linkFailed' | 'refusalRead' | 'versionsIncompatible',
  ): void {
    const { link } = forwarded;
    forwarded.handshake = forwarded.handshake.on(event);
    forwarded.link = undefined;
    if (link !== undefined) this.ports.transport.close(link);
    // A participant that is not a member keeps no entry, so that its offer is answered again.
    const members = this.host.replica()?.session.members;
    if (members !== undefined && !members.some(({ id }) => id.equals(forwarded.peer))) {
      this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
    }
    this.mesh.tellLinks();
  }

  private forwardedOn(link: LinkId): Forwarded | undefined {
    return this.forwarded.find((each) => each.link?.value === link.value);
  }
}

/** Whether a forwarded handshake ended with no link: relayed, or refused (SC-09, SC-13). */
function unlinked(state: ForwardedHandshakeState): boolean {
  return state === 'relayed' || state === 'refused';
}
