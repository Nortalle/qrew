import { describe, expect, it } from 'vitest';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { deviceIn, joinThrough, listApp, sessionOf } from '../testing/test-device.ts';

describe('SessionLogic, a follower', () => {
  it('SC-04: every participant, not only the leader, sees the newcomer under its display name', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceIn(world, 'Ana', 1), 'Ana');
    const storage = new MemoryStorage();
    const ben = deviceIn(world, 'Ben', 2, [listApp], storage);
    const chloe = deviceIn(world, 'Chloe', 3);
    await joinThrough(ana, ben, 'Ben');
    await joinThrough(ana, chloe, 'Chloe');

    for (const device of [ana, ben, chloe]) {
      expect(device.shown()?.participants.map(({ displayName }) => displayName)).toEqual([
        'Ana',
        'Ben',
        'Chloe',
      ]);
    }
    expect(ben.shown()?.messages).toMatchObject([
      { code: 'participantJoined', values: { name: 'Chloe' } },
    ]);
    expect(ben.logic.replica?.session.last.n).toBe(2);
    expect((await storage.load())?.session).toContain('"Chloe"');
  });
});
