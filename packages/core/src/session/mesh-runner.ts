import type { Epoch } from '../domain/epoch.ts';
import { Mesh } from '../domain/mesh.ts';
import {
  isAmong,
  type ParticipantId,
  ParticipantMap,
  ParticipantSet,
} from '../domain/participant-id.ts';
import type { Clock, TimerId } from '../ports/clock.ts';
import type { Random } from '../ports/random.ts';
import type { LinkId, Transport } from '../ports/transport.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { decodeMessage, encodeMessage } from '../protocol/codec.ts';
import type { Envelope, HeartbeatBody, Message } from '../protocol/messages.ts';
import { Invalid } from '../protocol/connection-data.ts';
import {
  HEARTBEAT_INTERVAL,
  LINK_SILENCE,
  PROTOCOL_VERSION,
  SILENCE_TIMEOUT,
} from '../protocol/constants.ts';

/**
 * The message types that go to everyone a participant reaches, of those
 * that exist so far (message protocol, Relays): a JoinRequest, which has no
 * `to` until its QR handshake participant forwards it, is never relayed to everyone.
 */
const TO_EVERYONE: ReadonlySet<Message['t']> = new Set([
  'LinkState',
  'Heartbeat',
  'Away',
  'Back',
  'EpochStarted',
  'Entry',
  'Leave',
  'GroupSummary',
]);

/** The first message identifier is drawn from 1 to this, so that at least as many are left below 2^31 (message protocol). */
const FIRST_IDS = 2 ** 30;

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
  /** What this device's Heartbeat tells, once it is a member: the leader it follows and its last entry. */
  heartbeat(): HeartbeatBody | undefined;
  /** Nothing arrived from the member, by any route, for SILENCE_TIMEOUT (SC-19, DR-07). */
  silent(member: ParticipantId): void;
  /** A JoinRefused full left on this link, sent or forwarded by this device (SC-12). */
  refusalSent(link: LinkId, max: number): void;
}

/**
 * An open link of this device; its peer once known; whether it is quiet,
 * nothing having arrived on it for LINK_SILENCE, and the timer that counts
 * it, while its peer is a member not away; whether the peer's last
 * LinkState left it out (message protocol, Relays).
 */
interface Link {
  readonly link: LinkId;
  peer?: ParticipantId;
  quiet: boolean;
  timer?: TimerId;
  leftOut?: boolean;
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
  private nextId: number;
  private dropped = 0;
  private readonly links = new Map<number, Link>();
  /** The links that the other participants told. */
  private mesh = Mesh.EMPTY;
  /** The identifiers of the last messages from each sender. */
  private readonly seen = new ParticipantMap<readonly number[]>();
  /** When something last arrived from each member, by any route. */
  private readonly lastHeard = new ParticipantMap<number>();
  /** The timer of each member's silence. */
  private readonly silences = new ParticipantMap<TimerId>();
  /** The members whose page is hidden (DR-07). */
  private readonly away = new ParticipantSet();

  /**
   * The first message identifier is drawn at random, from 1 to 2^30, at each
   * page load, so that a reloaded sender repeats no identifier that receivers
   * still keep (SC-25, message protocol, Identifiers and values).
   */
  constructor(
    private readonly transport: Transport,
    private readonly clock: Clock,
    random: Random,
    private readonly host: MeshHost,
  ) {
    const [a = 0, b = 0, c = 0, d = 0] = random.bytes(4);
    this.nextId = ((((a << 24) | (b << 16) | (c << 8) | d) >>> 0) % FIRST_IDS) + 1;
    this.clock.setTimer(HEARTBEAT_INTERVAL, () => this.beat());
  }

  /**
   * Whether something arrived from the member, by any route, within
   * SILENCE_TIMEOUT, or it became a member since, a member of a session
   * resumed from the record excepted (resumed); a member away is silent
   * only once no route reaches it (DR-07). This device always hears itself.
   */
  isHeard(member: ParticipantId): boolean {
    if (this.isSelf(member)) return true;
    if (this.away.has(member) && this.reaches(member)) return true;
    const last = this.lastHeard.get(member);
    return last === undefined || this.clock.now() - last < SILENCE_TIMEOUT;
  }

  /**
   * Whether something arrived from the participant, by any route, within
   * SILENCE_TIMEOUT: unlike isHeard, never for one that was never heard,
   * a member or not (P-PAIR-10). This device always hears itself.
   */
  heardRecently(participant: ParticipantId): boolean {
    if (this.isSelf(participant)) return true;
    const last = this.lastHeard.get(participant);
    return last !== undefined && this.clock.now() - last < SILENCE_TIMEOUT;
  }

  /**
   * The members of a session resumed from the saved record are not heard
   * until a message arrives from them, so that the device starts
   * disconnected and its leader numbers their disconnection at once (SC-25).
   */
  resumed(members: readonly ParticipantId[]): void {
    for (const member of members) {
      if (!this.isSelf(member)) this.lastHeard.set(member, Number.NEGATIVE_INFINITY);
    }
  }

