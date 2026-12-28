import { describe, expect, it } from 'vitest';
import {
  decodeConnectionData,
  encodeConnectionData,
  toDescription,
} from '../protocol/connection-data.ts';
import { Invalid } from '../protocol/connection-data.ts';
import { encodeUtf8 } from '../protocol/utf8.ts';
import { transportContract } from './contracts/transport.contract.ts';
import { FakeClock } from './fake-clock.ts';
import { FakeNetwork } from './fake-network.ts';
import { FakeWorld } from './fake-world.ts';
import { MemoryStorage } from './memory-storage.ts';

transportContract('FakeTransport', () => {
  const clock = new FakeClock();
  const network = new FakeNetwork(clock);
  return {
    offerer: network.addDevice('Ana'),
    answerer: network.addDevice('Ben'),
    async settle(until) {
      const progress = { done: false };
      const result = until.finally(() => (progress.done = true));
      // Each turn lets the promises run, then delivers what is due now.
      for (let turn = 0; turn < 100 && !progress.done; turn += 1) {
        await Promise.resolve();
        clock.advance(0);
      }
      return result;
    },
    pause: (delay) => {
      clock.advance(delay);
      return Promise.resolve();
    },
    dispose: () => undefined,
  };
});

describe('FakeNetwork', () => {
  it('refuses an answer to a description that is not one of its offers', async () => {
    const network = new FakeNetwork(new FakeClock());
    await expect(network.addDevice('Ben').acceptOffer('v=0')).rejects.toThrow(
      'Not an offer that can be answered',
    );
  });

  it('delivers nothing before the clock moves', async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const opened: string[] = [];
    ana.listen({
      linkChecking: () => undefined,
      linkOpen: () => opened.push('Ana'),
      message: () => undefined,
      linkClosed: () => undefined,
      linkFailed: () => undefined,
    });
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    expect(opened).toEqual([]);
    clock.advance(0);
    expect(opened).toEqual(['Ana']);
  });

  it("SC-14, R-15: holds the device's next link in its checks, and its whyNotOpen gives the reason set", async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const events: string[] = [];
    for (const [device, name] of [
      [ana, 'Ana'],
      [ben, 'Ben'],
    ] as const) {
      device.listen({
        linkChecking: () => events.push(`${name} checking`),
        linkOpen: () => events.push(`${name} open`),
        message: () => undefined,
        linkClosed: () => undefined,
        linkFailed: () => undefined,
      });
    }
    network.failNext('Ben', 'localNetworkDenied');
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    clock.advance(0);
    expect(events).toEqual(['Ana checking', 'Ben checking']);
    expect(await ben.whyNotOpen(answer.link)).toBe('localNetworkDenied');
    expect(await ana.whyNotOpen(offer.link)).toBe('checksFailed');
    // Only the next link fails.
    const second = await ana.createOffer();
    const secondAnswer = await ben.acceptOffer(second.description);
    ana.acceptAnswer(second.link, secondAnswer.description);
    clock.advance(0);
    expect(events.slice(2)).toEqual(['Ana checking', 'Ben checking', 'Ana open', 'Ben open']);
    expect(await ben.whyNotOpen(secondAnswer.link)).toBe('checksFailed');
  });
});

/** A description as a code carries it: encoded, decoded and rebuilt. */
function carried(description: string, kind: 'offer' | 'answer'): string {
  const encoded = encodeConnectionData(description, kind);
  if (typeof encoded !== 'string') throw new Error(encoded.reason);
  const data = decodeConnectionData(encoded);
  if (data instanceof Invalid) throw new Error(data.reason);
  if (data.kind === 'refusal') throw new Error('a refusal');
  return toDescription(data);
}

describe('FakeNetwork descriptions', () => {
  it('survive the compact connection data, so that a code read on a screen can be answered', async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const events: string[] = [];
    for (const [name, device] of [
      ['Ana', ana],
      ['Ben', ben],
    ] as const) {
      device.listen({
        linkChecking: () => events.push(`${name} checking`),
        linkOpen: () => events.push(`${name} open`),
        message: () => undefined,
        linkClosed: () => undefined,
        linkFailed: () => undefined,
      });
    }
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(carried(offer.description, 'offer'));
    clock.advance(0);
    expect(events).toEqual([]);
    ana.acceptAnswer(offer.link, carried(answer.description, 'answer'));
    clock.advance(0);
    expect(events).toEqual(['Ana checking', 'Ben checking', 'Ana open', 'Ben open']);
  });
});

