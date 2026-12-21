import { describe, expect, it, type MockInstance, vi } from 'vitest';
import type { LinkId, Opened } from '../ports/transport.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { fromBase64Url, toBase64Url } from '../protocol/base64url.ts';
import { encodeMessage } from '../protocol/codec.ts';
import { encodeConnectionData, encodeRefusal } from '../protocol/connection-data.ts';
import {
  LEAVE_GRACE,
  LINK_OPEN_TIMEOUT,
  OLDEST_COMPATIBLE,
  PROTOCOL_VERSION,
  SILENCE_TIMEOUT,
} from '../protocol/constants.ts';
import { decodeUtf8, encodeUtf8 } from '../protocol/utf8.ts';
import type { FakeTransport } from '../testing/fake-network.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import {
  codeOf,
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

/** The envelopes that a transport sent, as JSON, but for the heartbeats that every member sends each second (DR-07). */
function envelopes(sent: MockInstance<FakeTransport['send']>): Record<string, unknown>[] {
  return sent.mock.calls
    .map(([, bytes]): Record<string, unknown> => JSON.parse(decodeUtf8(bytes) ?? ''))
    .filter(({ t }) => t !== 'Heartbeat');
}

/** The JoinRequest envelopes that a transport sent, as JSON. */
const joinRequests = (sent: MockInstance<FakeTransport['send']>) =>
  envelopes(sent).filter(({ t }) => t === 'JoinRequest');

/** The types of the messages that a transport sent. */
const typesSent = (sent: MockInstance<FakeTransport['send']>) => envelopes(sent).map(({ t }) => t);

const SECOND = 1000;

/** What the transport gives, a second of the world's time later: an ICE gathering that takes time. */
function aSecondLater<T>(world: FakeWorld, run: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    world.clock.setTimer(SECOND, () => void run().then(resolve, reject));
  });
}

/** The same description with no candidate: no message can carry its connection data. */
const withoutCandidates = (opened: Opened): Opened => ({
  ...opened,
  description: opened.description.replace(/^a=candidate:.*\r\n/gmu, ''),
});

/**
 * Ana's session with Ben in it, where Ben's links that complete from now on
 * stay in their checks; then Chloe joins through Ana, and the forwarded
 * handshake between Ben and Chloe never opens its link (SC-09). Who offers
 * follows from who publishes a real address (DR-02).
 */
async function bensLinkWithChloeHeld(
  benOffers: boolean,
  before?: (ben: TestDevice, world: FakeWorld) => void,
) {
  const world = new FakeWorld();
  const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
  const ben = deviceWith(world, 'Ben', 2, benOffers);
  const chloe = deviceWith(world, 'Chloe', 3, !benOffers);
  await joinThrough(ana, ben, 'Ben');
  world.network.holdInChecks('Ben');
  before?.(ben, world);
  const spies = {
    closes: vi.spyOn(ben.transport, 'close'),
    sent: vi.spyOn(ben.transport, 'send'),
    chloeCloses: vi.spyOn(chloe.transport, 'close'),
  };
  await joinThrough(ana, chloe, 'Chloe');
  return { world, ana, ben, chloe, ...spies };
}

const ANA_ONLY = { links: [expect.any(String)] };

/** Whether the bytes carry a message of this type. */
const carries = (type: string) => (bytes: Uint8Array) => {
  const { t }: { t?: unknown } = JSON.parse(decodeUtf8(bytes) ?? '');
  return t === type;
};

/** Holds the messages that arrive at the device and match, until released; receive passes one on. */
function hold(device: TestDevice, matches: (bytes: Uint8Array) => boolean) {
  const held: [LinkId, Uint8Array][] = [];
  const receive = device.logic.message.bind(device.logic);
  const spy = vi.spyOn(device.logic, 'message').mockImplementation((link, bytes) => {
    if (matches(bytes)) held.push([link, bytes]);
    else receive(link, bytes);
  });
  const release = () => {
    spy.mockRestore();
    for (const [link, bytes] of held.splice(0)) receive(link, bytes);
  };
  return { held, receive, release };
}

