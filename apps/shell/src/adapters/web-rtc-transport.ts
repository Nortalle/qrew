import type { LinkId, Opened, Transport, TransportListener } from '@qrew/core';

/** No STUN or TURN server: devices reach each other on the local network only (D-14). */
const CONFIGURATION: RTCConfiguration = { iceServers: [] };

interface Link {
  readonly connection: RTCPeerConnection;
  readonly channel: RTCDataChannel;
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
    const { link, connection } = this.open();
    await connection.setLocalDescription(await connection.createOffer());
    return { link, description: await gathered(connection) };
  }

  async acceptOffer(description: string): Promise<Opened> {
    const { link, connection } = this.open();
    await connection.setRemoteDescription({ type: 'offer', sdp: description });
    await connection.setLocalDescription(await connection.createAnswer());
    return { link, description: await gathered(connection) };
  }

  acceptAnswer(link: LinkId, description: string): void {
    void this.links
      .get(link.value)
      ?.connection.setRemoteDescription({ type: 'answer', sdp: description });
  }

  send(link: LinkId, bytes: Uint8Array): void {
    this.links.get(link.value)?.channel.send(new Uint8Array(bytes));
  }

  close(link: LinkId): void {
    this.links.get(link.value)?.channel.close();
  }

  private open(): { link: LinkId; connection: RTCPeerConnection } {
    const link = { value: this.nextLink++ };
    const connection = new RTCPeerConnection(CONFIGURATION);
    // Both ends create the same negotiated channel, so neither waits for the other's.
    const channel = connection.createDataChannel('qrew', { negotiated: true, id: 0 });
    channel.binaryType = 'arraybuffer';
    connection.addEventListener('iceconnectionstatechange', () => {
      if (connection.iceConnectionState === 'checking') this.listener?.linkChecking(link);
    });
    channel.addEventListener('open', () => this.listener?.linkOpen(link));
    channel.addEventListener('message', ({ data }: MessageEvent<ArrayBuffer>) =>
      this.listener?.message(link, new Uint8Array(data)),
    );
    channel.addEventListener('close', () => {
      this.links.delete(link.value);
      connection.close();
      this.listener?.linkClosed(link);
    });
    this.links.set(link.value, { connection, channel });
    return { link, connection };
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
