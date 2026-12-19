// Throwaway spike code. Reduces a data-channel-only SDP to the fields needed to
// rebuild it, and rebuilds it. Falls back to the full SDP, deflated, when the
// SDP has something the reduced form cannot carry.

const KIND = { offer: 1, answer: 2 };
const SETUP = ['actpass', 'active', 'passive'];
const RAW_FLAG = 0x10;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function parseSdp(sdp) {
  const lines = sdp.split(/\r?\n/);
  const get = (prefix) => lines.find((l) => l.startsWith(prefix))?.slice(prefix.length);
  const fingerprint = get('a=fingerprint:');
  const mid = get('a=mid:');
  const candidates = [];
  let dropped = 0;
  for (const line of lines) {
    if (!line.startsWith('a=candidate:')) continue;
    const parts = line.slice('a=candidate:'.length).split(' ');
    const [, component, protocol, , address, port, , type] = parts;
    const parsed =
      component === '1' && protocol.toLowerCase() === 'udp' && type === 'host'
        ? parseAddress(address)
        : null;
    if (parsed) candidates.push({ ...parsed, port: Number(port) });
    else dropped++;
  }
  return {
    ufrag: get('a=ice-ufrag:'),
    pwd: get('a=ice-pwd:'),
    fingerprint,
    setup: get('a=setup:'),
    mid,
    candidates,
    dropped,
  };
}

function parseAddress(address) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(address)) {
    return { family: 0, bytes: Uint8Array.from(address.split('.').map(Number)), address };
  }
  const mdns = address.match(
    /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i,
  );
  if (mdns) return { family: 2, bytes: hexToBytes(mdns.slice(1).join('')), address };
  if (address.includes(':') && !address.includes('%')) {
    const bytes = ipv6ToBytes(address);
    if (bytes) return { family: 1, bytes, address };
  }
  return null;
}

function ipv6ToBytes(address) {
  const [head, tail] = address.split('::');
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail !== '' ? tail.split(':') : [];
  const missing = 8 - h.length - t.length;
  if (missing < 0 || (tail === undefined && missing !== 0)) return null;
  const groups = [...h, ...Array(missing).fill('0'), ...t];
  const bytes = new Uint8Array(16);
  groups.forEach((g, i) => {
    const v = parseInt(g, 16);
    bytes[i * 2] = v >> 8;
    bytes[i * 2 + 1] = v & 0xff;
  });
  return bytes;
}

function bytesToAddress(family, bytes) {
  if (family === 0) return Array.from(bytes).join('.');
  const hex = bytesToHex(bytes);
  if (family === 2) {
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}.local`;
  }
  return hex
    .match(/.{4}/g)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':');
}

const ADDRESS_LENGTH = [4, 16, 16];

/** Encodes an SDP for a QR code. Returns { payload, reduced, info }. */
export async function encodeSdp(sdp, kind, peerId) {
  const p = parseSdp(sdp);
  const reducible =
    p.ufrag &&
    p.pwd &&
    p.fingerprint?.startsWith('sha-256 ') &&
    SETUP.includes(p.setup) &&
    p.mid === '0' &&
    p.candidates.length > 0;
  const info = {
    sdpBytes: textEncoder.encode(sdp).length,
    candidates: p.candidates.map((c) => ['ipv4', 'ipv6', 'mdns'][c.family]),
    droppedCandidates: p.dropped,
  };
  let bytes;
  if (reducible) {
    const ufrag = textEncoder.encode(p.ufrag);
    const pwd = textEncoder.encode(p.pwd);
    const fp = hexToBytes(p.fingerprint.slice('sha-256 '.length).replaceAll(':', ''));
    const cands = p.candidates.slice(0, 8);
    const parts = [
      Uint8Array.of(KIND[kind], SETUP.indexOf(p.setup)),
      hexToBytes(peerId),
      Uint8Array.of(ufrag.length),
      ufrag,
      Uint8Array.of(pwd.length),
      pwd,
      fp,
      Uint8Array.of(cands.length),
      ...cands.map((c) =>
        concat(Uint8Array.of(c.family), c.bytes, Uint8Array.of(c.port >> 8, c.port & 0xff)),
      ),
    ];
    bytes = concat(...parts);
  } else {
    const deflated = await deflate(textEncoder.encode(sdp));
    bytes = concat(Uint8Array.of(KIND[kind] | RAW_FLAG, 0), hexToBytes(peerId), deflated);
  }
  info.reduced = reducible;
  info.payloadBytes = bytes.length;
  return { payload: toBase64Url(bytes), info };
}

/** Decodes a QR payload. Returns { kind, peerId, sdp, reduced }. */
export async function decodeSdp(payload) {
  const bytes = fromBase64Url(payload);
  const raw = (bytes[0] & RAW_FLAG) !== 0;
  const kind = (bytes[0] & 0x0f) === KIND.offer ? 'offer' : 'answer';
  const peerId = bytesToHex(bytes.slice(2, 6));
  if (raw) {
    const sdp = textDecoder.decode(await inflate(bytes.slice(6)));
    return { kind, peerId, sdp, reduced: false };
  }
  const setup = SETUP[bytes[1]];
  let i = 6;
  const take = (n) => bytes.slice(i, (i += n));
  const ufrag = textDecoder.decode(take(bytes[i++]));
  const pwd = textDecoder.decode(take(bytes[i++]));
  const fp = bytesToHex(take(32)).toUpperCase().match(/../g).join(':');
  const count = bytes[i++];
  const candidates = [];
  for (let n = 0; n < count; n++) {
    const family = bytes[i++];
    const address = bytesToAddress(family, take(ADDRESS_LENGTH[family]));
    const port = (bytes[i] << 8) | bytes[i + 1];
    i += 2;
    candidates.push(`a=candidate:${n + 1} 1 udp ${2122260223 - n} ${address} ${port} typ host`);
  }
  const sessionId = Math.floor(Math.random() * 1e15);
  const sdp =
    [
      'v=0',
      `o=- ${sessionId} 2 IN IP4 127.0.0.1`,
      's=-',
      't=0 0',
      'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      `a=fingerprint:sha-256 ${fp}`,
      `a=setup:${setup}`,
      'a=mid:0',
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      ...candidates,
      'a=end-of-candidates',
    ].join('\r\n') + '\r\n';
  return { kind, peerId, sdp, reduced: true };
}

function concat(...arrays) {
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrays) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}

function hexToBytes(hex) {
  return Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const s = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
