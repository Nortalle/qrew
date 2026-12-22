import type { DisplayName } from '../domain/display-name.ts';
import { ForwardedHandshake, type ForwardedHandshakeState } from '../domain/forwarded-handshake.ts';
import type { GroupSummary } from '../domain/group-summary.ts';
import type { HandshakeFailure } from '../domain/handshake-failure.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';
import type { CameraFailure, CameraListener, Frame, PreviewHandle } from '../ports/camera.ts';
import type { TimerId } from '../ports/clock.ts';
import type { LinkFailure, LinkId } from '../ports/transport.ts';
import {
  type LinkData,
  decodeConnectionData,
  encodeConnectionData,
  encodeRefusal,
  Impossible,
  Invalid,
  type ConnectionData,
  isCompatible,
  type ProtocolVersions,
  readVersions,
  toDescription,
  whoMustUpdate,
} from '../protocol/connection-data.ts';
import {
  JOIN_RETRY,
  LEAVE_GRACE,
  LINK_OPEN_TIMEOUT,
  OLDEST_COMPATIBLE,
  PROTOCOL_VERSION,
} from '../protocol/constants.ts';
import type { MeshRunner } from './mesh-runner.ts';
import type { Ports } from './ports.ts';
import { type GuidanceMessage, ScanGuidance } from './scan-guidance.ts';
import type { HandshakeSide, MessageCode, Screen } from './view-state.ts';

export type HandshakeScreen = Extract<
  Screen,
  | 'displayName'
  | 'startingCamera'
  | 'offerShown'
  | 'scanning'
  | 'answerShown'
  | 'answerSwapOffered'
  | 'answerExplained'
  | 'linking'
  | 'swapOffered'
  | 'explained'
>;

/** The newcomer, until the leader's Welcome. */
export interface Newcomer {
  readonly self: ParticipantId;
  /** Absent: the leader gives a default one (SC-05). */
  readonly displayName?: DisplayName;
}

/** What the screens show of the QR handshake under way. */
export interface HandshakeState {
  readonly screen: HandshakeScreen;
  readonly side: HandshakeSide;
  readonly rolesSwapped: boolean;
  readonly code?: string;
  readonly cameraPreview?: PreviewHandle;
  readonly scanGuidance?: GuidanceMessage;
  readonly failure?: HandshakeFailure;
  readonly max?: number;
}

/** What the handshake asks of the session logic. */
export interface HandshakeHost {
  changed(): void;
  /** Sound and vibration are on (DR-05). */
  feedbackOn(): boolean;
  /** This device's replica, once it is a member. */
  replica(): Replica | undefined;
  /** Tells a status message on the screen that comes next (SC-12). */
  announce(code: MessageCode, values: Readonly<Record<string, string>>): void;
  /**
   * A member that comes back through this QR handshake: the summary of the
   * group it comes from, which its JoinRequest carries and its merge starts
   * from (message protocol, Linking groups again, step 1).
   */
  returning(): GroupSummary | undefined;
  /** A merge is under way: a member that comes back starts no forwarded handshake until it decides. */
  merging(): boolean;
  /**
   * A new QR handshake starts on this device, not a later step of one on
   * screen: a merge decided against its own branch is abandoned first
   * (message protocol, Linking groups again, step 4).
   */
  starting(): void;
}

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

interface QrHandshakeFlow {
  screen: HandshakeScreen;
  readonly side: HandshakeSide;
  readonly rolesSwapped: boolean;
  /** The camera view closed at once on the offer read: the next screen says "code read" (SC-36). */
  offerJustRead: boolean;
  /** The link this handshake opens. */
  link?: LinkId;
  /** This device's code: the offer URL or the answer. */
  code?: string;
  preview?: PreviewHandle;
  guidance?: GuidanceMessage;
  /** The newcomer's offer read, until it chooses its display name. */
  offer?: LinkData;
  checking: boolean;
  /** The flow's link opened: on the participant's side, its close before admission ends the flow (step 5a). */
  opened?: boolean;
  /** LINK_OPEN_TIMEOUT, from the answer shown or the checks started, then JOIN_RETRY. */
  timer?: TimerId;
  /** What the explained screen tells (SC-12 to SC-16). */
  failure?: HandshakeFailure;
  /** With sessionFull: the app's maximum (SC-12). */
  max?: number;
}

