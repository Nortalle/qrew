import { describe, expect, it } from 'vitest';
import { fromBase64Url, toBase64Url } from './base64url.ts';
import {
  decodeConnectionData,
  encodeConnectionData,
  encodeRefusal,
  Impossible,
  isCompatible,
  type LinkData,
  QR_CAPACITY,
  Invalid,
  readVersions,
  toDescription,
  whoMustUpdate,
} from './connection-data.ts';
import { OLDEST_COMPATIBLE, PROTOCOL_VERSION } from './constants.ts';
import {
  CHROMIUM_ANSWER,
  CHROMIUM_OFFER as RECORDED_CHROMIUM_OFFER,
  FIREFOX_ANSWER as RECORDED_FIREFOX_ANSWER,
  FIREFOX_OFFER,
} from './fixtures/playwright-descriptions.ts';

const FINGERPRINT = Array.from({ length: 32 }, (_, at) =>
  (at * 8 + 5).toString(16).padStart(2, '0'),
);

// Shaped like Chromium's data-channel offer after ICE gathering: an mDNS name,
// a local address, a TCP candidate and a server-reflexive one.
const CHROMIUM_OFFER = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:2999745851 1 udp 2122260223 4b6a1d3e-2b7c-4f5e-9a1b-0c2d3e4f5a6b.local 54400 typ host generation 0',
  'a=candidate:1468372413 1 udp 2122129151 192.168.1.23 54401 typ host generation 0',
  'a=candidate:4233069003 1 tcp 1518280447 192.168.1.23 9 typ host tcptype active generation 0',
  'a=candidate:842163049 1 udp 1677729535 203.0.113.5 54400 typ srflx raddr 0.0.0.0 rport 0',
  'a=ice-ufrag:EsAw',
  'a=ice-pwd:P2uYro0UCOQ4zxjKXaWCBui1',
  'a=ice-options:trickle',
  `a=fingerprint:sha-256 ${FINGERPRINT.join(':').toUpperCase()}`,
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  '',
].join('\r\n');

// Shaped like Firefox's answer: the fingerprint at session level, IPv6
// addresses, upper-case transports and a second component.
const FIREFOX_ANSWER = [
  'v=0',
  'o=mozilla...THIS_IS_SDPARTA-99.0 1234 0 IN IP4 0.0.0.0',
  's=-',
  't=0 0',
  `a=fingerprint:sha-256 ${FINGERPRINT.join(':')}`,
  'a=group:BUNDLE 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:0 1 UDP 2122187007 fe80::1c2b:3cff:fe4d:5e6f 49152 typ host',
  'a=candidate:1 1 UDP 2122252543 2001:db8::5 49153 typ host',
  'a=candidate:2 1 TCP 2105458943 2001:db8::5 9 typ host tcptype active',
  'a=candidate:3 2 UDP 2122252542 2001:db8::5 49154 typ host',
  'a=end-of-candidates',
  'a=ice-pwd:6a5c84d1b7f0e2933a4b5c6d7e8f9012',
  'a=ice-ufrag:4f3c2b1a',
  'a=mid:0',
  'a=setup:active',
  'a=sctp-port:5000',
  '',
].join('\n');

const lose = (line: string) => (description: string) => description.replace(line, '');
const swap = (from: string, to: string) => (description: string) => description.replace(from, to);
const hostCandidates = (description: string) =>
  description
    .split('\r\n')
    .filter((line) => !(line.includes(' udp ') && line.includes(' typ host')))
    .join('\r\n');

const encode = (...parts: number[][]) => toBase64Url(Uint8Array.from(parts.flat()));

function decoded(text: string | Impossible): LinkData {
  if (typeof text !== 'string') throw new Error(text.reason);
  const data = decodeConnectionData(text);
  if (data instanceof Invalid) throw new Error(data.reason);
  if (data.kind === 'refusal') throw new Error('a refusal');
  return data;
}

function withLine(description: string, from: string, to: string): string {
  return description.replace(from, to);
}

