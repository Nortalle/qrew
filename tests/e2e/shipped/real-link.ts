import {
  decodeConnectionData,
  encodeConnectionData,
  Impossible,
  Invalid,
  type LinkId,
  type LinkKind,
  toDescription,
} from '@qrew/core';
import { WebRtcTransport } from '@qrew/shell/adapters';
import type { RealLinkApi } from './real-link-api.ts';

// The shell's WebRtcTransport and the connection data codec, without the
// screens: the test carries the compact forms between two browser contexts.
const transport = new WebRtcTransport();
const received: string[] = [];
let link: LinkId | undefined;
let open = false;
let families: string[] = [];

transport.listen({
  linkChecking: () => undefined,
  linkOpen: () => (open = true),
  message: (_, bytes) => received.push(new TextDecoder().decode(bytes)),
  linkClosed: () => (open = false),
  linkFailed: () => undefined,
});

function compact(description: string, kind: LinkKind): string {
  const text = encodeConnectionData(description, kind);
  if (text instanceof Impossible) throw new Error(`Impossible: ${text.reason}`);
  const data = decodeConnectionData(text);
  families =
    data instanceof Invalid || data.kind === 'refusal'
      ? []
      : data.candidates.map(({ family }) => family);
  return text;
}

function rebuilt(text: string): string {
  const data = decodeConnectionData(text);
  if (data instanceof Invalid) throw new Error(`Invalid: ${data.reason}`);
  if (data.kind === 'refusal') throw new Error('A refusal');
  return toDescription(data);
}

function current(): LinkId {
  if (link === undefined) throw new Error('No link yet');
  return link;
}

window.qrewRealLink = {
  async offer() {
    const opened = await transport.createOffer();
    link = opened.link;
    return compact(opened.description, 'offer');
  },
  async answer(offer) {
    const opened = await transport.acceptOffer(rebuilt(offer));
    link = opened.link;
    return compact(opened.description, 'answer');
  },
  complete: (answer) => transport.acceptAnswer(current(), rebuilt(answer)),
  isOpen: () => open,
  send: (text) => transport.send(current(), new TextEncoder().encode(text)),
  received: () => received,
  families: () => families,
} satisfies RealLinkApi;
