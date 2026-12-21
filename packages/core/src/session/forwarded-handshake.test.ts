import { describe, expect, it, type MockInstance, vi } from 'vitest';
import type { Opened } from '../ports/transport.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { decodeUtf8 } from '../protocol/utf8.ts';
import type { FakeTransport } from '../testing/fake-network.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import {
  deviceIn,
  joinThrough,
  listApp,
  sessionOf,
  type TestDevice,
} from '../testing/test-device.ts';

/** A device of this world whose offers carry a local address, or only `.local` names (DR-02). */
function deviceWith(world: FakeWorld, name: string, seed: number, publishes = false): TestDevice {
  return deviceIn(world, name, seed, [listApp], new MemoryStorage(), publishes);
}

const realAddresses = (device: TestDevice) =>
  device.logic.replica?.session.members.map((member) => member.realAddress);

describe('SessionLogic, whether each device publishes a real address', () => {
  it('DR-02: the creator learns it from a throwaway offer when it creates the session', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1, true), 'Ana');
    const ben = await sessionOf(deviceWith(world, 'Ben', 2, false), 'Ben');
    expect(realAddresses(ana)).toEqual([true]);
    expect(realAddresses(ben)).toEqual([false]);
  });

  it('DR-02: a newcomer learns it from a throwaway offer when it joins, never from its answer, and tells the others', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    // The FakeNetwork's answers carry a local address, whatever the device publishes.
    const ben = deviceWith(world, 'Ben', 2, false);
    const chloe = deviceWith(world, 'Chloe', 3, true);
    const throwaway = vi.spyOn(ben.transport, 'publishesRealAddress');
    await joinThrough(ana, ben, 'Ben');
    await joinThrough(ana, chloe, 'Chloe');
    expect(throwaway).toHaveBeenCalledTimes(1);
    // The leader keeps it from the JoinRequest, the others from the participant-joined entry.
    expect(realAddresses(ana)).toEqual([false, false, true]);
    expect(realAddresses(ben)).toEqual([false, false, true]);
  });
});

const names = (device: TestDevice) =>
  device.shown()?.participants.map(({ displayName }) => displayName);

describe('SessionLogic, joining through any participant', () => {
  it("SC-08: a participant that is not the leader forwards the newcomer's request, and the leader's Welcome reaches the newcomer through it", async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    const dan = deviceWith(world, 'Dan', 4);
    await joinThrough(ana, ben, 'Ben');
    await joinThrough(ben, dan, 'Dan');

    for (const device of [ana, ben, dan]) {
      expect(device.shown()?.screen).toBe('session');
      expect(names(device)).toEqual(['Ana', 'Ben', 'Dan']);
    }
    // Dan's forwarded handshake with Ana linked them, through Ben.
    for (const name of ['Ana', 'Ben', 'Dan']) {
      expect(world.network.openLinks(name)).toHaveLength(2);
    }
    // Only the leader numbered Dan's entry, once.
    expect(ana.logic.replica?.session.last.n).toBe(2);
    const leader = ana.logic.replica?.self;
    if (leader === undefined) throw new Error('expected Ana in a session');
    expect(dan.logic.replica?.session.leader.compare(leader)).toBe(0);
    expect(ben.shown()?.messages).toMatchObject([
      { code: 'participantJoined', values: { name: 'Dan' } },
    ]);
  });

  it("SC-08: the participant forwards the newcomer's request with to naming the leader, the rest of the envelope unchanged", async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    const dan = deviceWith(world, 'Dan', 4);
    await joinThrough(ana, ben, 'Ben');
    const fromDan = vi.spyOn(dan.transport, 'send');
    const fromBen = vi.spyOn(ben.transport, 'send');
    await joinThrough(ben, dan, 'Dan');

    const [sent] = joinRequests(fromDan);
    const forwarded = joinRequests(fromBen);
    const leader = ana.logic.replica?.self;
    if (sent === undefined || leader === undefined) throw new Error('expected a request to Ana');
    expect(sent['to']).toBeUndefined();
    expect(forwarded).toEqual([{ ...sent, to: toBase64Url(leader.bytes) }]);
  });
});

