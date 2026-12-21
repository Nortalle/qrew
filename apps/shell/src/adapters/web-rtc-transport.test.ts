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
    expect(created).toHaveBeenCalledTimes(2);
    for (const [configuration] of created.mock.calls) {
      expect(configuration).toEqual({ iceServers: [] });
    }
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