const ipv4Line = (at: number) => `a=candidate:${at} 1 udp 1 10.0.0.${at + 1} ${5000 + at} typ host`;
const ipv6Line = (at: number) =>
  `a=candidate:${at} 1 udp 1 2001:db8::${at + 1} ${6000 + at} typ host`;
/** A QR prefix that leaves this many characters for the connection data. */
const qrPrefix = (room: number) => 'x'.repeat(QR_CAPACITY - room);

describe('ADR-0016: encodeConnectionData and decodeConnectionData', () => {
  it('keeps the UDP host candidates of a Chromium offer, in order', () => {
    const data = decoded(encodeConnectionData(CHROMIUM_OFFER, 'offer'));
    expect(data).toMatchObject({
      versions: { version: PROTOCOL_VERSION, oldestCompatible: OLDEST_COMPATIBLE },
      kind: 'offer',
      setup: 'actpass',
      ufrag: 'EsAw',
      pwd: 'P2uYro0UCOQ4zxjKXaWCBui1',
    });
    expect(Array.from(data.fingerprint)).toEqual(FINGERPRINT.map((byte) => parseInt(byte, 16)));
    expect(data.candidates.map(({ family, port }) => [family, port])).toEqual([
      ['mdns', 54400],
      ['ipv4', 54401],
    ]);
    expect(Array.from(data.candidates[1]?.address ?? [])).toEqual([192, 168, 1, 23]);
  });

  it('reads a Firefox answer: session-level fingerprint, IPv6, first component only', () => {
    const data = decoded(encodeConnectionData(FIREFOX_ANSWER, 'answer'));
    expect(data).toMatchObject({ kind: 'answer', setup: 'active', ufrag: '4f3c2b1a' });
    expect(data.candidates.map(({ family, port }) => [family, port])).toEqual([
      ['ipv6', 49152],
      ['ipv6', 49153],
    ]);
  });

  it('takes 3 header bytes, then the fields of the layout', () => {
    const text = encodeConnectionData(CHROMIUM_OFFER, 'offer');
    const bytes = fromBase64Url(typeof text === 'string' ? text : '') ?? new Uint8Array();
    // 3 + (1 + 4) + (1 + 24) + 32 + 1 + (1 + 16 + 2) + (1 + 4 + 2)
    expect(bytes).toHaveLength(92);
    expect(Array.from(bytes.subarray(0, 3))).toEqual([PROTOCOL_VERSION, OLDEST_COMPATIBLE, 0b0001]);
  });

  it('writes the setup role in bits 2 and 3', () => {
    const passive = withLine(FIREFOX_ANSWER, 'a=setup:active', 'a=setup:passive');
    const text = encodeConnectionData(passive, 'answer');
    expect(fromBase64Url(typeof text === 'string' ? text : '')?.[2]).toBe(0b1010);
  });

  it('keeps at most 4 candidates', () => {
    const many = Array.from(
      { length: 6 },
      (_, at) => `a=candidate:${at} 1 udp 1 10.0.0.${at + 1} ${5000 + at} typ host`,
    ).join('\r\n');
    const description = withLine(CHROMIUM_OFFER, 'a=ice-ufrag:', `${many}\r\na=ice-ufrag:`);
    expect(decoded(encodeConnectionData(description, 'offer')).candidates).toHaveLength(4);
  });

  it('fits a QR code with its prefix, dropping IPv6 candidates first, then the last ones', () => {
    const description = CHROMIUM_OFFER.split('\r\n')
      .flatMap((line) =>
        line.startsWith('a=ice-ufrag:')
          ? [ipv4Line(0), ipv6Line(1), ipv4Line(2), ipv6Line(3), line]
          : [line],
      )
      .filter((line) => !/^a=candidate:\d{4,}/u.test(line))
      .join('\r\n');
    const whole = encodeConnectionData(description, 'offer');
    const kept = (room: number) =>
      decoded(encodeConnectionData(description, 'offer', qrPrefix(room))).candidates.map(
        ({ family, port }) => `${family} ${String(port)}`,
      );
    expect(typeof whole === 'string' && encodeConnectionData(description, 'offer', '')).toBe(whole);
    // Each IPv6 candidate takes 19 bytes, about 26 characters; an IPv4 one 7, about 10.
    const length = typeof whole === 'string' ? whole.length : 0;
    expect(kept(length)).toEqual(['ipv4 5000', 'ipv6 6001', 'ipv4 5002', 'ipv6 6003']);
    expect(kept(length - 1)).toEqual(['ipv4 5000', 'ipv6 6001', 'ipv4 5002']);
    expect(kept(length - 30)).toEqual(['ipv4 5000', 'ipv4 5002']);
    expect(kept(length - 60)).toEqual(['ipv4 5000']);
  });

  it('is Impossible when even one candidate does not fit the QR code with its prefix', () => {
    expect(encodeConnectionData(CHROMIUM_OFFER, 'offer', 'x'.repeat(QR_CAPACITY))).toEqual(
      new Impossible('too large for one QR code'),
    );
  });

  it('reads an IPv6 address that starts or ends with "::"', () => {
    const description = withLine(
      FIREFOX_ANSWER,
      'a=candidate:0 1 UDP 2122187007 fe80::1c2b:3cff:fe4d:5e6f 49152 typ host',
      'a=candidate:0 1 UDP 1 ::ffff 7 typ host\na=candidate:1 1 UDP 1 fe80:: 8 typ host',
    );
    const [first, second] = decoded(encodeConnectionData(description, 'answer')).candidates;
    expect(Array.from(first?.address ?? [])).toEqual([...Array<number>(14).fill(0), 255, 255]);
    expect(Array.from(second?.address ?? [])).toEqual([0xfe, 0x80, ...Array<number>(14).fill(0)]);
  });

  it('rebuilds a description that encodes to the same data', () => {
    for (const [description, kind] of [
      [CHROMIUM_OFFER, 'offer'],
      [FIREFOX_ANSWER, 'answer'],
    ] as const) {
      const text = encodeConnectionData(description, kind);
      const rebuilt = toDescription(decoded(text));
      expect(encodeConnectionData(rebuilt, kind)).toBe(text);
    }
  });

  it('rebuilds a minimal non-trickle data-channel description (D-14)', () => {
    const lines = toDescription(decoded(encodeConnectionData(CHROMIUM_OFFER, 'offer'))).split(
      '\r\n',
    );
    expect(lines).toEqual(
      expect.arrayContaining([
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
        'a=mid:0',
        'a=sctp-port:5000',
        'a=max-message-size:262144',
        'a=setup:actpass',
        'a=candidate:1 1 udp 2122260223 4b6a1d3e-2b7c-4f5e-9a1b-0c2d3e4f5a6b.local 54400 typ host',
        'a=candidate:2 1 udp 2122260222 192.168.1.23 54401 typ host',
        'a=end-of-candidates',
      ]),
    );
    const ipv6 = toDescription(decoded(encodeConnectionData(FIREFOX_ANSWER, 'answer')));
    expect(ipv6).toContain(' fe80:0:0:0:1c2b:3cff:fe4d:5e6f 49152 typ host');
  });
});

