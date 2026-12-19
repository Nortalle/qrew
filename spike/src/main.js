// Throwaway spike code: first QR handshake, forwarded handshakes, heartbeats,
// background survival and a 7-link load test. Every measurement goes to a log
// that each device can send to the others and download as JSON.

import { generate, correction } from 'lean-qr';
import QrScanner from 'qr-scanner';
import { encodeSdp, decodeSdp, parseSdp } from './sdp.js';

const $ = (id) => document.getElementById(id);
const randomHex = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

// ---------- Device identity and log ----------

const me = {
  id: sessionStorage.getItem('spike-id') || randomHex(4),
  name: localStorage.getItem('spike-name') || '',
  ua: navigator.userAgent,
};
sessionStorage.setItem('spike-id', me.id);
$('my-id').textContent = me.id;
$('my-name').value = me.name;
$('my-name').addEventListener('change', (e) => {
  me.name = e.target.value.trim();
  localStorage.setItem('spike-name', me.name);
  log('name', { name: me.name });
});

const LOG_KEY = 'spike-log';
let entries = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
const received = new Map(); // device id -> { name, ua, entries }

function log(ev, data = {}) {
  const entry = { t: Date.now(), p: Math.round(performance.now()), dev: me.id, ev, ...data };
  entries.push(entry);
  if (entries.length > 5000) entries = entries.slice(-5000);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(entries));
  } catch {
    // Storage full: keep the log in memory only.
  }
  const line = `${new Date(entry.t).toISOString().slice(11, 23)} ${ev} ${JSON.stringify(data)}\n`;
  $('log').textContent = line + $('log').textContent.slice(0, 20000);
  $('log-info').textContent =
    `${entries.length} entries in my log, logs received from ${received.size} device(s)`;
}

function status(text) {
  $('status').textContent = text;
}

log('page-load', {
  ua: me.ua,
  url: location.origin + location.pathname,
  hasOffer: location.hash.includes('o='),
  fragmentLength: location.hash.length,
  standalone: matchMedia('(display-mode: standalone)').matches,
  referrer: document.referrer,
});

for (const type of [
  'visibilitychange',
  'pagehide',
  'pageshow',
  'freeze',
  'resume',
  'online',
  'offline',
]) {
  const target = ['online', 'offline', 'pagehide', 'pageshow'].includes(type) ? window : document;
  target.addEventListener(type, () => log(type, { visibility: document.visibilityState }));
}

// ---------- Peer connections ----------

const peers = new Map(); // id -> peer
const pendingForwarded = new Map(); // id -> { pc, t0 }
let pendingQr = null; // { pc, channel, role, t0 }

function newPeerConnection(label) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  pc.addEventListener('connectionstatechange', () =>
    log('pc-state', { label, state: pc.connectionState }),
  );
  pc.addEventListener('iceconnectionstatechange', () =>
    log('ice-state', { label, state: pc.iceConnectionState }),
  );
  pc.addEventListener('connectionstatechange', () => {
    if (['connected', 'failed'].includes(pc.connectionState)) logIceStats(label, pc);
  });
  const channel = pc.createDataChannel('qrew', { negotiated: true, id: 0 });
  return { pc, channel };
}

function candidateKinds(sdp) {
  return parseSdp(sdp).candidates.map((c) => ['ipv4', 'ipv6', 'mdns'][c.family]);
}

/** Logs every candidate pair the browser tried: what it says about reachability. */
async function logIceStats(label, pc) {
  try {
    const stats = await pc.getStats();
    const byId = new Map([...stats.values()].map((r) => [r.id, r]));
    const describe = (c) =>
      c &&
      `${c.candidateType}:${/\.local$/.test(c.address ?? c.ip ?? '') ? 'mdns' : (c.address ?? c.ip ?? '?').includes(':') ? 'ipv6' : 'ipv4'}`;
    const pairs = [...stats.values()]
      .filter((r) => r.type === 'candidate-pair')
      .map((r) => ({
        state: r.state,
        nominated: r.nominated,
        local: describe(byId.get(r.localCandidateId)),
        remote: describe(byId.get(r.remoteCandidateId)),
        requestsSent: r.requestsSent,
        responsesReceived: r.responsesReceived,
        requestsReceived: r.requestsReceived,
      }));
    log('ice-stats', { label, state: pc.connectionState, pairs });
  } catch (error) {
    log('ice-stats-error', { label, message: String(error) });
  }
}