/** The JoinRequest envelopes that a transport sent, as JSON. */
function joinRequests(sent: MockInstance<FakeTransport['send']>): Record<string, unknown>[] {
  return sent.mock.calls
    .map(([, bytes]): Record<string, unknown> => JSON.parse(decodeUtf8(bytes) ?? ''))
    .filter(({ t }) => t === 'JoinRequest');
}

const LONG_PASSWORD = 'p'.repeat(32);

/**
 * A description as long as the compact form allows: 32-byte ICE credentials,
 * the user fragment still naming the FakeNetwork's link, and three IPv6 host
 * candidates after its own, so that one QR code could not hold them all.
 */
function widened(opened: Opened): Opened {
  const description = opened.description
    .replace(
      /^a=ice-ufrag:(offer|answer)(\d+)$/mu,
      (_, kind: string, id: string) => `a=ice-ufrag:${kind}${id.padStart(32 - kind.length, '0')}`,
    )
    .replace(/^a=ice-pwd:.*$/mu, `a=ice-pwd:${LONG_PASSWORD}`)
    .replace(/^a=candidate:.*$/mu, (own) =>
      [
        own,
        ...[2, 3, 4].map(
          (at) => `a=candidate:${at} 1 udp 2122260223 2001:db8::${at} 900${at} typ host`,
        ),
      ].join('\r\n'),
    );
  return { ...opened, description };
}

const candidatesOf = (description: string) =>
  description.split(/\r?\n/).filter((line) => line.startsWith('a=candidate:')).length;

describe('SessionLogic, the connection data of a forwarded handshake', () => {
  it('SC-08: carries them whole, with the candidates that one QR code could not hold', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    const chloe = deviceWith(world, 'Chloe', 3);
    await joinThrough(ana, ben, 'Ben');
    // Ben's description in the forwarded handshake with Chloe, whichever of them offers.
    const offer = ben.transport.createOffer.bind(ben.transport);
    const accept = ben.transport.acceptOffer.bind(ben.transport);
    vi.spyOn(ben.transport, 'createOffer').mockImplementation(async () => widened(await offer()));
    vi.spyOn(ben.transport, 'acceptOffer').mockImplementation(async (description) =>
      widened(await accept(description)),
    );
    const offers = vi.spyOn(chloe.transport, 'acceptOffer');
    const answers = vi.spyOn(chloe.transport, 'acceptAnswer');
    await joinThrough(ana, chloe, 'Chloe');

    const fromBen = [
      ...offers.mock.calls.map(([description]) => description),
      ...answers.mock.calls.map(([, description]) => description),
    ].filter((description) => description.includes(LONG_PASSWORD));
    expect(fromBen.map(candidatesOf)).toEqual([4]);
    expect(world.network.openLinks('Chloe')).toHaveLength(2);
  });
});

/** Whether the first device's participant identifier is the smaller one. */
function isSmaller(first: TestDevice, other: TestDevice): boolean {
  const [self, peer] = [first, other].map((member) => member.logic.replica?.self);
  if (self === undefined || peer === undefined) throw new Error('expected two members');
  return self.compare(peer) < 0;
}

describe('SessionLogic, which device offers in a forwarded handshake', () => {
  it.each([
    ['the member that publishes a real address offers, not the newcomer', true, false],
    ['the newcomer that publishes a real address offers, not the member', false, true],
    ['if both publish one, the smaller participant identifier offers', true, true],
    ['if neither publishes one, the smaller participant identifier offers', false, false],
  ])('SC-08, DR-02: %s', async (_, benPublishes, chloePublishes) => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2, benPublishes);
    const chloe = deviceWith(world, 'Chloe', 3, chloePublishes);
    await joinThrough(ana, ben, 'Ben');
    const offers = [ben, chloe].map((member) => vi.spyOn(member.transport, 'createOffer'));
    // Chloe joins through Ana: the forwarded handshake links her with Ben, through Ana.
    await joinThrough(ana, chloe, 'Chloe');

    const benOffers = benPublishes === chloePublishes ? isSmaller(ben, chloe) : benPublishes;
    expect(offers.map((spy) => spy.mock.calls.length)).toEqual([
      benOffers ? 1 : 0,
      benOffers ? 0 : 1,
    ]);
    for (const name of ['Ana', 'Ben', 'Chloe']) {
      expect(world.network.openLinks(name)).toHaveLength(2);
    }
  });
});
