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

// Temporary trial on the CI runner (strategy, Browser adapters): the contract
// runs in every engine once, then this commit is reverted.
describe(`in ${server.browser} (trial)`, () => {
  transportContract('WebRtcTransport', () => ({
    offerer: new WebRtcTransport(),
    answerer: new WebRtcTransport(),
    settle: (until) => until,
    dispose: () => undefined,
  }));
});