function gatheringComplete(pc, timeoutMs = 4000) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        resolve(true);
      }
    });
  });
}

async function cameraPermission() {
  try {
    return (await navigator.permissions.query({ name: 'camera' })).state;
  } catch {
    return 'unknown';
  }
}

function addPeer({ id, pc, channel, via, t0 }) {
  const peer = {
    id,
    name: '',
    ua: '',
    pc,
    channel,
    via,
    state: 'open',
    lastHb: 0,
    maxGap: 0,
    rtts: [],
    seq: 0,
  };
  peers.set(id, peer);
  channel.addEventListener('message', (e) => onMessage(peer, e.data));
  channel.addEventListener('close', () => {
    peer.state = 'closed';
    log('channel-close', { peer: id });
    render();
  });
  log('link-open', { peer: id, via, ms: Math.round(performance.now() - t0) });
  send(peer, { t: 'hello', id: me.id, name: me.name, ua: me.ua });
  announcePeers();
  render();
}

function whenOpen(channel, callback) {
  if (channel.readyState === 'open') callback();
  else channel.addEventListener('open', callback, { once: true });
}

function send(peer, message) {
  if (peer.channel.readyState === 'open') peer.channel.send(JSON.stringify(message));
}

function announcePeers() {
  const ids = [...peers.values()].filter((p) => p.state === 'open').map((p) => p.id);
  for (const peer of peers.values()) send(peer, { t: 'peers', ids });
}

// ---------- First QR handshake ----------

const qrCanvas = $('qr');

function showQr(text, label) {
  const code = generate(text, { minCorrectionLevel: correction.M });
  code.toCanvas(qrCanvas, { padX: 4, padY: 4 });
  qrCanvas.hidden = false;
  qrCanvas.dataset.text = text; // read by local tests
  const version = (code.size - 17) / 4;
  $('qr-info').textContent = `${label}: ${text.length} characters, QR version ${version}`;
  return version;
}

function hideQr() {
  qrCanvas.hidden = true;
  $('qr-info').textContent = '';
}

$('show-offer').addEventListener('click', async () => {
  cancel();
  const t0 = performance.now();
  const { pc, channel } = newPeerConnection('qr-offer');
  await pc.setLocalDescription(await pc.createOffer());
  const complete = await gatheringComplete(pc);
  const { payload, info } = await encodeSdp(pc.localDescription.sdp, 'offer', me.id);
  const delay = $('delay').value;
  const url = `${location.origin}${location.pathname}#o=${payload}${delay !== '0' ? `&d=${delay}` : ''}`;
  const version = showQr(url, 'Offer URL');
  log('offer-shown', {
    ...info,
    gatheringComplete: complete,
    urlLength: url.length,
    qrVersion: version,
    delay: Number(delay),
    camera: await cameraPermission(),
    ms: Math.round(performance.now() - t0),
  });
  pendingQr = { pc, channel, role: 'offerer', t0 };
  status(
    'Offer shown. Scan it with the other device, then press "Scan a code" here to read its answer.',
  );
});

