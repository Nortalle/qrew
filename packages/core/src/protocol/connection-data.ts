import { fromBase64Url, toBase64Url } from './base64url.ts';
import { OLDEST_COMPATIBLE, PROTOCOL_VERSION } from './constants.ts';

/** The kinds of connection data: a refusal carries only its maker's versions (message protocol, Versioning). */
export type ConnectionKind = 'offer' | 'answer' | 'refusal';
/** The kinds that carry a description. */
export type LinkKind = Exclude<ConnectionKind, 'refusal'>;
/** Which device must update Qrew when two versions are incompatible (SC-13). */
export type UpdateSide = 'own' | 'other';
export type DtlsSetup = 'actpass' | 'active' | 'passive';
export type AddressFamily = 'ipv4' | 'ipv6' | 'mdns';

export interface ProtocolVersions {
  readonly version: number;
  readonly oldestCompatible: number;
}

export interface Candidate {
  readonly family: AddressFamily;
  /** 4 bytes for IPv4, 16 for IPv6 or an mDNS name's UUID. */
  readonly address: Uint8Array;
  readonly port: number;
}

/** One end's connection data, in the compact form of ADR-0016. */
export interface LinkData {
  readonly versions: ProtocolVersions;
  readonly kind: LinkKind;
  readonly setup: DtlsSetup;
  readonly ufrag: string;
  readonly pwd: string;
  /** The SHA-256 certificate fingerprint, 32 bytes. */
  readonly fingerprint: Uint8Array;
  readonly candidates: readonly Candidate[];
}

/** A refusal code: its maker's versions and the kind refusal, nothing more (SC-13). */
export interface RefusalData {
  readonly versions: ProtocolVersions;
  readonly kind: 'refusal';
}

export type ConnectionData = LinkData | RefusalData;

/** This build's versions (message protocol, Constants). */
const OWN: ProtocolVersions = { version: PROTOCOL_VERSION, oldestCompatible: OLDEST_COMPATIBLE };

/** Text that is not connection data. */
export class Invalid {
  constructor(readonly reason: string) {}
}

/** A description that the compact form cannot carry: "connection impossible on this network" (IN-15). */
export class Impossible {
  constructor(readonly reason: string) {}
}

const KIND_BITS: Readonly<Record<ConnectionKind, number>> = { offer: 1, answer: 2, refusal: 3 };
const KINDS: readonly (ConnectionKind | undefined)[] = [undefined, 'offer', 'answer', 'refusal'];
const SETUPS: readonly DtlsSetup[] = ['actpass', 'active', 'passive'];
const FAMILIES: readonly AddressFamily[] = ['ipv4', 'ipv6', 'mdns'];
const ADDRESS_BYTES: Readonly<Record<AddressFamily, number>> = { ipv4: 4, ipv6: 16, mdns: 16 };
const UFRAG = { min: 4, max: 32 };
const PWD = { min: 22, max: 32 };
const FINGERPRINT_BYTES = 32;
const MAX_CANDIDATES = 4;
const ICE_CHARS = /^[A-Za-z0-9+/]*$/;
const MDNS_NAME =
  /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const HOST_PRIORITY = 2122260223;
/** The bytes of a QR code of version 10 at level M, in byte mode (ISO/IEC 18004): the largest code the camera reads easily. */
export const QR_CAPACITY = 213;

/**
 * The compact form of a browser's description, as base64url text: the UDP host
 * candidates of the first component, at most 4, in the browser's order. With a
 * qrPrefix, the text drawn before it in the QR code (the offer URL's start, or
 * nothing for an answer), candidates are dropped, IPv6 ones first, until both
 * fit QR_CAPACITY; Impossible when even one candidate does not fit.
 */
export function encodeConnectionData(
  description: string,
  kind: LinkKind,
  qrPrefix?: string,
): string | Impossible {
  const lines = description.split(/\r?\n/);
  const values = (name: string) =>
    lines
      .filter((line) => line.startsWith(`a=${name}:`))
      .map((line) => line.slice(name.length + 3));
  const [mid, ...otherMids] = values('mid');
  const [setupValue] = values('setup');
  const setup = SETUPS.findIndex((role) => role === setupValue); // -1 for anything else
  const [ufrag = ''] = values('ice-ufrag');
  const [pwd = ''] = values('ice-pwd');
  const fingerprint = parseFingerprint(values('fingerprint')[0]);
  const candidates = values('candidate').flatMap(parseHostCandidate).slice(0, MAX_CANDIDATES);

  if (mid !== '0' || otherMids.length > 0) return new Impossible('media identifier other than 0');
  if (setup === -1) return new Impossible('setup role');
  if (fingerprint === undefined) return new Impossible('fingerprint other than SHA-256');
  if (!isIceText(ufrag, UFRAG) || !isIceText(pwd, PWD)) return new Impossible('ICE credentials');
  if (candidates.length === 0) return new Impossible('no UDP host candidate');

  const encode = (kept: readonly Candidate[]) =>
    toBase64Url(
      Uint8Array.from([
        PROTOCOL_VERSION,
        OLDEST_COMPATIBLE,
        KIND_BITS[kind] | (setup << 2),
        ...withLength(ufrag),
        ...withLength(pwd),
        ...fingerprint,
        kept.length,
        ...kept.flatMap(({ family, address, port }) => [
          FAMILIES.indexOf(family),
          ...address,
          port >> 8,
          port & 255,
        ]),
      ]),
    );
  if (qrPrefix === undefined) return encode(candidates);
  let kept: readonly Candidate[] = candidates;
  let text = encode(kept);
  while (qrPrefix.length + text.length > QR_CAPACITY) {
    if (kept.length === 1) return new Impossible('too large for one QR code');
    kept = withoutOne(kept);
    text = encode(kept);
  }
  return text;
}