  /**
   * Whether the member's page is hidden: it sent Away, and neither Back
   * nor a Heartbeat from a visible page since (DR-07, P-ELECT-08).
   */
  isAway(member: ParticipantId): boolean {
    return this.away.has(member);
  }

  /** The member is present again: the count of its link starts again, so that it is not quiet at once (Relays). */
  private markBack(member: ParticipantId): void {
    this.away.delete(member);
    const back = this.openLinkTo(member);
    if (back !== undefined) this.countQuiet(back);
  }

  /** Messages that failed validation and were dropped, for the tests (message protocol). */
  get droppedMessages(): number {
    return this.dropped;
  }

  /** Sends a message on one link, to the participant that `to` names, if any. */
  send(link: LinkId, message: Message, to?: ParticipantId): void {
    const bytes = this.encode(message, to);
    if (bytes === undefined) return;
    this.transport.send(link, bytes);
    this.tellRefusal(link, message);
  }

  /** Sends one message to every participant that this device has a link with, except one. */
  broadcast(message: Message, except?: ParticipantId): void {
    const bytes = this.encode(message);
    if (bytes === undefined) return;
    for (const { link, peer } of this.links.values()) {
      if (peer !== undefined && (except === undefined || !peer.equals(except))) {
        this.transport.send(link, bytes);
      }
    }
  }

  /** A link opened; its peer is not known yet when a QR handshake opened it. */
  linkOpen(link: LinkId): void {
    this.links.set(link.value, { link, quiet: false });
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
    if (closed.timer !== undefined) this.clock.cancelTimer(closed.timer);
    this.changingRoutes(() => {
      this.links.delete(link.value);
      if (closed.peer !== undefined) this.tellLinks();
    });
  }

  /**
   * LEAVE_GRACE after this device left (SC-29): closes every open link, each
   * coming back as linkClosed, then forgets what it learnt of the session's
   * members (the links they told, when each was last heard and its silence
   * timer, who is away, the copies seen), so that a session joined next, the
   * same one included, holds no member away or silent from before. Its next
   * message identifier and dropped count stay.
   */
  closeLinks(): void {
    for (const open of this.links.values()) {
      if (open.timer !== undefined) this.clock.cancelTimer(open.timer);
      open.timer = undefined;
      this.transport.close(open.link);
    }
    this.mesh = Mesh.EMPTY;
    for (const timer of this.silences.values()) this.clock.cancelTimer(timer);
    this.silences.clear();
    this.lastHeard.clear();
    this.away.clear();
    this.seen.clear();
  }

  /** The participant at the other end of an open link, once known. */
  peerOf(link: LinkId): ParticipantId | undefined {
    return this.links.get(link.value)?.peer;
  }

  /** This device's link with the participant, if it has one. */
  linkTo(peer: ParticipantId): LinkId | undefined {
    return this.openLinkTo(peer)?.link;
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
    if (link === undefined) return;
    this.transport.send(link, encodeMessage({ ...envelope, to }));
    this.tellRefusal(link, envelope);
  }

  /** A JoinRefused full that leaves on a link is told to the host; busy is not (SC-12). */
  private tellRefusal(link: LinkId, message: Message): void {
    if (message.t === 'JoinRefused' && message.body.reason === 'full') {
      this.host.refusalSent(link, message.body.max);
    }
  }

  message(link: LinkId, bytes: Uint8Array): void {
    this.arrived(link);
    const envelope = decodeMessage(bytes);
    if (envelope instanceof Invalid) {
      this.dropped += 1;
      return;
    }
    if (this.seenBefore(envelope)) return;
    const self = this.host.self();
    const { to, from } = envelope;
    this.hear(from);
    if (to !== undefined && (self === undefined || !to.equals(self))) {
      this.forward(to, envelope);
      return;
    }
    if (envelope.t === 'LinkState') {
      const { links } = envelope.body;
      this.changingRoutes(() => {
        this.mesh = this.mesh.withLinks(from, links);
        // On a QR handshake's link, the newcomer learns its peer from the peer's LinkState.
        const namesSelf = self !== undefined && isAmong(links, self);
        if (namesSelf && this.peerOf(link) === undefined) this.name(link, from);
        // A link that its peer names again after leaving it out is a link change: both ends tell it (Relays).
        const told = this.openLinkTo(from);
        if (told !== undefined) {
          if (namesSelf && told.leftOut === true) this.tellLinks();
          told.leftOut = !namesSelf;
        }
      });
    }
    if (envelope.t === 'Away') this.away.add(from);
    if (envelope.t === 'Back') this.markBack(from);
    if (TO_EVERYONE.has(envelope.t)) this.relay(from, bytes);
    // A Heartbeat from a visible page ends a mark that a lost Back left behind (P-ELECT-08).
    if (envelope.t === 'Heartbeat' && envelope.body.away !== true && this.away.has(from)) {
      this.markBack(from);
    }
    this.host.received(link, envelope);
  }