describe("DR-08: the descriptions recorded in Playwright's Chromium and Firefox", () => {
  it.each([
    [RECORDED_CHROMIUM_OFFER, 'offer', 'actpass'],
    [CHROMIUM_ANSWER, 'answer', 'active'],
  ] as const)(
    "reads Chromium's %#: field by field, and rebuilt to the same data",
    (description, kind, setup) => {
      const text = encodeConnectionData(description, kind);
      const data = decoded(text);
      expect(data).toMatchObject({ kind, setup });
      expect(data.candidates.map(({ family }) => family)).toEqual(['mdns']);
      expect(encodeConnectionData(toDescription(data), kind)).toBe(text);
    },
  );

  it.each([
    [FIREFOX_OFFER, 'offer'],
    [RECORDED_FIREFOX_ANSWER, 'answer'],
  ] as const)(
    "refuses Firefox's %#, which carries no candidate in the devcontainer (IN-15)",
    (description, kind) => {
      expect(encodeConnectionData(description, kind)).toEqual(
        new Impossible('no UDP host candidate'),
      );
    },
  );
});

describe('encodeConnectionData refuses what the compact form cannot carry (IN-15)', () => {
  const last = `:${FINGERPRINT[31]?.toUpperCase() ?? ''}\r\n`;

  it.each([
    ['no UDP host candidate', hostCandidates],
    ['a media identifier other than 0', swap('a=mid:0', 'a=mid:1')],
    ['a second media section', swap('a=mid:0', 'a=mid:0\r\na=mid:1')],
    ['no media identifier', lose('a=mid:0')],
    ['a setup role outside the three', swap('a=setup:actpass', 'a=setup:holdconn')],
    ['no setup role', lose('a=setup:actpass')],
    ['a fingerprint other than SHA-256', swap('a=fingerprint:sha-256', 'a=fingerprint:sha-1')],
    ['a fingerprint that is not 32 bytes', swap(last, '\r\n')],
    ['a fingerprint that is not hexadecimal', swap(last, ':ZZ\r\n')],
    ['no fingerprint', swap('a=fingerprint:', 'a=nothing:')],
    ['a user fragment of 3 bytes', swap('a=ice-ufrag:EsAw', 'a=ice-ufrag:EsA')],
    ['a user fragment of 33 bytes', swap('a=ice-ufrag:EsAw', `a=ice-ufrag:${'a'.repeat(33)}`)],
    ['a user fragment outside the ICE characters', swap('a=ice-ufrag:EsAw', 'a=ice-ufrag:Es-w')],
    ['no user fragment', swap('a=ice-ufrag:', 'a=nothing:')],
    [
      'a password of 21 bytes',
      swap('a=ice-pwd:P2uYro0UCOQ4zxjKXaWCBui1', 'a=ice-pwd:P2uYro0UCOQ4zxjKXaWCB'),
    ],
    ['no password', swap('a=ice-pwd:', 'a=nothing:')],
  ])('refuses %s', (_, change) => {
    expect(encodeConnectionData(change(CHROMIUM_OFFER), 'offer')).toBeInstanceOf(Impossible);
  });

  it.each([
    ['an IPv6 address with a zone', 'fe80::1%eth0 9'],
    ['an IPv6 address with two "::"', '1::2::3 9'],
    ['an IPv6 address of nine groups', '1:2:3:4:5:6:7:8:9 9'],
    ['an IPv6 group of five digits', '1:2:3:4:5:6:7:12345 9'],
    ['an IPv4 octet above 255', '192.168.1.256 9'],
    ['a host name', 'example.org 9'],
    ['a port of 0', '192.168.1.2 0'],
    ['a port above 65535', '192.168.1.2 65536'],
  ])('drops a candidate with %s', (_, addressAndPort) => {
    const description = [
      'a=mid:0',
      'a=setup:active',
      'a=ice-ufrag:abcd',
      `a=ice-pwd:${'p'.repeat(22)}`,
      `a=fingerprint:sha-256 ${FINGERPRINT.join(':')}`,
      `a=candidate:1 1 udp 1 ${addressAndPort} typ host`,
      'a=candidate:2 1 udp 1 10.0.0.1 9 typ',
    ].join('\n');
    expect(encodeConnectionData(description, 'answer')).toBeInstanceOf(Impossible);
  });
});

