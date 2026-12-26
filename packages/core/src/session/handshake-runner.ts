import type { ParticipantId } from '../domain/participant-id.ts';
import type { LinkFailure, LinkId } from '../ports/transport.ts';
import { ForwardedHandshakes } from './handshake/forwarded-handshakes.ts';
import type { HandshakeHost } from './handshake/handshake-host.ts';
import { type HandshakeState, type Newcomer, QrHandshake } from './handshake/qr-handshake.ts';
import type { MeshRunner } from './mesh-runner.ts';
import type { Ports } from './ports.ts';

/**
 * One device's handshakes, behind one facade over two parts: its QR
 * handshake (QrHandshake: SC-06, SC-07, SC-10, SC-11) and its forwarded
 * handshakes (ForwardedHandshakes: SC-08, SC-09, DR-02), both of which read
 * codes and connection data through the version check (SC-13). An opened
 * link goes to the forwarded handshakes first, then, if not theirs, to the
 * QR flow; a closed link goes to both.
 */
export class HandshakeRunner {
  private readonly qr: QrHandshake;
  private readonly forwarded: ForwardedHandshakes;

  constructor(ports: Ports, offerPrefix: string, mesh: MeshRunner, host: HandshakeHost) {
    this.qr = new QrHandshake(ports, offerPrefix, mesh, host);
    this.forwarded = new ForwardedHandshakes(ports, mesh, host, () => this.qr.newcomerSelf);
  }

  get state(): HandshakeState | undefined {
    return this.qr.state;
  }

  /** The newcomer's participant identifier, from its display name until Welcome. */
  get newcomerSelf(): ParticipantId | undefined {
    return this.qr.newcomerSelf;
  }

  /** The newcomer has read an offer and chooses its display name. */
  get awaitsDisplayName(): boolean {
    return this.qr.awaitsDisplayName;
  }

  invite(): void {
    this.qr.invite();
  }

  joinFromOffer(fragment: string): void {
    this.qr.joinFromOffer(fragment);
  }

  readACode(): void {
    this.qr.readACode();
  }

  showMyCodeAgain(): void {
    this.qr.showMyCodeAgain();
  }

  answerAs(newcomer: Newcomer): void {
    this.qr.answerAs(newcomer);
  }

  swapRoles(): void {
    this.qr.swapRoles();
  }

  cancel(): void {
    this.qr.cancel();
  }

  linkChecking(link: LinkId): void {
    this.qr.linkChecking(link);
  }

  /** A forwarded handshake's link, or else the QR flow's, opened. */
  linkOpen(link: LinkId): void {
    if (this.forwarded.linkOpen(link)) return;
    this.qr.linkOpen(link);
  }

  /**
   * A link closed: a forwarded handshake on it ends; a refused newcomer's
   * link waits no longer, and the participant's QR flow that had opened it
   * ends, before admission.
   */
  linkClosed(link: LinkId): void {
    this.forwarded.linkClosed(link);
    this.qr.linkClosed(link);
  }

  linkFailed(link: LinkId, reason: LinkFailure): void {
    this.qr.linkFailed(link, reason);
  }

  newcomerRefused(link: LinkId, max: number): void {
    this.qr.newcomerRefused(link, max);
  }

  reconcile(): void {
    this.forwarded.reconcile();
  }

  /** This device leaves (SC-29): its forwarded handshakes end, then its QR flow. */
  forget(): void {
    this.forwarded.forget();
    this.qr.forget();
  }

  offered(offerer: ParticipantId, arrival: LinkId, data: string): Promise<void> {
    return this.forwarded.offered(offerer, arrival, data);
  }

  answered(answerer: ParticipantId, data: string): void {
    this.forwarded.answered(answerer, data);
  }

  welcomed(link: LinkId): Newcomer | undefined {
    return this.qr.welcomed(link);
  }

  refused(link: LinkId, max: number): void {
    this.qr.refused(link, max);
  }

  refusedOtherSession(link: LinkId): void {
    this.qr.refusedOtherSession(link);
  }

  forgetUnlinked(among?: (peer: ParticipantId) => boolean): void {
    this.forwarded.forgetUnlinked(among);
  }

  mergeEnded(): void {
    this.qr.mergeEnded();
  }

  admitted(link: LinkId): void {
    this.qr.admitted(link);
  }

  visible(): void {
    this.qr.visible();
  }
}
