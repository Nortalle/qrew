import {
  decodeConnectionData,
  encodeConnectionData,
  Impossible,
  Invalid,
  type LinkFailure,
  type LinkId,
  type Opened,
  type Transport,
  type TransportListener,
} from '@qrew/core';

/** No STUN or TURN server: devices reach each other on the local network only (D-14). */
const CONFIGURATION: RTCConfiguration = { iceServers: [] };

/** How often the answerer looks for the other end's first connectivity check, in milliseconds. */
const CHECKS_POLL = 200;
/**
 * How long a throwaway offer's ICE gathering may take before the candidates
 * gathered so far decide (DR-02): with no network at all, Chromium never
 * completes it, and the session would never be created. Gathering host
 * candidates took 0.2 s in the devcontainer.
 */
const THROWAWAY_GATHERING_LIMIT = 2000;

interface Link {
  readonly connection: RTCPeerConnection;
  readonly channel: RTCDataChannel;
  /** The offerer has the answer, or this end is the answerer. */
  answered: boolean;
  checking: boolean;
  /** Its ICE failure was reported, once. */
  failed: boolean;
  poll?: ReturnType<typeof setInterval>;
}

/** Transport port over native WebRTC: one data channel per link, non-trickle ICE. */
export class WebRtcTransport implements Transport {
  private readonly links = new Map<number, Link>();
  private listener: TransportListener | undefined;
  private nextLink = 1;

  listen(listener: TransportListener): void {
    this.listener = listener;
  }

  async createOffer(): Promise<Opened> {
    const { link, connection } = this.open(false);
    await connection.setLocalDescription(await connection.createOffer());
    return { link, description: await gathered(connection) };
  }

  async acceptOffer(description: string): Promise<Opened> {
    const { link, connection } = this.open(true);
    await connection.setRemoteDescription({ type: 'offer', sdp: description });
    await connection.setLocalDescription(await connection.createAnswer());
    this.watchChecks(link);
    return { link, description: await gathered(connection) };
  }

  acceptAnswer(link: LinkId, description: string): void {
    const found = this.links.get(link.value);
    if (found === undefined) return;
    found.answered = true;
    void found.connection.setRemoteDescription({ type: 'answer', sdp: description }).then(() => {
      this.checkingIfStarted(link);
      return undefined;
    });
  }

  send(link: LinkId, bytes: Uint8Array): void {
    this.links.get(link.value)?.channel.send(new Uint8Array(bytes));
  }

  close(link: LinkId): void {
    this.links.get(link.value)?.channel.close();
  }

  /**
   * From a throwaway offer, never from an answer: Firefox for Android puts
   * local addresses in its answers but only `.local` names in its offers
   * (spike H-03, DR-02). The offer opens no link and its connection closes.
   */
  async publishesRealAddress(): Promise<boolean> {
    const connection = new RTCPeerConnection(CONFIGURATION);
    try {
      connection.createDataChannel('qrew', { negotiated: true, id: 0 });
      await connection.setLocalDescription(await connection.createOffer());
      return carriesRealAddress(await gatheredWithin(connection, THROWAWAY_GATHERING_LIMIT));
    } finally {
      connection.close();
    }
  }

  /**
   * Why the link did not open (design README, Local network access denied):
   * the permission local-network denied gives localNetworkDenied; any other
   * state, or a browser that does not know the name, failed checks. The
   * legacy name local-network-access is never queried: it crashes the
   * renderer of older Chrome versions.
   */
  async whyNotOpen(_link: LinkId): Promise<LinkFailure> {
    try {
      // The name is newer than TypeScript's PermissionName.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const descriptor = { name: 'local-network' } as unknown as PermissionDescriptor;
      const { state } = await navigator.permissions.query(descriptor);
      return state === 'denied' ? 'localNetworkDenied' : 'checksFailed';
    } catch {
      return 'checksFailed';
    }
  }