describe('SessionLogic, a forwarded offer that comes before the entry that admits its offerer', () => {
  it('SC-08, SC-29: the answerer keeps the handshake of a newcomer that is not yet a member, and drops that of a member that left', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    // Chloe and Dan publish a real address: each offers to Ben (DR-02).
    const [chloe, dan] = [deviceWith(world, 'Chloe', 3, true), deviceWith(world, 'Dan', 4, true)];
    await joinThrough(ana, ben, 'Ben');
    const closes = vi.spyOn(ben.transport, 'close');
    // Ana's entry that admits Chloe reaches Ben late, and so does Ben's answer at Chloe.
    const entry = hold(ben, carries('Entry'));
    const answer = hold(chloe, carries('ForwardedAnswer'));
    await joinThrough(ana, chloe, 'Chloe');
    expect([entry.held.length, answer.held.length]).toEqual([1, 1]);
    // Meanwhile Ana tells her links: Ben reconciles his forwarded handshakes.
    const [link] = entry.held[0] ?? [];
    const [from, self, newcomer] = [ana, ben, chloe].map((device) => device.logic.replica?.self);
    if (link === undefined || from === undefined || self === undefined || newcomer === undefined) {
      throw new Error('expected a held entry and three participants');
    }
    const links = { t: 'LinkState', body: { links: [self, newcomer] } } as const;
    entry.receive(
      link,
      encodeMessage({ v: PROTOCOL_VERSION, id: 1_000_000, from, e: Epoch.FIRST, ...links }),
    );
    await world.settle();
    expect(closes).not.toHaveBeenCalled();

    entry.release();
    answer.release();
    await world.settle();
    expect(ben.logic.replica?.session.members).toHaveLength(3);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    expect(world.network.openLinks('Chloe')).toHaveLength(2);
    expect(closes).not.toHaveBeenCalled();

    // Dan joins, and leaves while Ben's answer to his offer is on its way.
    const late = hold(dan, carries('ForwardedAnswer'));
    await joinThrough(ana, dan, 'Dan');
    expect(late.held.length).toBeGreaterThan(0);
    dan.logic.leave();
    await world.settle();
    expect(ben.logic.replica?.session.members).toHaveLength(3);
    expect(closes).toHaveBeenCalledTimes(1);
  });
});

/** The same envelope under another sender and identifier, carrying this offer: from a participant that is never admitted. */
function resent(bytes: Uint8Array, from: string, id: number, data: string): Uint8Array {
  const envelope: Record<string, unknown> = JSON.parse(decodeUtf8(bytes) ?? '');
  return encodeUtf8(JSON.stringify({ ...envelope, from, id, body: { data } }));
}

/** A fresh offer of the device's transport, as a forwarded offer carries it. */
async function freshOffer(device: TestDevice): Promise<string> {
  const { description } = await device.transport.createOffer();
  const data = encodeConnectionData(description, 'offer');
  if (typeof data !== 'string') throw new Error('expected connection data');
  return data;
}

describe('SessionLogic, a forwarded offer from a participant that is never admitted', () => {
  it('SC-08, SC-09: the answerer drops its entry once the handshake ends relayed, and answers a later offer from it', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    const chloe = deviceWith(world, 'Chloe', 3, true);
    await joinThrough(ana, ben, 'Ben');
    // Chloe's offer to Ben is held, then comes again under a sender that no entry admits.
    const offer = hold(ben, carries('ForwardedOffer'));
    await joinThrough(ana, chloe, 'Chloe');
    const [link, bytes] = offer.held[0] ?? [];
    if (link === undefined || bytes === undefined) throw new Error('expected a held offer');
    const stranger = toBase64Url(new Uint8Array(16).fill(9));
    const sent = vi.spyOn(ben.transport, 'send');
    const answers = () => envelopes(sent).filter(({ t }) => t === 'ForwardedAnswer');
    offer.receive(link, resent(bytes, stranger, 2_000_000, await freshOffer(chloe)));
    await world.settle();
    expect(answers()).toHaveLength(1);

    await world.pass(LINK_OPEN_TIMEOUT);
    offer.receive(link, resent(bytes, stranger, 2_000_001, await freshOffer(chloe)));
    await world.settle();
    expect(answers()).toHaveLength(2);
  });
});