/** The candidates less the last IPv6 one, or less the last one when none is IPv6. */
function withoutOne(candidates: readonly Candidate[]): readonly Candidate[] {
  const last = candidates.findLastIndex(({ family }) => family === 'ipv6');
  const dropped = last === -1 ? candidates.length - 1 : last;
  return candidates.filter((_, index) => index !== dropped);
}

/** The connection data of an answer code, or of an offer URL's fragment without "o=". */
export function decodeConnectionData(text: string): ConnectionData | Invalid {
  const bytes = fromBase64Url(text);
  if (bytes === undefined) return new Invalid('not base64url');
  const reader = new Reader(bytes);
  const version = reader.byte();
  const oldestCompatible = reader.byte();
  const kindAndSetup = reader.byte();
  if (version === undefined || oldestCompatible === undefined || kindAndSetup === undefined) {
    return new Invalid('shorter than its header');
  }
  const kind = KINDS[kindAndSetup & 3];
  const setup = SETUPS[(kindAndSetup >> 2) & 3];
  if (kind === undefined || setup === undefined || kindAndSetup >> 4 !== 0) {
    return new Invalid('kind or setup role');
  }
  if (kind === 'refusal') {
    // A refusal carries only its first three bytes, its setup bits 0.
    if (kindAndSetup !== KIND_BITS.refusal || !reader.done) return new Invalid('refusal');
    return { versions: { version, oldestCompatible }, kind };
  }
  const ufrag = reader.iceText(UFRAG);
  const pwd = reader.iceText(PWD);
  const fingerprint = reader.take(FINGERPRINT_BYTES);
  const count = reader.byte() ?? 0;
  if (ufrag === undefined || pwd === undefined || fingerprint === undefined) {
    return new Invalid('ICE credentials or fingerprint');
  }
  if (count < 1 || count > MAX_CANDIDATES) return new Invalid('candidate count');
  const candidates: Candidate[] = [];
  for (let at = 0; at < count; at += 1) {
    const family = FAMILIES[reader.byte() ?? FAMILIES.length];
    const address = family === undefined ? undefined : reader.take(ADDRESS_BYTES[family]);
    const port = reader.take(2);
    if (family === undefined || address === undefined || port === undefined) {
      return new Invalid('candidate');
    }
    candidates.push({ family, address, port: (Number(port[0]) << 8) | Number(port[1]) });
  }
  if (!reader.done) return new Invalid('bytes after the last candidate');
  return {
    versions: { version, oldestCompatible },
    kind,
    setup,
    ufrag,
    pwd,
    fingerprint,
    candidates,
  };
}

/** The smallest link data: header, ufrag, pwd, fingerprint, count and one IPv4 candidate (message protocol). */
const SMALLEST_LINK_DATA = 3 + 1 + UFRAG.min + 1 + PWD.min + FINGERPRINT_BYTES + 1 + 1 + 4 + 2;

/**
 * The versions of connection data, read on the frame that every version
 * keeps, before any decoding (message protocol, Connection data): base64url
 * text; an oldest compatible version from 1 to the version; a third byte
 * with a kind from 1 to 3 and its bits 4 to 7 at 0; exactly 3 bytes for a
 * refusal, at least the smallest link data otherwise. Incompatible versions
 * are refused whatever follows (SC-13).
 */
export function readVersions(text: string): ProtocolVersions | Invalid {
  const bytes = fromBase64Url(text);
  if (bytes === undefined) return new Invalid('not base64url');
  const [version = 0, oldestCompatible = 0, third = 0] = bytes;
  if (bytes.length < 3 || oldestCompatible < 1 || oldestCompatible > version) {
    return new Invalid('versions');
  }
  const kind = KINDS[third & 3];
  if (kind === undefined || third >> 4 !== 0) return new Invalid('kind');
  const sized =
    kind === 'refusal'
      ? third === KIND_BITS.refusal && bytes.length === 3
      : bytes.length >= SMALLEST_LINK_DATA;
  return sized ? { version, oldestCompatible } : new Invalid('size');
}

/** This build's refusal code: its two versions and the kind refusal (SC-13). */
export function encodeRefusal(): string {
  return toBase64Url(Uint8Array.from([OWN.version, OWN.oldestCompatible, KIND_BITS.refusal]));
}

/** Two builds can work together when each one's version is at least the other one's oldest compatible (Versioning). */
export function isCompatible(own: ProtocolVersions, other: ProtocolVersions): boolean {
  return own.version >= other.oldestCompatible && other.version >= own.oldestCompatible;
}

