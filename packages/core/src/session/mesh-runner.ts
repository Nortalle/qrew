import type { Epoch } from '../domain/epoch.ts';
import { Mesh } from '../domain/mesh.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { LinkId, Transport } from '../ports/transport.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { decodeMessage, type Envelope, encodeMessage, type Message } from '../protocol/codec.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { PROTOCOL_VERSION } from '../protocol/constants.ts';

/**
 * The message types that go to everyone a participant reaches, of those
 * that exist so far (message protocol, Relays): a JoinRequest, which has no
 * `to` until its QR handshake participant forwards it, is never relayed to everyone.
 */
const TO_EVERYONE: ReadonlySet<Message['t']> = new Set(['LinkState', 'Entry']);

/** How many identifiers of each sender a device keeps against copies (message protocol, Envelope). */
const SEEN_PER_SENDER = 256;

/** What the mesh runner asks of the session logic. */
export interface MeshHost {
  /** This device's participant identifier: the replica's, or the newcomer's until Welcome. */
  self(): ParticipantId | undefined;
  /** The epoch that this device's messages carry. */
  epoch(): Epoch;
  /** The members in seniority order, which ranks the relays (message protocol, Relays). */
  seniority(): readonly ParticipantId[];
  received(link: LinkId, envelope: Envelope): void;
  /**
   * This device's route to the member changed or appeared: a link of its own
   * opened to a known peer or closed, or a LinkState changed the mesh (DR-03).
   */
  routeChanged(member: ParticipantId): void;
}

/** An open link of this device; its peer once known. */
interface Link {
  readonly link: LinkId;
  peer?: ParticipantId;
}

/**
 * This device's links: it numbers the messages it sends, checks those it
 * receives, drops the copies that come by another route, and knows the
 * participant at the other end of each open link once that participant is
 * known. It tells its links to the others (LinkState), routes a message to a
 * participant it has no link with through the links they told, relays
 * unchanged a message that names another participant, and passes a message
 * to everyone on to the participants that its sender has no link with
 * (message protocol, Relays).
 */
export class MeshRunner {
  private nextId = 1;
  private dropped = 0;
  private readonly links = new Map<number, Link>();
  /** The links that the other participants told. */
  private mesh = Mesh.EMPTY;
  /** The identifiers of the last messages from each sender, by its base64url identifier. */
  private readonly seen = new Map<string, readonly number[]>();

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
    this.changingRoutes(() => this.name(link, peer));
  }

  /**
   * Tells this device's links to everyone it reaches (LinkState): once the
   * peer of a link is known, when a link whose peer was known closes, and
   * when a forwarded handshake ends relayed (message protocol, LinkState).
   */
  tellLinks(): void {
    this.broadcast({ t: 'LinkState', body: { links: this.peers() } });
  }

  /** A link closed: this device forgets it and, if it knew who was at its other end, tells its links. */
  linkClosed(link: LinkId): void {
    const closed = this.links.get(link.value);
    if (closed === undefined) return;
    this.changingRoutes(() => {
      this.links.delete(link.value);
      if (closed.peer !== undefined) this.tellLinks();
    });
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
    if (this.seenBefore(envelope)) return;
    const self = this.host.self();
    const { to, from } = envelope;
    if (to !== undefined && (self === undefined || to.compare(self) !== 0)) {
      this.forward(to, envelope);
      return;
    }
    if (envelope.t === 'LinkState') {
      const { links } = envelope.body;
      this.changingRoutes(() => {
        this.mesh = this.mesh.withLinks(from, links);
        // On a QR handshake's link, the newcomer learns its peer from the peer's LinkState.
        const namesSelf = self !== undefined && links.some((peer) => peer.compare(self) === 0);
        if (namesSelf && this.peerOf(link) === undefined) this.name(link, from);
      });
    }
    if (TO_EVERYONE.has(envelope.t)) this.relay(from, bytes);
    this.host.received(link, envelope);
  }

  /**
   * Passes a message to everyone on, unchanged, to each participant that
   * has no direct link with its sender, as far as the sender told its links;
   * the copies that this makes are dropped by their identifier (message
   * protocol, Relays).
   */
  private relay(sender: ParticipantId, bytes: Uint8Array): void {
    const told = this.mesh.lists.find(({ owner }) => owner.compare(sender) === 0)?.peers ?? [];
    for (const { link, peer } of this.links.values()) {
      if (peer === undefined || peer.compare(sender) === 0) continue;
      if (!told.some((linked) => linked.compare(peer) === 0)) this.transport.send(link, bytes);
    }
  }

  /** The peer of an open link is now known: this device tells its links. */
  private name(link: LinkId, peer: ParticipantId): void {
    const open = this.links.get(link.value);
    if (open === undefined) return;
    open.peer = peer;
    this.tellLinks();
  }

  /** Makes a change to this device's links or to the mesh, then tells its host each member whose route it changed. */
  private changingRoutes(change: () => void): void {
    const members = this.host.seniority();
    const before = members.map((member) => this.route(member));
    change();
    members.forEach((member, at) => {
      if (this.route(member) !== before[at]) this.host.routeChanged(member);
    });
  }

  /** The relays of this device's route to the member, as text to compare; none for itself. */
  private route(member: ParticipantId): string | undefined {
    const self = this.host.self();
    if (self === undefined || self.compare(member) === 0) return undefined;
    const known = this.mesh.withLinks(self, this.peers());
    return known
      .routeTo(self, member, this.host.seniority())
      ?.map(({ bytes }) => toBase64Url(bytes))
      .join();
  }

  /** Whether a message with the same sender and identifier came before, among the sender's last ones. */
  private seenBefore({ from, id }: Envelope): boolean {
    const sender = toBase64Url(from.bytes);
    const ids = this.seen.get(sender) ?? [];
    if (ids.includes(id)) return true;
    this.seen.set(sender, [...ids.slice(1 - SEEN_PER_SENDER), id]);
    return false;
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
