import { transportContract } from '@qrew/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from 'vitest/browser';
import { WebRtcTransport } from './web-rtc-transport.ts';

describe('WebRtcTransport', () => {
  afterEach(() => vi.restoreAllMocks());

  it('D-14: creates every RTCPeerConnection without an ICE server', async () => {
    const created = vi.spyOn(window, 'RTCPeerConnection');
    const transport = new WebRtcTransport();
    const offer = await transport.createOffer();
    await new WebRtcTransport().acceptOffer(offer.description);
    await transport.publishesRealAddress();
    expect(created).toHaveBeenCalledTimes(3);
    for (const [configuration] of created.mock.calls) {
      expect(configuration).toEqual({ iceServers: [] });
    }
  });
});

/** An offer shaped by hand with candidates at these addresses, in a documentation range (RFC 5737). */
function offerWith(addresses: readonly string[]): RTCSessionDescription {
  const sdp = [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...addresses.map(
      (address, at) =>
        `a=candidate:${at + 1} 1 udp ${2113937151 - at} ${address} ${50000 + at} typ host generation 0`,
    ),
    'a=ice-ufrag:lJVM',
    'a=ice-pwd:6MQwCFMUiLA6AHHe5vyvV6Qq',
    `a=fingerprint:sha-256 ${Array.from({ length: 32 }, () => '6F').join(':')}`,
    'a=setup:actpass',
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
  return new RTCSessionDescription({ type: 'offer', sdp });
}

const MDNS_NAME = '9bef5adb-1fc4-4cc3-944e-1acd0968e3c9.local';

describe('WebRtcTransport.publishesRealAddress', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['a local address beside a `.local` name', [MDNS_NAME, '192.0.2.10'], true],
    ['a `.local` name only', [MDNS_NAME], false],
    ['no candidate', [], false],
  ])('DR-02: reads a throwaway offer with %s', async (_, addresses, publishes) => {
    // The browser gathers its own candidates; the offer that it reads is the hand-shaped one.
    vi.spyOn(RTCPeerConnection.prototype, 'localDescription', 'get').mockReturnValue(
      offerWith(addresses),
    );
    expect(await new WebRtcTransport().publishesRealAddress()).toBe(publishes);
  });

  it('DR-02: reads the candidates gathered so far when ICE gathering does not complete in time', async () => {
    // As with no network at all, where Chromium never completes gathering.
    vi.spyOn(RTCPeerConnection.prototype, 'iceGatheringState', 'get').mockReturnValue('gathering');
    vi.spyOn(RTCPeerConnection.prototype, 'localDescription', 'get').mockReturnValue(
      offerWith([MDNS_NAME, '192.0.2.10']),
    );
    expect(await new WebRtcTransport().publishesRealAddress()).toBe(true);
  });
});

// The links open in Chromium only on both the devcontainer and the CI runner
// (strategy, Browser adapters): Firefox gathers no ICE candidate, and WebKit
// on Linux links within one page on the runner only.
describe.runIf(server.browser === 'chromium')('in Chromium', () => {
  transportContract('WebRtcTransport', () => ({
    offerer: new WebRtcTransport(),
    answerer: new WebRtcTransport(),
    settle: (until) => until,
    pause: (delay) =>
      new Promise((resolve) => {
        setTimeout(resolve, delay);
      }),
    dispose: () => undefined,
  }));
});