describe('FakeNetwork.openLinks', () => {
  it("gives a device's open links, and no longer once closed", async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    expect(network.openLinks('Ana')).toEqual([]);
    ana.acceptAnswer(offer.link, answer.description);
    clock.advance(0);
    expect(network.openLinks('Ana')).toEqual([offer.link]);
    expect(network.openLinks('Ben')).toEqual([answer.link]);
    ben.close(answer.link);
    clock.advance(0);
    expect(network.openLinks('Ana')).toEqual([]);
  });
});

describe('FakeNetwork.linkBetween', () => {
  it("gives each device's end of their open link, and none once closed", async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    network.addDevice('Chloe');
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    clock.advance(0);
    expect(network.linkBetween('Ana', 'Ben')).toEqual(offer.link);
    expect(network.linkBetween('Ben', 'Ana')).toEqual(answer.link);
    expect(network.linkBetween('Ana', 'Chloe')).toBeUndefined();
    ana.close(offer.link);
    clock.advance(0);
    expect(network.linkBetween('Ana', 'Ben')).toBeUndefined();
  });
});

/** Ana offers, Ben answers on a network set by `before`; the events that both devices see. */
async function linkEvents(before: (network: FakeNetwork) => void): Promise<string[]> {
  const clock = new FakeClock();
  const network = new FakeNetwork(clock);
  const ana = network.addDevice('Ana');
  const ben = network.addDevice('Ben');
  const events: string[] = [];
  for (const [name, device] of [
    ['Ana', ana],
    ['Ben', ben],
  ] as const) {
    device.listen({
      linkChecking: () => events.push(`${name} checking`),
      linkOpen: () => events.push(`${name} open`),
      message: () => undefined,
      linkClosed: () => undefined,
      linkFailed: () => undefined,
    });
  }
  before(network);
  const offer = await ana.createOffer();
  const answer = await ben.acceptOffer(offer.description);
  ana.acceptAnswer(offer.link, answer.description);
  clock.advance(60_000);
  return events;
}

describe('FakeNetwork.addDevice', () => {
  it('DR-02: sets whether each device publishes a real address, none by default', async () => {
    const network = new FakeNetwork(new FakeClock());
    expect(await network.addDevice('Ana', true).publishesRealAddress()).toBe(true);
    expect(await network.addDevice('Ben', false).publishesRealAddress()).toBe(false);
    expect(await network.addDevice('Chloe').publishesRealAddress()).toBe(false);
  });
});

describe('FakeNetwork.holdInChecks and cutOff', () => {
  it('keeps the links of a device in their connectivity checks, so that they never open (SC-10)', async () => {
    expect(await linkEvents((network) => network.holdInChecks('Ben'))).toEqual([
      'Ana checking',
      'Ben checking',
    ]);
  });

  it('lets no check reach the answerer of a device cut off, while the offerer checks (R-03, DR-04)', async () => {
    expect(await linkEvents((network) => network.cutOff('Ben'))).toEqual(['Ana checking']);
  });

  it('opens the links that complete once it stops holding or cutting off the device', async () => {
    expect(
      await linkEvents((network) => {
        network.cutOff('Ben');
        network.holdInChecks('Ben');
        network.stopHolding('Ben');
      }),
    ).toEqual(['Ana checking', 'Ben checking', 'Ana open', 'Ben open']);
  });
});

describe('FakeNetwork.silence and restore', () => {
  it("drops a silenced device's messages both ways, those in flight included, while its links stay open (SC-19, SC-20)", async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const received: string[] = [];
    for (const [name, device] of [
      ['Ana', ana],
      ['Ben', ben],
    ] as const) {
      device.listen({
        linkChecking: () => undefined,
        linkOpen: () => undefined,
        message: (_, bytes) => received.push(`${name} got ${String(bytes[0])}`),
        linkClosed: () => received.push(`${name} closed`),
        linkFailed: () => undefined,
      });
    }
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    clock.advance(0);

    ana.send(offer.link, Uint8Array.of(1));
    network.silence('Ana');
    ben.send(answer.link, Uint8Array.of(2));
    clock.advance(1000);
    expect(received).toEqual([]);
    expect(network.openLinks('Ana')).toEqual([offer.link]);

    network.restore('Ana');
    ana.send(offer.link, Uint8Array.of(3));
    ben.send(answer.link, Uint8Array.of(4));
    clock.advance(0);
    expect(received).toEqual(['Ben got 3', 'Ana got 4']);
  });
});

/** A message of this type, as bytes, for the FakeNetwork's drop. */
const sent = (t: string) => encodeUtf8(JSON.stringify({ t }));