async function answerOffer(payload, delaySeconds, source) {
  cancel();
  const t0 = performance.now();
  let offer;
  try {
    offer = await decodeSdp(payload);
  } catch (error) {
    log('offer-decode-error', { message: String(error), source });
    status('Could not read this offer.');
    return;
  }
  const { pc, channel } = newPeerConnection('qr-answer');
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
  } catch (error) {
    log('offer-rejected', { message: String(error), reduced: offer.reduced, source });
    status(`The browser rejected the offer: ${error.message}`);
    return;
  }
  await pc.setLocalDescription(await pc.createAnswer());
  const complete = await gatheringComplete(pc);
  const { payload: answer, info } = await encodeSdp(pc.localDescription.sdp, 'answer', me.id);
  pendingQr = { pc, channel, role: 'answerer', t0 };
  whenOpen(channel, () => {
    if (pendingQr?.pc !== pc) return;
    pendingQr = null;
    hideQr();
    status('Linked.');
    addPeer({ id: offer.peerId, pc, channel, via: 'qr-answerer', t0 });
  });
  log('offer-applied', {
    remoteCandidates: candidateKinds(offer.sdp),
    from: offer.peerId,
    reduced: offer.reduced,
    source,
    ms: Math.round(performance.now() - t0),
  });
  for (let left = delaySeconds; left > 0; left--) {
    if (pendingQr?.pc !== pc) return;
    status(`Answer ready, shown in ${left} s (delay test)…`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (pendingQr?.pc !== pc || channel.readyState === 'open') return;
  const version = showQr(answer, 'Answer');
  log('answer-shown', {
    ...info,
    gatheringComplete: complete,
    qrVersion: version,
    delay: delaySeconds,
    camera: await cameraPermission(),
    ms: Math.round(performance.now() - t0),
  });
  status('Answer shown. Scan it with the device that showed the offer.');
}

async function applyAnswer(payload) {
  const pending = pendingQr;
  if (!pending || pending.role !== 'offerer') {
    status('Show an offer first.');
    return;
  }
  const answer = await decodeSdp(payload);
  try {
    await pending.pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
  } catch (error) {
    log('answer-rejected', { message: String(error), reduced: answer.reduced });
    status(`The browser rejected the answer: ${error.message}`);
    return;
  }
  const tAnswer = performance.now();
  log('answer-applied', {
    remoteCandidates: candidateKinds(answer.sdp),
    from: answer.peerId,
    reduced: answer.reduced,
    ms: Math.round(tAnswer - pending.t0),
  });
  hideQr();
  status('Answer read, opening the link…');
  const timer = setTimeout(() => {
    if (pending.channel.readyState !== 'open') {
      log('link-failed', { peer: answer.peerId, afterAnswerMs: 15000 });
      status('No link after 15 s.');
    }
  }, 15000);
  whenOpen(pending.channel, () => {
    clearTimeout(timer);
    pendingQr = null;
    log('link-after-answer', { peer: answer.peerId, ms: Math.round(performance.now() - tAnswer) });
    status('Linked.');
    addPeer({
      id: answer.peerId,
      pc: pending.pc,
      channel: pending.channel,
      via: 'qr-offerer',
      t0: pending.t0,
    });
  });
}

// ---------- Scanner ----------

let scanner = null;

$('scan').addEventListener('click', async () => {
  stopScanner();
  const video = $('video');
  video.hidden = false;
  const t0 = performance.now();
  scanner = new QrScanner(
    video,
    (result) => {
      const ms = Math.round(performance.now() - t0);
      stopScanner();
      log('scan', { ms, length: result.data.length });
      handleCode(result.data);
    },
    { returnDetailedScanResult: true, highlightScanRegion: true, preferredCamera: 'environment' },
  );
  try {
    await scanner.start();
    log('camera-started', { camera: await cameraPermission() });
    status('Point the camera at the other device’s code.');
  } catch (error) {
    log('camera-error', { message: String(error) });
    status(`Camera error: ${error}`);
    stopScanner();
  }
});

/** Handles the text of a code, read by the scanner or pasted in a local test. */
function handleCode(text) {
  const fragment = text.includes('#') ? text.slice(text.indexOf('#') + 1) : null;
  const params = fragment ? new URLSearchParams(fragment) : null;
  if (params?.get('o'))
    answerOffer(params.get('o'), Number(params.get('d') || 0), 'in-page-scanner');
  else applyAnswer(text);
}
window.spikeHandleCode = handleCode; // local tests only

function stopScanner() {
  if (scanner) {
    scanner.stop();
    scanner.destroy();
    scanner = null;
  }
  $('video').hidden = true;
}

function cancel() {
  stopScanner();
  hideQr();
  if (pendingQr && pendingQr.channel.readyState !== 'open') pendingQr.pc.close();
  pendingQr = null;
  status('');
}
$('cancel').addEventListener('click', cancel);

// ---------- Messages, forwarded handshakes ----------

function onMessage(peer, data) {
  const m = JSON.parse(data);
  switch (m.t) {
    case 'hello':
      Object.assign(peer, { name: m.name, ua: m.ua });
      render();
      break;
    case 'hb': {
      const now = performance.now();
      if (peer.lastHb) {
        const gap = now - peer.lastHb;
        peer.maxGap = Math.max(peer.maxGap, gap);
        if (gap > 2500) log('hb-gap', { peer: peer.id, ms: Math.round(gap) });
      }
      peer.lastHb = now;
      send(peer, { t: 'hb-ack', ts: m.ts });
      break;
    }
    case 'hb-ack':
      peer.rtts.push(performance.now() - m.ts);
      if (peer.rtts.length > 60) peer.rtts.shift();
      break;
    case 'peers':
      for (const id of m.ids) maybeStartForwarded(id, peer);
      break;
    case 'relay':
      if (m.to !== me.id) {
        const next = peers.get(m.to);
        if (next) send(next, m);
        else log('relay-no-route', { to: m.to });
      } else onForwarded(m, peer);
      break;
    case 'log': {
      // Sent in parts: a data channel message may be limited to 64 KB.
      const previous = m.part === 0 ? [] : (received.get(m.from)?.entries ?? []);
      received.set(m.from, { name: m.name, ua: m.ua, entries: previous.concat(m.entries) });
      if (m.last)
        log('log-received', { from: m.from, entries: previous.length + m.entries.length });
      break;
    }
    case 'stress-offer':
      onStressOffer(peer, m);
      break;
    case 'stress-answer':
      stress.get(m.index)?.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      break;
  }
}

async function maybeStartForwarded(id, via) {
  if (id === me.id || peers.has(id) || pendingForwarded.has(id) || me.id > id) return;
  const t0 = performance.now();
  const { pc, channel } = newPeerConnection(`fwd-${id}`);
  pendingForwarded.set(id, { pc, t0 });
  log('fwd-start', { peer: id, via: via.id });
  whenOpen(channel, () => {
    pendingForwarded.delete(id);
    addPeer({ id, pc, channel, via: 'forwarded', t0 });
  });
  await pc.setLocalDescription(await pc.createOffer());
  await gatheringComplete(pc);
  send(via, { t: 'relay', to: id, from: me.id, kind: 'offer', sdp: pc.localDescription.sdp });
}

async function onForwarded(m, via) {
  if (m.kind === 'offer') {
    const t0 = performance.now();
    const { pc, channel } = newPeerConnection(`fwd-${m.from}`);
    pendingForwarded.set(m.from, { pc, t0 });
    log('fwd-offer-received', { peer: m.from, via: via.id });
    whenOpen(channel, () => {
      pendingForwarded.delete(m.from);
      addPeer({ id: m.from, pc, channel, via: 'forwarded', t0 });
    });
    await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await gatheringComplete(pc);
    send(via, {
      t: 'relay',
      to: m.from,
      from: me.id,
      kind: 'answer',
      sdp: pc.localDescription.sdp,
    });
  } else if (m.kind === 'answer') {
    await pendingForwarded.get(m.from)?.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
  }
}

// ---------- Heartbeats ----------

setInterval(() => {
  for (const peer of peers.values())
    send(peer, { t: 'hb', seq: peer.seq++, ts: performance.now() });
  render();
}, 1000);

// ---------- Load test: 6 extra links plus the existing one, 10 messages/s each ----------

const stress = new Map(); // index -> { pc, channel, sent, rtts }
const STRESS_LINKS = 6;
const STRESS_SECONDS = 120;
const PADDING = 'x'.repeat(150);

function stressChannel(channel, stats) {
  channel.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'ping') channel.send(JSON.stringify({ t: 'pong', ts: m.ts }));
    else if (m.t === 'pong') stats.rtts.push(performance.now() - m.ts);
  });
}