/** Whether the participant is among these identifiers. */
const isAmong = (ids: readonly ParticipantId[], peer: ParticipantId) =>
  ids.some((id) => id.compare(peer) === 0);

/** This build's versions, which the other end's connection data must be compatible with (SC-13). */
const OWN_VERSIONS: ProtocolVersions = {
  version: PROTOCOL_VERSION,
  oldestCompatible: OLDEST_COMPATIBLE,
};

/** The failure that the explained screen tells for each reason the camera gives (SC-14, SC-16). */
const CAMERA_FAILURES: Readonly<Record<CameraFailure, HandshakeFailure>> = {
  denied: 'cameraDenied',
  missing: 'cameraMissing',
  inAppBrowser: 'inAppBrowser',
};

/** Marks an offer in its URL, `<origin>/qrew/#o=` (message protocol, Offer as a URL). */
const OFFER_MARK = '#o=';

/**
 * Runs one device's part of its forwarded handshakes (SC-08, DR-02): the
 * device that DR-02 chooses offers to each member it has no link with,
 * through the relays of its route, and the other answers by the way the
 * offer came. Each end counts LINK_OPEN_TIMEOUT from sending its offer or
 * its answer: past it, or with connection data that no message can carry,
 * the handshake ends relayed, and a relay carries the pair's messages (SC-09).
 *
 * Runs one device's part of a QR handshake (SC-06, SC-07, SC-10, SC-11):
 * the camera before the offer (DR-01), no time limit on reading a code
 * (DR-04), the screen kept on while a code is shown or read (DR-06), and the
 * newcomer's JoinRequest, sent again after JOIN_RETRY until Welcome. It counts
 * LINK_OPEN_TIMEOUT from the checks with the other end; a device showing its
 * answer that no check reaches keeps it on screen and, LINK_OPEN_TIMEOUT after
 * showing it, adds the offer to swap roles (DR-04).
 */
export class HandshakeRunner implements CameraListener {
  private qr: QrHandshakeFlow | undefined;
  /** At most one per other member: MAX_PARTICIPANTS - 1. */
  private readonly forwarded: Forwarded[] = [];
  /**
   * The members at the last reconcile: a participant missing from them now
   * is no longer a member, while a newcomer whose offer came before the
   * entry that admits it is not one yet (SC-08, SC-29).
   */
  private members: readonly ParticipantId[] = [];
  private newcomer: Newcomer | undefined;
  /** A refused newcomer's link that the newcomer should close: closed here LEAVE_GRACE later (SC-12). */
  private readonly lingering = new Map<number, TimerId>();
  /** Whether the newcomer publishes a real address, from its throwaway offer (DR-02). */
  private realAddress: Promise<boolean> | undefined;
  private screenKeptOn = false;
  private readonly guidance: ScanGuidance;

  constructor(
    private readonly ports: Ports,
    private readonly offerPrefix: string,
    private readonly mesh: MeshRunner,
    private readonly host: HandshakeHost,
  ) {
    this.guidance = new ScanGuidance(ports.feedback, ports.clock);
    ports.camera.listen(this);
  }

  get state(): HandshakeState | undefined {
    const flow = this.qr;
    if (flow === undefined) return undefined;
    const { screen, side, rolesSwapped, code, preview, guidance, offerJustRead, failure, max } =
      flow;
    const scans = screen === 'scanning';
    // The screen that follows the offer read at once tells it (SC-36).
    const tellsRead =
      scans || (offerJustRead && (screen === 'displayName' || screen === 'answerShown'));
    return {
      screen,
      side,
      rolesSwapped,
      ...(showsCode(screen) && code !== undefined ? { code } : {}),
      ...(failure === undefined ? {} : { failure }),
      ...(max === undefined ? {} : { max }),
      ...(scans && preview !== undefined ? { cameraPreview: preview } : {}),
      ...(tellsRead && guidance !== undefined ? { scanGuidance: guidance } : {}),
    };
  }

  /** The newcomer's participant identifier, from its display name until Welcome. */
  get newcomerSelf(): ParticipantId | undefined {
    return this.newcomer?.self;
  }

  /** The newcomer has read an offer and chooses its display name. */
  get awaitsDisplayName(): boolean {
    return this.qr?.screen === 'displayName';
  }

  /** A participant invites someone: its camera starts, then its offer shows (SC-06, DR-01). */
  invite(): void {
    this.host.starting();
    void this.showOffer(this.begin('startingCamera', 'participant', false));
  }

