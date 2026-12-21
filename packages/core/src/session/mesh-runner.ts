import type { Epoch } from '../domain/epoch.ts';
import { Mesh } from '../domain/mesh.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { LinkId, Transport } from '../ports/transport.ts';
import { decodeMessage, type Envelope, encodeMessage, type Message } from '../protocol/codec.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { PROTOCOL_VERSION } from '../protocol/constants.ts';

/** What the mesh runner asks of the session logic. */
export interface MeshHost {
  /** This device's participant identifier: the replica's, or the newcomer's until Welcome. */
  self(): ParticipantId | undefined;
  /** The epoch that this device's messages carry. */
  epoch(): Epoch;
  /** The members in seniority order, which ranks the relays (message protocol, Relays). */
  seniority(): readonly ParticipantId[];
  received(link: LinkId, envelope: Envelope): void;
}

/** An open link of this device; its peer once known. */
interface Link {
  readonly link: LinkId;
  peer?: ParticipantId;
}

/**
 * This device's links: it numbers the messages it sends, checks those it
 * receives, and knows the participant at the other end of each open link
 * once that participant is known. It tells its links to the others
 * (LinkState), routes a message to a participant it has no link with
 * through the links they told, and relays unchanged a message that names
 * another participant (message protocol, Relays).
 */
export class MeshRunner {
  private nextId = 1;
  private dropped = 0;
  private readonly links = new Map<number, Link>();
  /** The links that the other participants told. */
  private mesh = Mesh.EMPTY;

  constructor(
    private readonly transport: Transport,
    private readonly host: MeshHost,
  ) {}

  /** Messages that failed validation and were dropped, for the tests (message protocol). */
  get droppedMessages(): number {
    return this.dropped;
  }

  /** Sends a message on one link, to the participant that `to` names, if any. */
  send(link: LinkId, message: Message, to?: ParticipantId): void {
    const bytes = this.encode(message, to);
    if (bytes !== undefined) this.transport.send(link, bytes);
  }

  /** Sends one message to every participant that this device has a link with, except one. */
  broadcast(message: Message, except?: ParticipantId): void {
    const bytes = this.encode(message);
    if (bytes === undefined) return;
    for (const { link, peer } of this.links.values()) {
      if (peer !== undefined && (except === undefined || peer.compare(except) !== 0)) {
        this.transport.send(link, bytes);
      }
    }
  }

  /** A link opened; its peer is not known yet when a QR handshake opened it. */
  linkOpen(link: LinkId): void {
    this.links.set(link.value, { link });
  }

  /** The participant at the other end of an open link is now known: this device tells its links. */
  identify(link: LinkId, peer: ParticipantId): void {
    const open = this.links.get(link.value);
    if (open === undefined) return;
    open.peer = peer;
    this.broadcast({ t: 'LinkState', body: { links: this.peers() } });
  }

  /** The participant at the other end of an open link, once known. */
  peerOf(link: LinkId): ParticipantId | undefined {
    return this.links.get(link.value)?.peer;
  }

  /** This device's link with the participant, if it has one. */
  linkTo(peer: ParticipantId): LinkId | undefined {
    for (const open of this.links.values()) {
      if (open.peer?.compare(peer) === 0) return open.link;
    }
    return undefined;
  }

  /** Whether this device has a link with the participant. */
  linkedWith(peer: ParticipantId): boolean {
    return this.linkTo(peer) !== undefined;
  }

  /** Whether the links that this device knows reach the participant, through relays included. */
  reaches(to: ParticipantId): boolean {
    return this.nextHop(to) !== undefined;
  }

  /** Sends a message to one participant, through the relays of its route. */
  sendTo(to: ParticipantId, message: Message): void {
    const link = this.nextHop(to);
    if (link !== undefined) this.send(link, message, to);
  }

  /**
   * Passes a message on along the route to a participant, unchanged but for
   * `to`, which names that participant: a message that names another
   * participant, or a newcomer's JoinRequest for the leader (message protocol, JoinRequest).
   */
  forward(to: ParticipantId, envelope: Envelope): void {
    const link = this.nextHop(to);
    if (link !== undefined) this.transport.send(link, encodeMessage({ ...envelope, to }));
  }

  message(link: LinkId, bytes: Uint8Array): void {
    const envelope = decodeMessage(bytes);
    if (envelope instanceof Invalid) {
      this.dropped += 1;
      return;
    }
    const self = this.host.self();
    const { to, from } = envelope;
    if (to !== undefined && (self === undefined || to.compare(self) !== 0)) {
      this.forward(to, envelope);
      return;
    }
    if (envelope.t === 'LinkState') {
      const { links } = envelope.body;
      this.mesh = this.mesh.withLinks(from, links);
      // On a QR handshake's link, the newcomer learns its peer from the peer's LinkState.
      const namesSelf = self !== undefined && links.some((peer) => peer.compare(self) === 0);
      if (namesSelf && this.peerOf(link) === undefined) this.identify(link, from);
    }
    this.host.received(link, envelope);
  }

  /** The participants that this device has a link with. */
  private peers(): ParticipantId[] {
    return [...this.links.values()].flatMap(({ peer }) => (peer === undefined ? [] : [peer]));
  }

  /** The link to the first participant of the route to `to`: `to` itself, or the first relay. */
  private nextHop(to: ParticipantId): LinkId | undefined {
    const self = this.host.self();
    if (self === undefined) return undefined;
    const known = this.mesh.withLinks(self, this.peers());
    const relays = known.routeTo(self, to, this.host.seniority());
    return relays === undefined ? undefined : this.linkTo(relays[0] ?? to);
  }

  private encode(message: Message, to?: ParticipantId): Uint8Array | undefined {
    const from = this.host.self();
    if (from === undefined) return undefined;
    const id = this.nextId++;
    const head = { v: PROTOCOL_VERSION, id, from, e: this.host.epoch() };
    return encodeMessage({ ...head, ...(to === undefined ? {} : { to }), ...message });
  }
}