async function startStress(peer) {
  log('stress-start', { peer: peer.id, links: STRESS_LINKS + 1, seconds: STRESS_SECONDS });
  const channels = [];
  for (let index = 0; index < STRESS_LINKS; index++) {
    const { pc, channel } = newPeerConnection(`stress-${index}`);
    const stats = { sent: 0, rtts: [] };
    stress.set(index, { pc, channel, ...stats });
    stressChannel(channel, stress.get(index));
    await pc.setLocalDescription(await pc.createOffer());
    await gatheringComplete(pc);
    send(peer, { t: 'stress-offer', index, sdp: pc.localDescription.sdp });
    channels.push(stress.get(index));
  }
  const main = { channel: peer.channel, sent: 0, rtts: [] };
  peer.channel.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'pong') main.rtts.push(performance.now() - m.ts);
  });
  channels.push(main);
  await new Promise((r) => setTimeout(r, 3000));
  const opened = channels.filter((c) => c.channel.readyState === 'open').length;
  log('stress-links-open', { opened, expected: STRESS_LINKS + 1 });
  const timer = setInterval(() => {
    for (const c of channels) {
      if (c.channel.readyState !== 'open') continue;
      c.channel.send(JSON.stringify({ t: 'ping', ts: performance.now(), pad: PADDING }));
      c.sent++;
    }
  }, 100);
  setTimeout(() => {
    clearInterval(timer);
    setTimeout(() => {
      const rtts = channels.flatMap((c) => c.rtts).sort((a, b) => a - b);
      const sent = channels.reduce((n, c) => n + c.sent, 0);
      const pct = (q) => Math.round(rtts[Math.floor(q * (rtts.length - 1))] ?? -1);
      log('stress-result', {
        opened,
        sent,
        received: rtts.length,
        lost: sent - rtts.length,
        medianMs: pct(0.5),
        p95Ms: pct(0.95),
        maxMs: pct(1),
      });
      for (const s of stress.values()) s.pc.close();
      stress.clear();
      status('Load test finished, see the log.');
    }, 2000);
  }, STRESS_SECONDS * 1000);
  status(`Load test running for ${STRESS_SECONDS} s…`);
}

