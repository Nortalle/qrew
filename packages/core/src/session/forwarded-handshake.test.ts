import { describe, expect, it, vi } from 'vitest';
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
    // Only the leader numbered Dan's entry, once.
    expect(ana.logic.replica?.session.last.n).toBe(2);
    const leader = ana.logic.replica?.self;
    if (leader === undefined) throw new Error('expected Ana in a session');
    expect(dan.logic.replica?.session.leader.compare(leader)).toBe(0);
    expect(ben.shown()?.messages).toMatchObject([
      { code: 'participantJoined', values: { name: 'Dan' } },
    ]);
  });
});