describe('SessionLogic, a forwarded handshake whose link does not open', () => {
  it('SC-09: the offerer counts LINK_OPEN_TIMEOUT from sending its offer; past it, the handshake ends relayed, its link closed, and it tells its links', async () => {
    let offered: Promise<Opened> | undefined;
    const { world, closes, sent } = await bensLinkWithChloeHeld(true, (ben, its) => {
      const offer = ben.transport.createOffer.bind(ben.transport);
      vi.spyOn(ben.transport, 'createOffer').mockImplementation(() => {
        offered = aSecondLater(its, offer);
        return offered;
      });
    });
    await world.pass(SECOND);
    expect(typesSent(sent)).toEqual(['ForwardedOffer']);
    await world.pass(LINK_OPEN_TIMEOUT - 1);
    expect(closes).not.toHaveBeenCalled();

    await world.pass(1);
    const opened = await offered;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['ForwardedOffer', 'LinkState']);
    expect(envelopes(sent)[1]?.['body']).toEqual(ANA_ONLY);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
  });

  it('SC-09: the answerer counts LINK_OPEN_TIMEOUT from sending its answer; past it, the handshake ends relayed, its link closed, and it tells its links', async () => {
    let accepted: Promise<Opened> | undefined;
    const { world, closes, sent, chloeCloses } = await bensLinkWithChloeHeld(false, (ben, its) => {
      const accept = ben.transport.acceptOffer.bind(ben.transport);
      vi.spyOn(ben.transport, 'acceptOffer').mockImplementation((description) => {
        accepted = aSecondLater(its, () => accept(description));
        return accepted;
      });
    });
    await world.pass(SECOND);
    expect(typesSent(sent)).toEqual(['ForwardedAnswer']);
    // Chloe, the offerer, counts from her offer, a second before Ben's answer.
    await world.pass(LINK_OPEN_TIMEOUT - SECOND);
    expect(chloeCloses).toHaveBeenCalledTimes(1);
    await world.pass(SECOND - 1);
    expect(closes).not.toHaveBeenCalled();

    await world.pass(1);
    const opened = await accepted;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['ForwardedAnswer', 'LinkState']);
    expect(envelopes(sent)[1]?.['body']).toEqual(ANA_ONLY);
  });

  it('SC-09: an offer that no message can carry ends the handshake relayed at once: the offerer closes its link, sends no offer and tells its links', async () => {
    let offered: Promise<Opened> | undefined;
    const { closes, sent } = await bensLinkWithChloeHeld(true, (ben) => {
      const offer = ben.transport.createOffer.bind(ben.transport);
      vi.spyOn(ben.transport, 'createOffer').mockImplementationOnce(() => {
        offered = offer().then(withoutCandidates);
        return offered;
      });
    });
    const opened = await offered;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['LinkState']);
    expect(envelopes(sent)[0]?.['body']).toEqual(ANA_ONLY);
  });

  it('SC-09: an answer that no message can carry ends the handshake relayed at once: the answerer closes its link, sends no answer and tells its links', async () => {
    let accepted: Promise<Opened> | undefined;
    const { world, closes, sent, chloeCloses } = await bensLinkWithChloeHeld(false, (ben) => {
      const accept = ben.transport.acceptOffer.bind(ben.transport);
      vi.spyOn(ben.transport, 'acceptOffer').mockImplementation((description) => {
        accepted = accept(description).then(withoutCandidates);
        return accepted;
      });
    });
    const opened = await accepted;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['LinkState']);
    // Chloe gets no answer: her handshake ends relayed past LINK_OPEN_TIMEOUT.
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(chloeCloses).toHaveBeenCalledTimes(1);
  });

  it('DR-02: offers once only to a member whose forwarded handshake ended relayed, its link closed leaving the entry', async () => {
    let offers: MockInstance<FakeTransport['createOffer']> | undefined;
    const { world, ana, ben, chloe, closes, sent } = await bensLinkWithChloeHeld(true, (device) => {
      offers = vi.spyOn(device.transport, 'createOffer');
    });
    await world.pass(LINK_OPEN_TIMEOUT);
    const opened = await offers?.mock.results[0]?.value;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    // A browser reports the closed link; Chloe's LinkState came through Ana.
    ben.transport.listener?.linkClosed(opened.link);
    await world.pass(LINK_OPEN_TIMEOUT);

    // Dan's entry makes Ben reconcile: he offers to Dan, not to Chloe again.
    const dan = deviceWith(world, 'Dan', 4);
    await joinThrough(ana, dan, 'Dan');
    const offeredTo = envelopes(sent).flatMap(({ t, to }) => (t === 'ForwardedOffer' ? [to] : []));
    expect(offeredTo).toEqual([selfOf(chloe), selfOf(dan)].map(({ bytes }) => toBase64Url(bytes)));
  });
});