async function onStressOffer(peer, m) {
  const { pc, channel } = newPeerConnection(`stress-in-${m.index}`);
  stressChannel(channel, { rtts: [] });
  await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gatheringComplete(pc);
  send(peer, { t: 'stress-answer', index: m.index, sdp: pc.localDescription.sdp });
  if (m.index === 0) {
    // Also answer pings on the existing link.
    peer.channel.addEventListener('message', (e) => {
      const x = JSON.parse(e.data);
      if (x.t === 'ping') peer.channel.send(JSON.stringify({ t: 'pong', ts: x.ts }));
    });
  }
}

// ---------- Rendering ----------

function render() {
  const now = performance.now();
  const rows = [...peers.values()].map((p) => {
    const sorted = [...p.rtts].sort((a, b) => a - b);
    const median = sorted.length ? `${Math.round(sorted[Math.floor(sorted.length / 2)])} ms` : '–';
    const last = p.lastHb ? `${((now - p.lastHb) / 1000).toFixed(1)} s` : '–';
    return `<tr><td>${escapeHtml(p.name || p.id)}</td><td>${p.via}</td><td>${p.state}</td><td>${median}</td><td>${last}</td><td>${(p.maxGap / 1000).toFixed(1)} s</td><td><button data-stress="${p.id}">Load test</button></td></tr>`;
  });
  $('peers').innerHTML = rows.join('') || '<tr><td colspan="7">No participant yet</td></tr>';
}

$('peers').addEventListener('click', (e) => {
  const id = e.target.dataset?.stress;
  if (id && peers.get(id)) startStress(peers.get(id));
});

function escapeHtml(text) {
  return text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
}

// ---------- Log actions ----------

$('add-note').addEventListener('click', () => {
  const text = $('note').value.trim();
  if (text) log('note', { text });
  $('note').value = '';
});

$('send-log').addEventListener('click', () => {
  const size = 200;
  for (const peer of peers.values()) {
    for (let start = 0, part = 0; start < Math.max(entries.length, 1); start += size, part++) {
      const last = start + size >= entries.length;
      send(peer, {
        t: 'log',
        from: me.id,
        name: me.name,
        ua: me.ua,
        part,
        last,
        entries: entries.slice(start, start + size),
      });
    }
  }
  log('log-sent', { to: [...peers.keys()] });
});

$('download-log').addEventListener('click', () => {
  const devices = { [me.id]: { name: me.name, ua: me.ua, entries } };
  for (const [id, value] of received) devices[id] = value;
  const blob = new Blob(
    [JSON.stringify({ exportedAt: new Date().toISOString(), devices }, null, 1)],
    {
      type: 'application/json',
    },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `spike-log-${new Date().toISOString().slice(0, 19).replaceAll(':', '')}.json`;
  a.click();
});

$('clear-log').addEventListener('click', () => {
  entries = [];
  localStorage.removeItem(LOG_KEY);
  $('log').textContent = '';
  log('log-cleared');
});

// ---------- Start: offer in the URL fragment ----------

render();
const params = new URLSearchParams(location.hash.slice(1));
if (params.get('o')) {
  const payload = params.get('o');
  const delay = Number(params.get('d') || 0);
  history.replaceState(null, '', location.pathname);
  answerOffer(payload, delay, 'url-fragment');
}