  /** The newcomer opened an offer's URL with its phone's camera app (SC-07). */
  joinFromOffer(fragment: string): void {
    const offer = readCode(fragment.replace(/^o=/u, ''));
    // An offer URL whose data cannot be read is no code: the page stays as it is.
    if (offer === undefined || offer.data?.kind === 'answer' || offer.data?.kind === 'refusal') {
      return;
    }
    this.host.starting();
    const flow = this.begin('displayName', 'newcomer', false);
    if (offer.data === undefined) {
      this.refuseVersions(flow, offer.versions);
      return;
    }
    // A device with a saved session is a returner: it answers at once, under its own name (SC-24).
    if (this.host.replica() !== undefined) {
      void this.answer(flow, offer.data);
      return;
    }
    flow.offer = offer.data;
    this.changed();
  }

  /** Opens the camera view: the newcomer's, for an offer, or the participant's, for the answer. */
  readACode(): void {
    const flow = this.qr;
    if (flow === undefined) {
      this.host.starting();
      void this.startCamera(this.begin('scanning', 'newcomer', false));
    } else if (flow.screen === 'offerShown') {
      flow.screen = 'scanning';
      flow.guidance = undefined;
      this.guidance.restart();
      this.changed();
    }
  }

  showMyCodeAgain(): void {
    const flow = this.qr;
    if (flow?.screen !== 'scanning' || flow.code === undefined) return;
    flow.screen = 'offerShown';
    this.changed();
  }

  /** The newcomer answers the offer it read, under its display name (SC-04, SC-05). */
  answerAs(newcomer: Newcomer): void {
    const flow = this.qr;
    if (flow?.screen !== 'displayName' || flow.offer === undefined) return;
    this.newcomer = newcomer;
    // Joining starts the throwaway offer of DR-02; a failure counts as no.
    this.realAddress = this.ports.transport.publishesRealAddress().catch(() => false);
    flow.offerJustRead = false;
    void this.answer(flow, flow.offer);
  }

  /** After a link that did not open: the newcomer shows a fresh offer, the participant reads it (SC-11). */
  swapRoles(): void {
    const flow = this.qr;
    if (flow?.screen !== 'swapOffered' && flow?.screen !== 'answerSwapOffered') return;
    if (flow.side === 'newcomer') {
      void this.showOffer(this.begin('startingCamera', 'newcomer', true));
    } else {
      void this.startCamera(this.begin('scanning', 'participant', true));
    }
  }

  cancel(): void {
    this.end(true);
    this.newcomer = undefined;
    this.realAddress = undefined;
    this.changed();
  }

  frame(frame: Frame): void {
    const flow = this.qr;
    if (flow?.screen !== 'scanning') return;
    const take =
      frame.kind === 'codeRead' && frame.text !== undefined
        ? this.taking(flow, frame.text)
        : undefined;
    // A code that the handshake ignores counts as no code in view: no "Code read.", tone or vibration (DR-05).
    const seen: Frame =
      frame.kind === 'codeRead' && take === undefined ? { kind: 'noCode' } : frame;
    const message = this.guidance.frame(seen, this.host.feedbackOn());
    if (message !== undefined) {
      flow.guidance = message;
      this.changed();
    }
    take?.();
  }

  /** The checks with the other end started: the link has LINK_OPEN_TIMEOUT to open (SC-10). */
  linkChecking(link: LinkId): void {
    const flow = this.flowOf(link);
    if (flow === undefined || flow.checking) return;
    this.cancelTimer(flow);
    flow.checking = true;
    flow.screen = 'linking';
    flow.timer = this.ports.clock.setTimer(LINK_OPEN_TIMEOUT, () => this.linkDidNotOpen(flow));
    this.changed();
  }

  linkOpen(link: LinkId): void {
    const forwarded = this.forwardedOn(link);
    if (forwarded !== undefined) {
      forwarded.handshake = forwarded.handshake.on('linkOpen');
      // Naming the link's peer sends this device's LinkState.
      this.mesh.identify(link, forwarded.peer);
      return;
    }
    const flow = this.flowOf(link);
    if (flow === undefined) return;
    this.cancelTimer(flow);
    flow.opened = true;
    if (flow.side === 'newcomer') void this.requestToJoin(flow, link);
  }