/** Connection data as a build whose version is below this build's oldest compatible one makes them (SC-13). */
function older(data: string): string {
  const bytes = fromBase64Url(data) ?? new Uint8Array();
  return toBase64Url(
    Uint8Array.from([OLDEST_COMPATIBLE - 1, OLDEST_COMPATIBLE - 1, ...bytes.subarray(2)]),
  );
}

/** The device reads the forwarded connection data of this type as an older build made them. */
function readAsOlder(device: TestDevice, type: string): void {
  const receive = device.logic.message.bind(device.logic);
  vi.spyOn(device.logic, 'message').mockImplementation((link, bytes) => {
    const envelope: { t?: unknown; body?: { data?: unknown } } = JSON.parse(
      decodeUtf8(bytes) ?? '',
    );
    const data = envelope.body?.data;
    if (envelope.t !== type || typeof data !== 'string') {
      receive(link, bytes);
      return;
    }
    receive(link, encodeUtf8(JSON.stringify({ ...envelope, body: { data: older(data) } })));
  });
}

/** Ana's session with Ben in it, Ben offering to Chloe once she joins (DR-02), Ben's or Chloe's side reading the other as an older build. */
async function incompatiblePair(olderSeenBy: 'Ben' | 'Chloe') {
  const world = new FakeWorld();
  const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
  const ben = deviceWith(world, 'Ben', 2, true);
  const chloe = deviceWith(world, 'Chloe', 3);
  await joinThrough(ana, ben, 'Ben');
  if (olderSeenBy === 'Chloe') readAsOlder(chloe, 'ForwardedOffer');
  else readAsOlder(ben, 'ForwardedAnswer');
  const offers = vi.spyOn(ben.transport, 'createOffer');
  const closes = vi.spyOn(ben.transport, 'close');
  const sent = vi.spyOn(ben.transport, 'send');
  const chloeSent = vi.spyOn(chloe.transport, 'send');
  const chloeAccepts = vi.spyOn(chloe.transport, 'acceptOffer');
  await joinThrough(ana, chloe, 'Chloe');
  await world.settle();
  return { world, ana, ben, chloe, offers, closes, sent, chloeSent, chloeAccepts };
}

describe('SessionLogic, a forwarded handshake between incompatible versions', () => {
  it('SC-13: the answerer that reads an incompatible offer answers with its refusal code and opens no link; the offerer closes its link and tells its links', async () => {
    const { world, ana, ben, chloe, offers, closes, sent, chloeSent, chloeAccepts } =
      await incompatiblePair('Chloe');
    // Chloe accepted the QR offer that she joined with, and no forwarded one.
    expect(chloeAccepts).toHaveBeenCalledTimes(1);
    const [answer] = envelopes(chloeSent).filter(({ t }) => t === 'ForwardedAnswer');
    expect(answer?.['body']).toEqual({ data: encodeRefusal() });
    const opened = await offers.mock.results[0]?.value;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['ForwardedOffer', 'LinkState']);
    expect(envelopes(sent)[1]?.['body']).toEqual(ANA_ONLY);
    // The pair stays a session, unlinked, its messages relayed (SC-09).
    expect(names(chloe)).toEqual(['Ana', 'Ben', 'Chloe']);
    expect(world.network.openLinks('Ben')).toHaveLength(1);

    // A forwarded handshake that a member refuses keeps its entry: neither offers again.
    const dan = deviceWith(world, 'Dan', 4);
    await joinThrough(ana, dan, 'Dan');
    await world.pass(LINK_OPEN_TIMEOUT);
    const offeredTo = envelopes(sent).flatMap(({ t, to }) => (t === 'ForwardedOffer' ? [to] : []));
    expect(offeredTo).toEqual([selfOf(chloe), selfOf(dan)].map(({ bytes }) => toBase64Url(bytes)));
    const chloeOffered = envelopes(chloeSent).flatMap(({ t, to }) =>
      t === 'ForwardedOffer' ? [to] : [],
    );
    expect(chloeOffered).not.toContain(toBase64Url(selfOf(ben).bytes));
  });

  it('SC-13: the offerer that reads an incompatible answer closes its link, tells its links and offers no more', async () => {
    const { world, ana, ben, offers, closes, sent } = await incompatiblePair('Ben');
    const opened = await offers.mock.results[0]?.value;
    expect(closes.mock.calls).toEqual([[opened?.link]]);
    expect(typesSent(sent)).toEqual(['ForwardedOffer', 'LinkState']);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    const dan = deviceWith(world, 'Dan', 4);
    await joinThrough(ana, dan, 'Dan');
    expect(typesSent(sent).filter((t) => t === 'ForwardedOffer')).toHaveLength(2);
    expect(ben.logic.replica?.session.members).toHaveLength(4);
  });
});