describe('decodeConnectionData refuses what is not connection data', () => {
  const valid = Array.from(
    fromBase64Url(
      (() => {
        const text = encodeConnectionData(CHROMIUM_OFFER, 'offer');
        return typeof text === 'string' ? text : '';
      })(),
    ) ?? [],
  );
  const header = valid.slice(0, 3);
  const ufrag = valid.slice(3, 8);
  const pwd = valid.slice(8, 33);
  const fingerprint = valid.slice(33, 65);
  const ipv4 = [0, 10, 0, 0, 1, 0x13, 0x88];
  const versions = [PROTOCOL_VERSION, OLDEST_COMPATIBLE];

  it.each([
    ['text that is not base64url', '!!!!'],
    ['fewer than 3 bytes', encode(versions)],
    ['the kind 0', encode([...versions, 0], ufrag, pwd, fingerprint, [1], ipv4)],
    ['a refusal with a setup role', encode([...versions, 0b0111])],
    ['a refusal followed by more bytes', encode([...versions, 3], ufrag)],
    ['the setup role 3', encode([...versions, 0b1101], ufrag, pwd, fingerprint, [1], ipv4)],
    ['reserved bits set', encode([...versions, 0b10001], ufrag, pwd, fingerprint, [1], ipv4)],
    ['a user fragment of 3 bytes', encode(header, [3, 97, 98, 99], pwd, fingerprint, [1], ipv4)],
    ['only the header', encode(header)],
    ['a user fragment cut short', encode(header, [10, 97, 98])],
    [
      'a user fragment outside the ICE characters',
      encode(header, [4, 97, 45, 98, 99], pwd, fingerprint, [1], ipv4),
    ],
    [
      'a password of 33 bytes',
      encode(header, ufrag, [33, ...Array<number>(33).fill(97)], fingerprint, [1], ipv4),
    ],
    ['a fingerprint cut short', encode(header, ufrag, pwd, fingerprint.slice(0, 31))],
    ['no candidate count', encode(header, ufrag, pwd, fingerprint)],
    ['no candidate', encode(header, ufrag, pwd, fingerprint, [0])],
    ['5 candidates', encode(header, ufrag, pwd, fingerprint, [5], ipv4, ipv4, ipv4, ipv4, ipv4)],
    ['the address family 3', encode(header, ufrag, pwd, fingerprint, [1], [3, 1, 2, 3, 4, 0, 9])],
    ['a candidate missing', encode(header, ufrag, pwd, fingerprint, [1])],
    ['a candidate cut short', encode(header, ufrag, pwd, fingerprint, [1], [1, 1, 2, 3, 4])],
    ['a port cut short', encode(header, ufrag, pwd, fingerprint, [1], [0, 1, 2, 3, 4, 9])],
    ['bytes after the last candidate', encode(header, ufrag, pwd, fingerprint, [1], ipv4, [0])],
  ])('refuses %s', (_, text) => {
    expect(decodeConnectionData(text)).toBeInstanceOf(Invalid);
  });

  it('reads the smallest valid data', () => {
    expect(decodeConnectionData(encode(header, ufrag, pwd, fingerprint, [1], ipv4))).toMatchObject({
      candidates: [{ family: 'ipv4', port: 5000 }],
    });
  });
});

