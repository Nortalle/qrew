import type { Epoch } from '../domain/epoch.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { LinkId, Transport } from '../ports/transport.ts';
import { decodeMessage, type Envelope, encodeMessage, type Message } from '../protocol/codec.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { PROTOCOL_VERSION } from '../protocol/constants.ts';

/** This device's links: it numbers the messages it sends and checks those it receives. */
export class MeshRunner {
  private nextId = 1;
  private dropped = 0;

  constructor(
    private readonly transport: Transport,
    private readonly receive: (link: LinkId, envelope: Envelope) => void,
  ) {}

  /** Messages that failed validation and were dropped, for the tests (message protocol). */
  get droppedMessages(): number {
    return this.dropped;
  }

  send(link: LinkId, from: ParticipantId, e: Epoch, message: Message): void {
    const id = this.nextId++;
    this.transport.send(link, encodeMessage({ v: PROTOCOL_VERSION, id, from, e, ...message }));
  }

  message(link: LinkId, bytes: Uint8Array): void {
    const envelope = decodeMessage(bytes);
    if (envelope instanceof Invalid) {
      this.dropped += 1;
      return;
    }
    this.receive(link, envelope);
  }
}