  /**
   * A forwarded handshake's link closed: its entry ends, and a later one may
   * link the pair (SC-09). The participant's QR link that had opened and
   * that its flow still holds closed before admission: the newcomer
   * cancelled, closed its page, or the network dropped; the flow ends with
   * newcomerLinkClosed. The runner forgets a link before closing it itself,
   * so its own closes end nothing.
   */
  linkClosed(link: LinkId): void {
    this.cancelLinger(link);
    const forwarded = this.forwardedOn(link);
    if (forwarded !== undefined) this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
    const flow = this.flowOf(link);
    if (flow === undefined) return;
    if (flow.side === 'newcomer') {
      // Before Welcome: the other person cancelled or closed Qrew, or the network dropped (SC-14).
      flow.link = undefined;
      this.newcomer = undefined;
      this.realAddress = undefined;
      this.explain(flow, 'linkClosedBeforeJoining');
      return;
    }
    if (flow.opened !== true) return;
    flow.link = undefined;
    this.endTold('newcomerLinkClosed', {});
  }

  /**
   * The QR link's checks failed before it opened (ICE failed): a denied
   * local network is explained on either device (SC-14); otherwise as past
   * LINK_OPEN_TIMEOUT, except that a device showing its answer keeps
   * waiting. A link already given up changes nothing shown.
   */
  linkFailed(link: LinkId, reason: LinkFailure): void {
    const flow = this.flowOf(link);
    if (flow === undefined || flow.opened === true) return;
    const showsAnswer =
      flow.screen === 'answerShown' ||
      flow.screen === 'answerSwapOffered' ||
      flow.screen === 'answerExplained';
    if (showsAnswer && reason !== 'localNetworkDenied') return;
    this.notOpened(flow, reason);
  }

  /**
   * A JoinRefused full left on this link, which this device leads or
   * routes: the participant's QR flow on that link ends without closing it,
   * so that the refusal leaves, and the session screen tells why, with the
   * app's maximum (SC-12). The newcomer closes the link; one still open
   * LEAVE_GRACE later is closed here.
   */
  newcomerRefused(link: LinkId, max: number): void {
    const flow = this.flowOf(link);
    if (flow?.side !== 'participant') return;
    flow.link = undefined;
    this.endTold('newcomerRefusedFull', { max: String(max) });
    const timer = this.ports.clock.setTimer(LEAVE_GRACE, () => {
      this.lingering.delete(link.value);
      this.ports.transport.close(link);
    });
    this.lingering.set(link.value, timer);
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
    const self = members.find((member) => member.id.compare(replica.self) === 0);
    if (self === undefined || this.host.merging()) return;
    for (const member of members) {
      // A member marked disconnected waits for its participant-rejoined entry (SC-24).
      if (member === self || member.status === 'disconnected' || this.busyWith(member.id)) continue;
      const handshake = ForwardedHandshake.between(self, member);
      if (handshake.offerer.compare(self.id) !== 0 || !this.mesh.reaches(member.id)) continue;
      const forwarded: Forwarded = { handshake, peer: member.id };
      this.forwarded.push(forwarded);
      void this.offer(forwarded);
    }
  }

  /**
   * This device leaves (SC-29): every forwarded handshake ends, its timer
   * cancelled and its link closed unless linked, a link that the mesh
   * runner closes with the others; its entry goes, so that no link opens
   * afterwards and a session joined next offers to every member again. A QR
   * flow under way ends too.
   */
  forget(): void {
    for (const forwarded of this.forwarded.splice(0)) this.stop(forwarded);
    for (const timer of this.lingering.values()) this.ports.clock.cancelTimer(timer);
    this.lingering.clear();
    this.members = [];
    this.cancel();
  }