/** This build's versions. */
const OWN = { version: PROTOCOL_VERSION, oldestCompatible: OLDEST_COMPATIBLE };
/** A build whose version is below this build's oldest compatible one. */
const OLDER = { version: OLDEST_COMPATIBLE - 1, oldestCompatible: OLDEST_COMPATIBLE - 1 };
/** A build whose oldest compatible version is above this build's version. */
const NEWER = { version: PROTOCOL_VERSION + 1, oldestCompatible: PROTOCOL_VERSION + 1 };

/** A Chromium offer whose first two bytes are these versions, as another build makes it. */
function offerAt({ version, oldestCompatible }: typeof OWN): string {
  const text = encodeConnectionData(CHROMIUM_OFFER, 'offer');
  const bytes = fromBase64Url(typeof text === 'string' ? text : '') ?? new Uint8Array();
  return toBase64Url(Uint8Array.from([version, oldestCompatible, ...bytes.subarray(2)]));
}

describe('SC-13, DR-09: protocol versions', () => {
  it("isCompatible: each version is at least the other one's oldest compatible", () => {
    expect(isCompatible(OWN, OWN)).toBe(true);
    expect(isCompatible(OWN, OLDER)).toBe(false);
    expect(isCompatible(OWN, NEWER)).toBe(false);
    expect(
      isCompatible(OWN, { version: PROTOCOL_VERSION + 1, oldestCompatible: OLDEST_COMPATIBLE }),
    ).toBe(true);
  });

  it("whoMustUpdate: the side whose version is below the other one's oldest compatible", () => {
    expect(whoMustUpdate(OWN, OLDER)).toBe('other');
    expect(whoMustUpdate(OWN, NEWER)).toBe('own');
  });

  it("encodeRefusal: only this build's two versions and the kind refusal", () => {
    expect(Array.from(fromBase64Url(encodeRefusal()) ?? [])).toEqual([
      PROTOCOL_VERSION,
      OLDEST_COMPATIBLE,
      3,
    ]);
    expect(decodeConnectionData(encodeRefusal())).toEqual({ versions: OWN, kind: 'refusal' });
  });

  it('SC-13: a build refuses connection data whose version is below its OLDEST_COMPATIBLE, and names the other device as the one to update', () => {
    const data = decodeConnectionData(offerAt(OLDER));
    if (data instanceof Invalid) throw new Error(data.reason);
    expect(data.versions).toEqual(OLDER);
    expect(isCompatible(OWN, data.versions)).toBe(false);
    expect(whoMustUpdate(OWN, data.versions)).toBe('other');
  });

  it('SC-13: a version 1 offer, as a slice 4 build makes it, is refused', () => {
    const data = decodeConnectionData(offerAt({ version: 1, oldestCompatible: 1 }));
    if (data instanceof Invalid) throw new Error(data.reason);
    expect(isCompatible(OWN, data.versions)).toBe(false);
  });
});