describe('SessionLogic, a forwarded handshake whose link closes', () => {
  it('DR-02: a forwarded link that opened and then closes ends its entry, and the offerer offers again while a route reaches the member', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2, true);
    const chloe = deviceWith(world, 'Chloe', 3);
    await joinThrough(ana, ben, 'Ben');
    const offers = vi.spyOn(ben.transport, 'createOffer');
    await joinThrough(ana, chloe, 'Chloe');
    const opened = await offers.mock.results[0]?.value;
    expect(world.network.openLinks('Ben')).toHaveLength(2);

    // The link closes: both ends tell their links, through Ana, and Ben offers again.
    ben.transport.close(opened.link);
    await world.settle();
    expect(offers).toHaveBeenCalledTimes(2);
    for (const name of ['Ana', 'Ben', 'Chloe']) {
      expect(world.network.openLinks(name)).toHaveLength(2);
    }
  });
});

describe('SessionLogic, a device that leaves', () => {
  it('SC-29: a device that leaves ends its forwarded handshakes, whose links never open afterwards, and a QR flow under way', async () => {
    const offered: Promise<Opened>[] = [];
    let slow: ((offer: () => Promise<Opened>) => Promise<Opened>) | undefined;
    // Ben offers to Chloe, his link held in its checks.
    const { world, ana, ben, closes, sent } = await bensLinkWithChloeHeld(true, (device) => {
      const offer = device.transport.createOffer.bind(device.transport);
      vi.spyOn(device.transport, 'createOffer').mockImplementation(() => {
        const given = slow === undefined ? offer() : slow(offer);
        offered.push(given);
        return given;
      });
    });
    const links = async () => Promise.all(offered.map(async (given) => (await given).link));
    const [toChloe] = await links();
    // From now on Ben's offers take a second: one to Dan, then the QR flow's, are under way.
    slow = (offer) => aSecondLater(world, offer);
    await joinThrough(ana, deviceWith(world, 'Dan', 4), 'Dan');
    ben.logic.inviteSomeone();
    await world.settle();
    expect([offered.length, ben.camera.isRunning]).toEqual([3, true]);
    const toAna = world.network.openLinks('Ben');
    expect(toAna).toHaveLength(1);
    const since = typesSent(sent).length;

    ben.logic.leave();
    await world.settle();
    // The handshake with Chloe ends at once, its link closed; the QR flow ends, its camera stopped.
    expect(closes.mock.calls).toEqual([[toChloe]]);
    expect([ben.camera.isRunning, ben.shown()?.screen, ben.shown()?.code]).toEqual([
      false,
      'shell',
      undefined,
    ]);
    // The offers under way close their links as they come, and send nothing.
    world.network.stopHolding('Ben');
    await world.pass(LEAVE_GRACE);
    const all = [...(await links()), ...toAna].map(({ value }) => value);
    const closed = () => closes.mock.calls.map(([link]) => link.value).toSorted((a, b) => a - b);
    expect(closed()).toEqual(all.toSorted((a, b) => a - b));
    expect(all).toHaveLength(4);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(closed()).toHaveLength(4);
    expect(world.network.openLinks('Ben')).toEqual([]);
    expect(typesSent(sent).slice(since)).toEqual(['Leave']);
  });
});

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

/** A member's participant identifier. */
function selfOf(device: TestDevice) {
  const self = device.logic.replica?.self;
  if (self === undefined) throw new Error('expected a member');
  return self;
}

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

/** Every link of the device closes, and the others mark it disconnected once it is silent. */
async function cutOff(world: FakeWorld, device: TestDevice): Promise<void> {
  for (const link of world.network.openLinks(device.transport.name)) device.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * SECOND);
}

/** The returner comes back through a QR handshake with the participant, reading its code. */
async function comeBack(world: FakeWorld, returner: TestDevice, participant: TestDevice) {
  participant.logic.inviteSomeone();
  await world.settle();
  returner.logic.readACode();
  await world.settle();
  returner.camera.play([{ kind: 'codeRead', text: codeOf(participant) }]);
  await world.settle();
  participant.logic.readACode();
  participant.camera.play([{ kind: 'codeRead', text: codeOf(returner) }]);
  await world.settle();
}