/** The side whose version is below the other one's oldest compatible, when isCompatible is false (SC-13). */
export function whoMustUpdate(own: ProtocolVersions, other: ProtocolVersions): UpdateSide {
  return own.version < other.oldestCompatible ? 'own' : 'other';
}

/** The minimal data-channel description that the browser accepts, non-trickle (D-14). */
export function toDescription(data: LinkData): string {
  const fingerprint = Array.from(data.fingerprint, (byte) => hex(byte).toUpperCase()).join(':');
  return [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${data.ufrag}`,
    `a=ice-pwd:${data.pwd}`,
    `a=fingerprint:sha-256 ${fingerprint}`,
    `a=setup:${data.setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    ...data.candidates.map(
      (candidate, at) =>
        `a=candidate:${at + 1} 1 udp ${HOST_PRIORITY - at} ${addressText(candidate)} ${candidate.port} typ host`,
    ),
    'a=end-of-candidates',
    '',
  ].join('\r\n');
}

class Reader {
  private at = 0;

  constructor(private readonly bytes: Uint8Array) {}

  get done(): boolean {
    return this.at === this.bytes.length;
  }

  byte(): number | undefined {
    return this.take(1)?.[0];
  }

  take(count: number): Uint8Array | undefined {
    if (this.at + count > this.bytes.length) return undefined;
    this.at += count;
    return this.bytes.slice(this.at - count, this.at);
  }

  iceText(length: { min: number; max: number }): string | undefined {
    const bytes = this.take(this.byte() ?? this.bytes.length);
    const text = bytes === undefined ? '' : String.fromCharCode(...bytes);
    return isIceText(text, length) ? text : undefined;
  }
}

function isIceText(text: string, { min, max }: { min: number; max: number }): boolean {
  return text.length >= min && text.length <= max && ICE_CHARS.test(text);
}

function withLength(text: string): number[] {
  return [text.length, ...Array.from(text, (character) => character.charCodeAt(0))];
}

function parseFingerprint(value: string | undefined): Uint8Array | undefined {
  const [hash = '', digits = ''] = (value ?? '').split(' ');
  const bytes = digits.split(':');
  if (hash.toLowerCase() !== 'sha-256' || bytes.length !== FINGERPRINT_BYTES) return undefined;
  if (!bytes.every((byte) => /^[0-9a-f]{2}$/i.test(byte))) return undefined;
  return Uint8Array.from(bytes, (byte) => parseInt(byte, 16));
}

/** The candidate when it is a UDP host candidate of the first component with a usable address. */
function parseHostCandidate(value: string): Candidate[] {
  const [, component, transport = '', , address = '', portText = '', typ, type] = value.split(' ');
  const port = Number(portText);
  const isHost =
    component === '1' && transport.toLowerCase() === 'udp' && typ === 'typ' && type === 'host';
  const parsed = parseAddress(address);
  return isHost && parsed !== undefined && Number.isInteger(port) && port >= 1 && port <= 65535
    ? [{ ...parsed, port }]
    : [];
}

function parseAddress(address: string): Omit<Candidate, 'port'> | undefined {
  const octets = address.split('.');
  if (
    octets.length === 4 &&
    octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
  ) {
    return { family: 'ipv4', address: Uint8Array.from(octets, Number) };
  }
  const mdns = MDNS_NAME.exec(address);
  if (mdns !== null) {
    return { family: 'mdns', address: hexBytes(mdns.slice(1).join('')) };
  }
  const ipv6 = parseIpv6(address);
  return ipv6 === undefined ? undefined : { family: 'ipv6', address: ipv6 };
}

function parseIpv6(address: string): Uint8Array | undefined {
  const halves = address.split('::');
  if (halves.length > 2) return undefined;
  const [head = '', tail] = halves;
  const start = ipv6Groups(head);
  const end = tail === undefined ? [] : ipv6Groups(tail);
  const missing = 8 - start.length - end.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return undefined;
  const all = [...start, ...Array<string>(tail === undefined ? 0 : missing).fill('0'), ...end];
  if (!all.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return undefined;
  return Uint8Array.from(
    all.flatMap((group) => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]),
  );
}

function ipv6Groups(part: string): string[] {
  return part === '' ? [] : part.split(':');
}

function addressText({ family, address }: Candidate): string {
  if (family === 'ipv4') return address.join('.');
  const digits = Array.from(address, hex).join('');
  if (family === 'mdns') {
    return `${digits.slice(0, 8)}-${digits.slice(8, 12)}-${digits.slice(12, 16)}-${digits.slice(16, 20)}-${digits.slice(20)}.local`;
  }
  return Array.from({ length: 8 }, (_, group) =>
    digits.slice(group * 4, group * 4 + 4).replace(/^0+(?=.)/, ''),
  ).join(':');
}

function hexBytes(digits: string): Uint8Array {
  return Uint8Array.from({ length: digits.length / 2 }, (_, at) =>
    parseInt(digits.slice(at * 2, at * 2 + 2), 16),
  );
}

function hex(byte: number): string {
  return byte.toString(16).padStart(2, '0');
}