describe('FakeNetwork.drop', () => {
  it('loses the chosen messages that one device sends another on their link, every type when none is chosen, while it stays open, until restore (SC-19, K4, DR-03)', async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const ana = network.addDevice('Ana');
    const ben = network.addDevice('Ben');
    const received: string[] = [];
    for (const [name, device] of [
      ['Ana', ana],
      ['Ben', ben],
    ] as const) {
      device.listen({
        linkChecking: () => undefined,
        linkOpen: () => undefined,
        message: (_, bytes) =>
          received.push(`${name} got ${String(JSON.parse(String.fromCharCode(...bytes)).t)}`),
        linkClosed: () => received.push(`${name} closed`),
        linkFailed: () => undefined,
      });
    }
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    clock.advance(0);

    network.drop('Ana', 'Ben', ['Entry']);
    ana.send(offer.link, sent('Entry'));
    ana.send(offer.link, sent('Heartbeat'));
    ben.send(answer.link, sent('Entry'));
    clock.advance(0);
    expect(received).toEqual(['Ben got Heartbeat', 'Ana got Entry']);

    network.drop('Ana', 'Ben');
    ana.send(offer.link, sent('Heartbeat'));
    ana.send(offer.link, Uint8Array.of(1));
    clock.advance(0);
    expect(received).toHaveLength(2);
    expect(network.openLinks('Ana')).toEqual([offer.link]);

    network.restore('Ben');
    ana.send(offer.link, sent('Entry'));
    clock.advance(0);
    expect(received).toEqual(['Ben got Heartbeat', 'Ana got Entry', 'Ben got Entry']);
  });
});

describe('FakeClock', () => {
  it('fires the timers due, in the order of their due time, and not the cancelled ones', () => {
    const clock = new FakeClock();
    const fired: string[] = [];
    clock.setTimer(20, () => fired.push('20'));
    clock.setTimer(10, () => fired.push('10'));
    clock.cancelTimer(clock.setTimer(5, () => fired.push('5')));
    clock.advance(15);
    expect(fired).toEqual(['10']);
    expect(clock.now()).toBe(15);
    clock.advance(5);
    expect(fired).toEqual(['10', '20']);
  });
});

describe('FakeNetwork.reload', () => {
  it("SC-25, SC-30: closes every link of the device whose page reloads, on both ends, and no other device's", async () => {
    const clock = new FakeClock();
    const network = new FakeNetwork(clock);
    const [ana, ben, chloe] = ['Ana', 'Ben', 'Chloe'].map((name) => network.addDevice(name));
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    const closed: string[] = [];
    for (const [name, device] of [
      ['Ana', ana],
      ['Ben', ben],
      ['Chloe', chloe],
    ] as const) {
      device.listen({
        linkChecking: () => undefined,
        linkOpen: () => undefined,
        message: () => undefined,
        linkClosed: () => closed.push(name),
        linkFailed: () => undefined,
      });
    }
    for (const [offerer, answerer] of [
      [ana, ben],
      [ana, chloe],
      [ben, chloe],
    ] as const) {
      const offer = await offerer.createOffer();
      const answer = await answerer.acceptOffer(offer.description);
      offerer.acceptAnswer(offer.link, answer.description);
    }
    clock.advance(0);
    network.reload('Ben');
    clock.advance(0);
    expect(network.openLinks('Ben')).toEqual([]);
    expect(network.openLinks('Ana')).toHaveLength(1);
    expect(closed.toSorted()).toEqual(['Ana', 'Ben', 'Ben', 'Chloe']);
  });
});

describe('FakeWorld.reload', () => {
  it("K5, SC-25: ends the page's timers and saves, and opens the device again on the same storage", async () => {
    const world = new FakeWorld();
    const storage = new MemoryStorage();
    const before = world.device('Ben', 1, storage);
    const fired: string[] = [];
    before.ports.clock.setTimer(10, () => fired.push('before'));
    await before.ports.storage.save({ feedback: false });
    const after = world.reload(before, 2);
    before.ports.clock.setTimer(5, () => fired.push('late'));
    await before.ports.storage.save({ feedback: true });
    after.ports.clock.setTimer(10, () => fired.push('after'));
    world.clock.advance(10);
    expect(fired).toEqual(['after']);
    expect(await after.ports.storage.load()).toEqual({ feedback: false });
    expect(after.transport).not.toBe(before.transport);
  });

  it('refuses a device that is not of a FakeWorld', () => {
    const world = new FakeWorld();
    const ports = { ...world.device('Ben', 1).ports };
    expect(() => world.reload({ ...world.device('Ana', 2), ports }, 3)).toThrow(/Not a device/u);
  });
});
