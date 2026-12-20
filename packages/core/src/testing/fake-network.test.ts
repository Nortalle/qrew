import { describe, expect, it } from 'vitest';
import { transportContract } from './contracts/transport.contract.ts';
import { FakeClock } from './fake-clock.ts';
import { FakeNetwork } from './fake-network.ts';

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
      linkOpen: () => opened.push('Ana'),
      message: () => undefined,
      linkClosed: () => undefined,
    });
    const offer = await ana.createOffer();
    const answer = await ben.acceptOffer(offer.description);
    ana.acceptAnswer(offer.link, answer.description);
    expect(opened).toEqual([]);
    clock.advance(0);
    expect(opened).toEqual(['Ana']);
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
