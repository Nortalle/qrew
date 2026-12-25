import type { DisplayName } from '../../domain/display-name.ts';
import type { HandshakeFailure } from '../../domain/handshake-failure.ts';
import type { ParticipantId } from '../../domain/participant-id.ts';
import type { CameraFailure, CameraListener, Frame, PreviewHandle } from '../../ports/camera.ts';
import type { TimerId } from '../../ports/clock.ts';
import type { LinkFailure, LinkId } from '../../ports/transport.ts';
import {
  type LinkData,
  encodeConnectionData,
  encodeRefusal,
  Impossible,
  type ProtocolVersions,
  toDescription,
} from '../../protocol/connection-data.ts';
import { JOIN_RETRY, LEAVE_GRACE, LINK_OPEN_TIMEOUT } from '../../protocol/constants.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { Ports } from '../ports.ts';
import { type GuidanceMessage, ScanGuidance } from '../scan-guidance.ts';
import type { HandshakeSide, MessageCode, Screen } from '../view-state.ts';
import type { HandshakeHost } from './handshake-host.ts';
import { type CodeRead, mustUpdate, readCode } from './version-check.ts';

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
  /** As a kept leader whose merge was under way, it waits to send its first JoinRequest (P-KEPTLEADER-08). */
  rejoinWaits?: boolean;
  /** LINK_OPEN_TIMEOUT, from the answer shown or the checks started, then JOIN_RETRY. */
  timer?: TimerId;
  /** What the explained screen tells (SC-12 to SC-16). */
  failure?: HandshakeFailure;
  /** With sessionFull: the app's maximum (SC-12). */
  max?: number;
}

/** The failure that the explained screen tells for each reason the camera gives (SC-14, SC-16). */
const CAMERA_FAILURES: Readonly<Record<CameraFailure, HandshakeFailure>> = {
  denied: 'cameraDenied',
  missing: 'cameraMissing',
  inAppBrowser: 'inAppBrowser',
};

/** Marks an offer in its URL, `<origin>/qrew/#o=` (message protocol, Offer as a URL). */
const OFFER_MARK = '#o=';

/**
 * Runs one device's part of a QR handshake (SC-06, SC-07, SC-10, SC-11):
 * the camera before the offer (DR-01), no time limit on reading a code
 * (DR-04), the screen kept on while a code is shown or read (DR-06), and the
 * newcomer's JoinRequest, sent again after JOIN_RETRY until Welcome. It counts
 * LINK_OPEN_TIMEOUT from the checks with the other end; a device showing its
 * answer that no check reaches keeps it on screen and, LINK_OPEN_TIMEOUT after
 * showing it, adds the offer to swap roles (DR-04).
 */
export class QrHandshake implements CameraListener {
  private qr: QrHandshakeFlow | undefined;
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
    private readonly host: Omit<HandshakeHost, 'merging'>,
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

  /** The flow's link opened: the newcomer asks to join (SC-07). */
  linkOpen(link: LinkId): void {
    const flow = this.flowOf(link);
    if (flow === undefined) return;
    this.cancelTimer(flow);
    flow.opened = true;
    if (flow.side === 'newcomer') void this.requestToJoin(flow, link);
  }

  /**
   * A link closed: a refused newcomer's link waits no longer. The
   * participant's QR link that had opened and that its flow still holds
   * closed before admission: the newcomer cancelled, closed its page, or the
   * network dropped; the flow ends with newcomerLinkClosed. The runner
   * forgets a link before closing it itself, so its own closes end nothing.
   */
  linkClosed(link: LinkId): void {
    this.cancelLinger(link);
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

  /** This device leaves (SC-29): the refused newcomers' links wait no longer, and the flow under way ends. */
  forget(): void {
    for (const timer of this.lingering.values()) this.ports.clock.cancelTimer(timer);
    this.lingering.clear();
    this.cancel();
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
   * A merge reached its outcome: the QR handshake screens end, on the
   * member that came back as on the participant whose code it read; the
   * link stays, as the session's (SC-24). A returner's handshake that
   * waits to send its first JoinRequest stays: that merge was not its own
   * (P-KEPTLEADER-08).
   */
  mergeEnded(): void {
    if (this.qr === undefined || this.qr.rejoinWaits === true) return;
    this.end(false);
    this.changed();
  }

  /**
   * The participant's newcomer on this link was admitted, or the leader that
   * this participant follows read its code (P-SUMMARY-14): the handshake ends.
   */
  admitted(link: LinkId): void {
    if (this.flowOf(link)?.side !== 'participant') return;
    this.end(false);
    this.changed();
  }

  /** The page is visible again: the browser released the screen lock when it was hidden (DR-06). */
  visible(): void {
    if (this.screenKeptOn) void this.ports.wakeLock.keepScreenOn();
  }

  /** A refused newcomer's link closed: it no longer waits LEAVE_GRACE (SC-12). */
  private cancelLinger(link: LinkId): void {
    const timer = this.lingering.get(link.value);
    if (timer === undefined) return;
    this.ports.clock.cancelTimer(timer);
    this.lingering.delete(link.value);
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
    flow.failure = mustUpdate(other);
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

  /**
   * A member that comes back sends its JoinRequest, again after JOIN_RETRY
   * until the merge's outcome; as a kept leader whose merge is still under
   * way, it has no summary yet and waits JOIN_RETRY again (P-KEPTLEADER-08).
   */
  private requestToRejoin(flow: QrHandshakeFlow, link: LinkId): void {
    const replica = this.host.replica();
    const self = replica?.session.members.find(({ id }) => id.equals(replica.self));
    if (replica === undefined || self === undefined) return;
    const group = this.host.returning();
    flow.rejoinWaits = group === undefined;
    if (group === undefined) {
      flow.timer = this.ports.clock.setTimer(JOIN_RETRY, () => this.requestToRejoin(flow, link));
      return;
    }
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