  private open(answered: boolean): { link: LinkId; connection: RTCPeerConnection } {
    const link = { value: this.nextLink++ };
    const connection = new RTCPeerConnection(CONFIGURATION);
    // Both ends create the same negotiated channel, so neither waits for the other's.
    const channel = connection.createDataChannel('qrew', { negotiated: true, id: 0 });
    channel.binaryType = 'arraybuffer';
    connection.addEventListener('iceconnectionstatechange', () => {
      this.checkingIfStarted(link);
      this.failedIfSo(link);
    });
    channel.addEventListener('open', () => {
      this.checking(link);
      this.listener?.linkOpen(link);
    });
    channel.addEventListener('message', ({ data }: MessageEvent<ArrayBuffer>) =>
      this.listener?.message(link, new Uint8Array(data)),
    );
    channel.addEventListener('close', () => {
      clearInterval(this.links.get(link.value)?.poll);
      this.links.delete(link.value);
      connection.close();
      this.listener?.linkClosed(link);
    });
    this.links.set(link.value, { connection, channel, answered, checking: false, failed: false });
    return { link, connection };
  }

  /** ICE failed before the link opened: reported once, with why (SC-14, R-15). */
  private failedIfSo(link: LinkId): void {
    const found = this.links.get(link.value);
    if (found === undefined || found.failed || found.connection.iceConnectionState !== 'failed') {
      return;
    }
    found.failed = true;
    void this.whyNotOpen(link).then((reason) => {
      if (this.links.has(link.value)) this.listener?.linkFailed(link, reason);
      return undefined;
    });
  }

  /** The offerer's checks with the answerer start once it has the answer: its ICE state "checking". */
  private checkingIfStarted(link: LinkId): void {
    const found = this.links.get(link.value);
    if (found === undefined || found.poll !== undefined || !found.answered) return;
    const state = found.connection.iceConnectionState;
    if (state !== 'new' && state !== 'closed') this.checking(link);
  }

  /**
   * The answerer's ICE state is "checking" as soon as it answers, long before
   * the other end reads its answer: its checks with the other end start with
   * the first check that it receives from it (DR-04).
   */
  private watchChecks(link: LinkId): void {
    const found = this.links.get(link.value);
    if (found === undefined) return;
    found.poll = setInterval(() => void this.lookForChecks(link, found.connection), CHECKS_POLL);
  }

  private async lookForChecks(link: LinkId, connection: RTCPeerConnection): Promise<void> {
    if (checksReceived(await connection.getStats(), connection)) this.checking(link);
  }

  /** Reports the link's checks once, before it opens. */
  private checking(link: LinkId): void {
    const found = this.links.get(link.value);
    if (found === undefined || found.checking) return;
    found.checking = true;
    clearInterval(found.poll);
    this.listener?.linkChecking(link);
  }
}

/**
 * A connectivity check received from the other end. A browser that counts no
 * requests received gives its ICE state "connected" as the first sign.
 */
function checksReceived(stats: RTCStatsReport, connection: RTCPeerConnection): boolean {
  let counted = false;
  let received = false;
  stats.forEach((report: Partial<RTCIceCandidatePairStats>) => {
    if (report.type !== 'candidate-pair' || report.requestsReceived === undefined) return;
    counted = true;
    if (report.requestsReceived > 0) received = true;
  });
  const state = connection.iceConnectionState;
  return received || (!counted && (state === 'connected' || state === 'completed'));
}

/**
 * Whether the connection data of an offer, as a forwarded handshake carries
 * them, hold a local address and not only `.local` names (DR-02).
 */
function carriesRealAddress(offer: string): boolean {
  const text = encodeConnectionData(offer, 'offer');
  // An offer without a UDP host candidate cannot be carried at all.
  if (text instanceof Impossible) return false;
  const data = decodeConnectionData(text);
  if (data instanceof Invalid || data.kind === 'refusal') return false;
  return data.candidates.some(({ family }) => family !== 'mdns');
}

/** The local description once ICE gathering is complete, or with the candidates gathered within the limit. */
async function gatheredWithin(connection: RTCPeerConnection, limit: number): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve(connection.localDescription?.sdp ?? ''), limit);
  });
  try {
    return await Promise.race([gathered(connection), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The local description once ICE gathering is complete: candidates are never trickled (D-14). */
function gathered(connection: RTCPeerConnection): Promise<string> {
  return new Promise((resolve) => {
    const done = () => {
      if (connection.iceGatheringState !== 'complete') return;
      connection.removeEventListener('icegatheringstatechange', done);
      resolve(connection.localDescription?.sdp ?? '');
    };
    connection.addEventListener('icegatheringstatechange', done);
    done();
  });
}