const offeredBy = (sent: MockInstance<FakeTransport['send']>) =>
  envelopes(sent).flatMap(({ t, to }) => (t === 'ForwardedOffer' ? [to] : []));

describe('SessionLogic, forwarded handshakes that a return ends and opens again', () => {
  it('DR-02: an offer from a member whose forwarded handshake ended relayed or refused replaces that handshake', async () => {
    const { world, ben, chloe } = await bensLinkWithChloeHeld(true);
    await world.pass(LINK_OPEN_TIMEOUT);
    world.network.stopHolding('Ben');
    const accepts = vi.spyOn(chloe.transport, 'acceptOffer');
    const [link] = world.network.openLinks('Chloe');
    if (link === undefined) throw new Error("expected Chloe's link with Ana");
    const offer = {
      v: PROTOCOL_VERSION,
      id: 3_000_000,
      from: selfOf(ben),
      to: selfOf(chloe),
      e: Epoch.FIRST,
      t: 'ForwardedOffer',
      body: { data: await freshOffer(ben) },
    } as const;
    chloe.logic.message(link, encodeMessage(offer));
    await world.settle();
    expect(accepts).toHaveBeenCalledTimes(1);
  });

  it('SC-24: offers to a returning member only once its participant-rejoined entry arrives', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceWith(world, 'Ana', 1), 'Ana');
    const ben = deviceWith(world, 'Ben', 2);
    // Chloe publishes a real address: she offers to Ben (DR-02).
    const chloe = deviceWith(world, 'Chloe', 3, true);
    await joinThrough(ana, ben, 'Ben');
    await joinThrough(ana, chloe, 'Chloe');
    await world.settle();
    await cutOff(world, ben);
    const sent = vi.spyOn(chloe.transport, 'send');
    // The participant-rejoined entry reaches Chloe late, alone or in the Entries of a resync.
    const entries = hold(chloe, (bytes) => carries('Entry')(bytes) || carries('Entries')(bytes));
    await comeBack(world, ben, ana);
    await world.pass(SECOND);
    expect(entries.held.length).toBeGreaterThan(0);
    expect(offeredBy(sent)).toEqual([]);
    entries.release();
    await world.pass(SECOND);
    expect(offeredBy(sent)).toEqual([toBase64Url(selfOf(ben).bytes)]);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
  });

  it('SC-13: a forwarded handshake that a member refuses keeps its entry until a return, after which the pair is offered again', async () => {
    const { world, ana, ben, chloe, sent } = await incompatiblePair('Chloe');
    expect(offeredBy(sent)).toEqual([toBase64Url(selfOf(chloe).bytes)]);
    await cutOff(world, ben);
    await comeBack(world, ben, ana);
    await world.pass(SECOND);
    expect(offeredBy(sent)).toEqual(
      [selfOf(chloe), selfOf(chloe)].map(({ bytes }) => toBase64Url(bytes)),
    );
  });

  it('DR-02: a `Snapshot` that answers a `ResyncRequest` leaves a relayed or refused handshake as it is', async () => {
    const { world, ana, ben, chloe, sent } = await bensLinkWithChloeHeld(true);
    await world.pass(LINK_OPEN_TIMEOUT);
    const snapshots = vi.spyOn(ana.transport, 'send');
    // An entry of another leader at Ben's next number: Ben resyncs from Ana's Snapshot.
    const [link] = world.network.openLinks('Ben');
    const last = ben.logic.replica?.session.last;
    if (link === undefined || last === undefined) throw new Error("expected Ben's link and log");
    const foreign = new EntryEpoch(Epoch.FIRST, selfOf(chloe));
    const entry = {
      n: last.n + 1,
      entryEpoch: foreign,
      previous: last.entryEpoch,
      kind: 'action',
      action: { proposer: selfOf(ben), counter: 9, payload: 'x' },
    } as const;
    const envelope = { v: PROTOCOL_VERSION, id: 3_000_001, from: selfOf(ana), e: Epoch.FIRST };
    ben.logic.message(link, encodeMessage({ ...envelope, t: 'Entry', body: entry }));
    await world.pass(SECOND);
    expect(envelopes(snapshots).some(({ t }) => t === 'Snapshot')).toBe(true);
    expect(offeredBy(sent)).toEqual([toBase64Url(selfOf(chloe).bytes)]);
  });
});