  /** The other end's offer, which this device answers by the way it came. */
  async offered(offerer: ParticipantId, arrival: LinkId, data: string): Promise<void> {
    const offer = decodeConnectionData(data);
    if (offer instanceof Invalid || offer.kind !== 'offer') return;
    // Its offer replaces a handshake that ended relayed or refused (DR-02).
    this.forgetUnlinked((peer) => peer.compare(offerer) === 0);
    if (this.busyWith(offerer)) return;
    const self = this.host.replica()?.self ?? this.newcomer?.self;
    if (self === undefined) return;
    const forwarded: Forwarded = {
      handshake: ForwardedHandshake.answered(offerer, self),
      peer: offerer,
    };
    this.forwarded.push(forwarded);
    if (!isCompatible(OWN_VERSIONS, offer.versions)) {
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
      ({ handshake, peer }) => handshake.state === 'offerSent' && peer.compare(answerer) === 0,
    );
    if (answer instanceof Invalid || answer.kind === 'offer' || forwarded?.link === undefined) {
      return;
    }
    if (answer.kind === 'refusal' || !isCompatible(OWN_VERSIONS, answer.versions)) {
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

  /** The newcomer is welcomed on this link: the handshake ends, and gives who joined. */
  welcomed(link: LinkId): Newcomer | undefined {
    const newcomer = this.newcomer;
    if (this.flowOf(link)?.side !== 'newcomer' || newcomer === undefined) return undefined;
    this.end(false);
    this.newcomer = undefined;
    this.realAddress = undefined;
    return newcomer;
  }

  /**
   * The leader refused the newcomer on this link, the session full: the
   * JOIN_RETRY timer stops, the link closes, and the explained screen gives
   * the app's maximum (SC-12).
   */
  refused(link: LinkId, max: number): void {
    const flow = this.flowOf(link);
    if (flow?.side !== 'newcomer') return;
    this.cancelTimer(flow);
    flow.link = undefined;
    this.ports.transport.close(link);
    this.newcomer = undefined;
    this.realAddress = undefined;
    flow.screen = 'explained';
    flow.failure = 'sessionFull';
    flow.max = max;
    this.changed();
  }

  /**
   * The code read belongs to another session, which refused this returner
   * on this link (otherSession): the JOIN_RETRY timer stops, the link
   * closes, and the explained screen says so; its Back to the session shows
   * sc-23-disconnected, the session kept (SC-24).
   */
  refusedOtherSession(link: LinkId): void {
    const flow = this.flowOf(link);
    if (flow?.side !== 'newcomer') return;
    this.cancelTimer(flow);
    flow.link = undefined;
    this.ports.transport.close(link);
    flow.screen = 'explained';
    flow.failure = 'otherSession';
    this.changed();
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

  /** The leader's GroupSummary reached a member that comes back: it asks no more (JOIN_RETRY). */
  summaryReceived(): void {
    const flow = this.qr;
    if (flow?.side === 'newcomer') this.cancelTimer(flow);
  }

  /**
   * A merge reached its outcome: the QR handshake screens end, on the
   * member that came back as on the participant whose code it read; the
   * link stays, as the session's (SC-24).
   */
  mergeEnded(): void {
    if (this.qr === undefined) return;
    this.end(false);
    this.changed();
  }

  /** The participant's newcomer on this link was admitted: the handshake ends. */
  admitted(link: LinkId): void {
    if (this.flowOf(link)?.side === 'participant') this.end(false);
  }

  /** The page is visible again: the browser released the screen lock when it was hidden (DR-06). */
  visible(): void {
    if (this.screenKeptOn) void this.ports.wakeLock.keepScreenOn();
  }

  /**
   * Whether this device has a link or an entry with the participant: a
   * forwarded handshake under way, or one that ended relayed or refused
   * (SC-09, SC-13), whose offer slice 5c lets the other end replace.
   */
  private busyWith(peer: ParticipantId): boolean {
    return (
      this.mesh.linkedWith(peer) ||
      this.forwarded.some((forwarded) => forwarded.peer.compare(peer) === 0)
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
    if (members !== undefined && !members.some(({ id }) => id.compare(forwarded.peer) === 0)) {
      this.forwarded.splice(this.forwarded.indexOf(forwarded), 1);
    }
    this.mesh.tellLinks();
  }

  private forwardedOn(link: LinkId): Forwarded | undefined {
    return this.forwarded.find((each) => each.link?.value === link.value);
  }

  /** Ends the flow under way, if any, and starts this one. */
  /** Starts a flow; offerRead: it starts on an offer read, which its next screen tells (SC-36). */
  private begin(
    screen: HandshakeScreen,
    side: HandshakeSide,
    rolesSwapped: boolean,
    offerRead = false,
  ): QrHandshakeFlow {
    this.end(true);
    const flow: QrHandshakeFlow = {
      screen,
      side,
      rolesSwapped,
      offerJustRead: offerRead,
      checking: false,
    };
    if (offerRead) flow.guidance = 'codeRead';
    this.qr = flow;
    this.guidance.restart();
    this.changed();
    return flow;
  }

  /** Stops the flow's camera and timer, and closes its link unless the link serves the session. */
  private end(closeLink: boolean): void {
    const flow = this.qr;
    if (flow === undefined) return;
    this.qr = undefined;
    this.cancelTimer(flow);
    this.ports.camera.stop();
    if (closeLink && flow.link !== undefined) this.ports.transport.close(flow.link);
  }

  /**
   * Resolves whether the camera runs for this flow. A camera that does not
   * start is explained, on any device and at a role swap too, and ends this
   * device's handshake (SC-14, SC-16).
   */
  private async startCamera(flow: QrHandshakeFlow): Promise<boolean> {
    const preview = await this.ports.camera.start();
    if (this.qr !== flow) return false;
    if (typeof preview === 'string') {
      this.explain(flow, CAMERA_FAILURES[preview]);
      return false;
    }
    flow.preview = preview;
    this.changed();
    return true;
  }

  private async showOffer(flow: QrHandshakeFlow): Promise<void> {
    if (!(await this.startCamera(flow))) return;
    const { link, description } = await this.ports.transport.createOffer();
    const code = encodeConnectionData(description, 'offer', this.offerPrefix);
    if (this.qr !== flow || code instanceof Impossible) {
      this.ports.transport.close(link);
      // Connection data that no QR code can carry is explained with SC-15 (slice 5).
      if (this.qr === flow) this.cancel();
      return;
    }
    flow.link = link;
    flow.code = `${this.offerPrefix}${code}`;
    flow.screen = 'offerShown';
    this.changed();
  }

  /**
   * What the handshake does with a code read, or undefined when it ignores
   * the code: a code that is not the one awaited, the participant's own offer
   * in view again, or an answer before this device has a link (DR-04).
   */
  private taking(flow: QrHandshakeFlow, text: string): (() => void) | undefined {
    const readsOffer = (flow.side === 'newcomer') !== flow.rolesSwapped;
    // Qrew's in-page scanner takes an offer only with its #o= mark (message protocol).
    const mark = text.indexOf(OFFER_MARK);
    if (readsOffer) {
      const offer = mark === -1 ? undefined : readCode(text.slice(mark + OFFER_MARK.length));
      const data = offer?.data;
      if (offer === undefined || (data !== undefined && data.kind !== 'offer')) return undefined;
      return () => this.offerRead(flow, offer.versions, data);
    }
    if (mark !== -1) {
      // The participant's own offer, in view again, is not the other device's.
      const fresh =
        flow.side === 'participant' && text !== flow.code
          ? readCode(text.slice(mark + OFFER_MARK.length))
          : undefined;
      const data = fresh?.data;
      return data?.kind === 'offer' ? () => this.takeTheirSwap(data) : undefined;
    }
    const answer = readCode(text);
    const { link } = flow;
    if (answer === undefined || answer.data?.kind === 'offer' || link === undefined) {
      return undefined;
    }
    return () => this.answerRead(flow, link, answer);
  }

  /** An offer read; without data, of incompatible versions (SC-13). */
  private offerRead(flow: QrHandshakeFlow, versions: ProtocolVersions, offer?: LinkData): void {
    this.ports.camera.stop();
    flow.preview = undefined;
    if (offer === undefined) {
      this.refuseVersions(flow, versions);
      return;
    }
    flow.offerJustRead = true;
    // A member that comes back keeps its display name: it answers at once (SC-24).
    if (flow.side === 'participant' || this.host.replica() !== undefined) {
      void this.answer(flow, offer);
      return;
    }
    flow.offer = offer;
    flow.screen = 'displayName';
    this.changed();
  }

  private answerRead(flow: QrHandshakeFlow, link: LinkId, answer: CodeRead): void {
    this.ports.camera.stop();
    flow.preview = undefined;
    if (answer.data === undefined || answer.data.kind === 'refusal') {
      // Incompatible versions, whatever follows, or the other device's refusal, which says why (SC-13).
      this.explainVersions(flow, answer.versions);
      return;
    }
    this.ports.transport.acceptAnswer(link, toDescription(answer.data));
    flow.screen = 'linking';
    this.changed();
  }

  /**
   * The other end's versions are incompatible: the device explains which
   * one must update, before any link; the newcomer that read the offer
   * shows its refusal code, for the other device's camera (SC-13, DR-09).
   */
  private refuseVersions(flow: QrHandshakeFlow, other: ProtocolVersions): void {
    this.explainVersions(flow, other);
    if (flow.side === 'newcomer') {
      flow.code = encodeRefusal();
      this.changed();
    }
  }

  /** The explained screen tells which device must update; the flow's link, if any, closes (SC-13). */
  private explainVersions(flow: QrHandshakeFlow, other: ProtocolVersions): void {
    this.cancelTimer(flow);
    const { link } = flow;
    flow.link = undefined;
    if (link !== undefined) this.ports.transport.close(link);
    flow.code = undefined;
    flow.offer = undefined;
    flow.screen = 'explained';
    flow.failure =
      whoMustUpdate(OWN_VERSIONS, other) === 'own' ? 'ownMustUpdate' : 'otherMustUpdate';
    this.changed();
  }

  /**
   * The other device swapped roles alone: its fresh offer, read where its
   * answer was awaited, stands for the swap (DR-04, SC-11).
   */
  private takeTheirSwap(offer: LinkData): void {
    void this.answer(this.begin('scanning', 'participant', true, true), offer);
  }

  private async answer(flow: QrHandshakeFlow, offer: LinkData): Promise<void> {
    const { link, description } = await this.ports.transport.acceptOffer(toDescription(offer));
    // An answer code holds the connection data alone.
    const code = encodeConnectionData(description, 'answer', '');
    if (this.qr !== flow || code instanceof Impossible) {
      this.ports.transport.close(link);
      if (this.qr === flow) this.cancel();
      return;
    }
    flow.link = link;
    flow.code = code;
    flow.screen = 'answerShown';
    // Its checks start once the other end reads the answer; none may ever reach it (DR-04).
    flow.timer = this.ports.clock.setTimer(LINK_OPEN_TIMEOUT, () => this.noCheckReached(flow));
    this.changed();
  }

  /**
   * No check from the other end reached this device: its answer stays,
   * beside the offer to swap roles (DR-04, SC-10), or after a role swap
   * beside what to do (SC-15).
   */
  private noCheckReached(flow: QrHandshakeFlow): void {
    flow.timer = undefined;
    flow.screen = flow.rolesSwapped ? 'answerExplained' : 'answerSwapOffered';
    this.changed();
  }

  /**
   * The newcomer asks the leader to join, again after JOIN_RETRY until
   * Welcome; a member that comes back, with rejoin and the summary of its
   * group, until GroupSummary (SC-24, message protocol, JoinRequest).
   */
  private async requestToJoin(flow: QrHandshakeFlow, link: LinkId): Promise<void> {
    if (this.host.replica() !== undefined) {
      this.requestToRejoin(flow, link);
      return;
    }
    const newcomer = this.newcomer;
    if (newcomer === undefined || this.realAddress === undefined) return;
    // Whether it publishes a real address decides who offers in its forwarded handshakes (DR-02).
    const realAddress = await this.realAddress;
    if (this.qr !== flow) return;
    const { self, displayName } = newcomer;
    this.mesh.send(link, {
      t: 'JoinRequest',
      body: {
        participant: self,
        ...(displayName === undefined ? {} : { displayName }),
        realAddress,
      },
    });
    flow.timer = this.ports.clock.setTimer(JOIN_RETRY, () => void this.requestToJoin(flow, link));
  }

  /** A member that comes back sends its JoinRequest, again after JOIN_RETRY until GroupSummary. */
  private requestToRejoin(flow: QrHandshakeFlow, link: LinkId): void {
    const replica = this.host.replica();
    const group = this.host.returning();
    const self = replica?.session.members.find(({ id }) => id.compare(replica.self) === 0);
    if (replica === undefined || group === undefined || self === undefined) return;
    const { last, id } = replica.session;
    this.mesh.send(link, {
      t: 'JoinRequest',
      body: {
        participant: self.id,
        displayName: self.displayName,
        realAddress: self.realAddress,
        rejoin: { session: id, lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
        group,
      },
    });
    flow.timer = this.ports.clock.setTimer(JOIN_RETRY, () => this.requestToRejoin(flow, link));
  }

  /**
   * LINK_OPEN_TIMEOUT passed in the checks: the runner asks the transport
   * why. A denied local network is explained in place of the swap (SC-14,
   * R-15); otherwise the swap is offered (SC-10). A link that opened
   * meanwhile goes on.
   */
  private linkDidNotOpen(flow: QrHandshakeFlow): void {
    flow.timer = undefined;
    const { link } = flow;
    if (link === undefined) return;
    void this.ports.transport.whyNotOpen(link).then((reason) => {
      if (this.qr === flow && flow.link === link && flow.opened !== true) {
        this.notOpened(flow, reason);
      }
      return undefined;
    });
  }

  /** The link did not open, for this reason: explained, or the offer to swap roles. */
  private notOpened(flow: QrHandshakeFlow, reason: LinkFailure): void {
    if (reason === 'localNetworkDenied' || flow.rolesSwapped) {
      // After a role swap, a second failure points to the network (SC-15).
      this.explain(flow, reason === 'localNetworkDenied' ? reason : 'linkFailedAfterSwap');
      return;
    }
    this.cancelTimer(flow);
    const { link } = flow;
    flow.link = undefined;
    flow.opened = false;
    if (link !== undefined) this.ports.transport.close(link);
    flow.code = undefined;
    flow.checking = false;
    flow.screen = 'swapOffered';
    this.changed();
  }

  /**
   * The explained screen tells this failure: the flow's timer and camera
   * stop, its link, if any, closes, and it shows no code (SC-14 to SC-16).
   */
  private explain(flow: QrHandshakeFlow, failure: HandshakeFailure): void {
    this.cancelTimer(flow);
    this.ports.camera.stop();
    const { link } = flow;
    flow.link = undefined;
    if (link !== undefined) this.ports.transport.close(link);
    flow.preview = undefined;
    flow.code = undefined;
    flow.offer = undefined;
    flow.screen = 'explained';
    flow.failure = failure;
    this.changed();
  }

  /** The participant's flow ends, its link left open or already gone, and the session screen tells why. */
  private endTold(code: MessageCode, values: Readonly<Record<string, string>>): void {
    this.end(false);
    this.host.announce(code, values);
    this.changed();
  }

  private cancelLinger(link: LinkId): void {
    const timer = this.lingering.get(link.value);
    if (timer === undefined) return;
    this.ports.clock.cancelTimer(timer);
    this.lingering.delete(link.value);
  }

  private flowOf(link: LinkId): QrHandshakeFlow | undefined {
    const flow = this.qr;
    return flow?.link?.value === link.value ? flow : undefined;
  }

  private cancelTimer(flow: QrHandshakeFlow): void {
    if (flow.timer === undefined) return;
    this.ports.clock.cancelTimer(flow.timer);
    flow.timer = undefined;
  }

  private changed(): void {
    this.keepScreenOn();
    this.host.changed();
  }

  /** DR-06: the screen stays on while a code is shown or read, and no longer. */
  private keepScreenOn(): void {
    const flow = this.qr;
    const screen = flow?.screen;
    const wanted =
      screen !== undefined &&
      ((showsCode(screen) && flow?.code !== undefined) || screen === 'scanning');
    if (wanted === this.screenKeptOn) return;
    this.screenKeptOn = wanted;
    if (wanted) void this.ports.wakeLock.keepScreenOn();
    else this.ports.wakeLock.release();
  }
}

/** Whether a forwarded handshake ended with no link: relayed, or refused (SC-09, SC-13). */
function unlinked(state: ForwardedHandshakeState): boolean {
  return state === 'relayed' || state === 'refused';
}

/** The screens that show this device's code: the explained one shows the newcomer's refusal code (SC-13). */
function showsCode(screen: HandshakeScreen): boolean {
  return (
    screen === 'offerShown' ||
    screen === 'answerShown' ||
    screen === 'answerSwapOffered' ||
    screen === 'answerExplained' ||
    screen === 'explained'
  );
}

/** A code read: its versions, and its data when compatible with this build's. */
interface CodeRead {
  readonly versions: ProtocolVersions;
  /** Absent: incompatible versions, whatever follows (SC-13). */
  readonly data?: ConnectionData;
}

/**
 * Connection data read on their frame first (readVersions), then decoded
 * in full only when compatible; undefined: no code (message protocol,
 * Connection data).
 */
function readCode(text: string): CodeRead | undefined {
  const versions = readVersions(text);
  if (versions instanceof Invalid) return undefined;
  if (!isCompatible(OWN_VERSIONS, versions)) return { versions };
  const data = decodeConnectionData(text);
  return data instanceof Invalid ? undefined : { versions, data };
}
