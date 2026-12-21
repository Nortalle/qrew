import type { Epoch } from '../domain/epoch.ts';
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
  received(link: LinkId, envelope: Envelope): void;
}

/** An open link of this device; its peer once known. */
interface Connection {
  readonly link: LinkId;
  peer?: ParticipantId;
}

/**
 * This device's links: it numbers the messages it sends, checks those it
 * receives, and knows the participant at the other end of each open link
 * once that participant is known.
 */
export class MeshRunner {
  private nextId = 1;
  private dropped = 0;
  private readonly connections = new Map<number, Connection>();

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
    for (const { link, peer } of this.connections.values()) {
      if (peer !== undefined && (except === undefined || peer.compare(except) !== 0)) {
        this.transport.send(link, bytes);
      }
    }
  }

  /** A link opened; its peer is not known yet when a QR handshake opened it. */
  linkOpen(link: LinkId): void {
    this.connections.set(link.value, { link });
  }

  /** The participant at the other end of an open link is now known. */
  identify(link: LinkId, peer: ParticipantId): void {
    const connection = this.connections.get(link.value);
    if (connection !== undefined) connection.peer = peer;
  }

  /** The participant at the other end of an open link, once known. */
  peerOf(link: LinkId): ParticipantId | undefined {
    return this.connections.get(link.value)?.peer;
  }

  message(link: LinkId, bytes: Uint8Array): void {
    const envelope = decodeMessage(bytes);
    if (envelope instanceof Invalid) {
      this.dropped += 1;
      return;
    }
    this.host.received(link, envelope);
  }

  private encode(message: Message, to?: ParticipantId): Uint8Array | undefined {
    const from = this.host.self();
    if (from === undefined) return undefined;
    const id = this.nextId++;
    const head = { v: PROTOCOL_VERSION, id, from, e: this.host.epoch() };
    return encodeMessage({ ...head, ...(to === undefined ? {} : { to }), ...message });
  }
}