/** The smallest link data: 3 + 1 + 4 + 1 + 22 + 32 + 1 + 7 = 71 bytes, one IPv4 candidate. */
const SMALLEST = 71;
const bytes = (...parts: number[][]) => toBase64Url(Uint8Array.from(parts.flat()));
const filler = (count: number) => Array.from({ length: count }, (_, at) => at % 251);

describe('SC-13: readVersions checks the frame that every version keeps, before any decoding', () => {
  it('reads the versions of data whose bytes after the third follow an unknown layout', () => {
    const newer = PROTOCOL_VERSION + 1;
    expect(readVersions(bytes([newer, newer, 1], filler(SMALLEST - 3)))).toEqual({
      version: newer,
      oldestCompatible: newer,
    });
    expect(readVersions(bytes([newer, 1, 2], filler(200)))).toEqual({
      version: newer,
      oldestCompatible: 1,
    });
    expect(readVersions(encodeRefusal())).toEqual({
      version: PROTOCOL_VERSION,
      oldestCompatible: OLDEST_COMPATIBLE,
    });
  });

  it.each([
    ['text that is not base64url', 'o=!!'],
    ['digits only', '1234567890'],
    ['a word', 'hello'],
    ['a short token', 'AgIB'],
    [
      'a long foreign base64url text',
      'dGhpcyBpcyBzb21lIGxvbmcgdGV4dCB0aGF0IGlzIG5vdCBhIFFyZXcgY29kZSBhdCBhbGwsIGJ1dCBiYXNlNjR1cmw',
    ],
    ['an oldest compatible version of 0', bytes([2, 0, 1], filler(SMALLEST - 3))],
    ['an oldest compatible version above the version', bytes([2, 3, 1], filler(SMALLEST - 3))],
    ['the kind 0', bytes([2, 2, 0], filler(SMALLEST - 3))],
    ['high bits in the third byte', bytes([2, 2, 0b10001], filler(SMALLEST - 3))],
    ['a refusal with a setup role', bytes([2, 2, 0b0111])],
    ['a refusal of more than three bytes', bytes([2, 2, 3, 0])],
    ['link data under 71 bytes', bytes([2, 2, 1], filler(SMALLEST - 4))],
  ])('is Invalid for %s', (_, text) => {
    expect(readVersions(text)).toBeInstanceOf(Invalid);
  });
});