  /**
   * Every HEARTBEAT_INTERVAL, a member tells everyone it reaches the leader
   * it follows and its last entry; each member it has not heard from yet
   * counts as heard from now (message protocol, Heartbeat).
   */
  private beat(): void {
    this.clock.setTimer(HEARTBEAT_INTERVAL, () => this.beat());
    const body = this.host.heartbeat();
    if (body !== undefined) this.broadcast({ t: 'Heartbeat', body });
    for (const member of this.host.seniority()) {
      if (!this.lastHeard.has(member)) this.hear(member);
    }
    // A link whose peer became a member, or came back from away, counts its quiet from now.
    for (const open of this.links.values()) {
      if (!open.quiet && open.timer === undefined && this.countsQuiet(open)) this.countQuiet(open);
    }
  }

  /** Something arrived on the link: a quiet one carries messages again, and is told (Relays). */
  private arrived(link: LinkId): void {
    const open = this.links.get(link.value);
    if (open === undefined) return;
    if (open.quiet) {
      this.changingRoutes(() => {
        open.quiet = false;
        this.tellLinks();
      });
    }
    if (open.peer !== undefined) this.countQuiet(open);
  }

  /** Whether the link's peer is a member that is not away, whose link becomes quiet (Relays). */
  private countsQuiet({ peer }: Link): boolean {
    if (peer === undefined || this.away.has(peer)) return false;
    return isAmong(this.host.seniority(), peer);
  }

  /**
   * Counts LINK_SILENCE on the link from now: then, if its peer is still a
   * member not away, the link is quiet, left out of LinkState and of the
   * routes, and told; otherwise the count starts again once it is one (Relays).
   */
  private countQuiet(open: Link): void {
    if (open.timer !== undefined) this.clock.cancelTimer(open.timer);
    open.timer = this.clock.setTimer(LINK_SILENCE, () => {
      open.timer = undefined;
      if (!this.countsQuiet(open) || this.links.get(open.link.value) !== open) return;
      this.changingRoutes(() => {
        open.quiet = true;
        this.tellLinks();
      });
    });
  }

  /** This device's open link with the participant, quiet or not. */
  private openLinkTo(peer: ParticipantId): Link | undefined {
    for (const open of this.links.values()) {
      if (open.peer?.equals(peer) === true) return open;
    }
    return undefined;
  }

  /**
   * Something arrived from the sender, by any route: its silence is counted
   * again from now (SC-19, DR-07).
   */
  private hear(sender: ParticipantId): void {
    if (this.isSelf(sender)) return;
    this.lastHeard.set(sender, this.clock.now());
    this.countSilence(sender, SILENCE_TIMEOUT);
  }

  /**
   * Tells the host that the member is silent once the delay passes, after
   * forgetting the links that it told, as if its LinkState listed none,
   * until its next one: the relays then pass its messages to everyone on to
   * each participant (Relays). A member away that a route still reaches is
   * checked again every HEARTBEAT_INTERVAL, its page's timers having maybe
   * stopped (DR-07).
   */
  private countSilence(member: ParticipantId, delay: number): void {
    const before = this.silences.get(member);
    if (before !== undefined) this.clock.cancelTimer(before);
    const timer = this.clock.setTimer(delay, () => {
      this.silences.delete(member);
      if (this.isHeard(member)) {
        this.countSilence(member, HEARTBEAT_INTERVAL);
        return;
      }
      this.changingRoutes(() => {
        this.mesh = this.mesh.withLinks(member, []);
      });
      this.host.silent(member);
    });
    this.silences.set(member, timer);
  }

  private isSelf(member: ParticipantId): boolean {
    return this.host.self()?.equals(member) === true;
  }

  /**
   * Passes a message to everyone on, unchanged, to each participant that
   * has no direct link with its sender, as far as the sender told its links;
   * the copies that this makes are dropped by their identifier (message
   * protocol, Relays).
   */
  private relay(sender: ParticipantId, bytes: Uint8Array): void {
    const told = this.mesh.lists.find(({ owner }) => owner.equals(sender))?.peers ?? [];
    for (const { link, peer } of this.links.values()) {
      if (peer === undefined || peer.equals(sender)) continue;
      if (!isAmong(told, peer)) this.transport.send(link, bytes);
    }
  }

  /** The peer of an open link is now known: this device tells its links. */
  private name(link: LinkId, peer: ParticipantId): void {
    const open = this.links.get(link.value);
    if (open === undefined) return;
    open.peer = peer;
    this.countQuiet(open);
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
    if (self === undefined || self.equals(member)) return undefined;
    const known = this.mesh.withLinks(self, this.peers());
    return known
      .routeTo(self, member, this.host.seniority())
      ?.map(({ bytes }) => toBase64Url(bytes))
      .join();
  }

  /** Whether a message with the same sender and identifier came before, among the sender's last ones. */
  private seenBefore({ from, id }: Envelope): boolean {
    const ids = this.seen.get(from) ?? [];
    if (ids.includes(id)) return true;
    this.seen.set(from, [...ids.slice(1 - SEEN_PER_SENDER), id]);
    return false;
  }

  /** The participants that this device has a link with that is not quiet (Relays). */
  private peers(): ParticipantId[] {
    return [...this.links.values()].flatMap(({ peer, quiet }) =>
      peer === undefined || quiet ? [] : [peer],
    );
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
