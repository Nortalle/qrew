import { EntryEpoch } from '../domain/entry-epoch.ts';
import { describe, expect, it } from 'vitest';
import type { Message } from '../protocol/messages.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { deviceIn, joinThrough, listApp, sessionOf } from '../testing/test-device.ts';
import { arrives } from '../testing/envelopes.ts';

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

  it('SC-17, SC-18: drops an Entry or an ActionRefused from a member that is not the leader it follows', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceIn(world, 'Ana', 1), 'Ana');
    const ben = deviceIn(world, 'Ben', 2);
    const chloe = deviceIn(world, 'Chloe', 3);
    await joinThrough(ana, ben, 'Ben');
    await joinThrough(ana, chloe, 'Chloe');
    const other = chloe.logic.replica?.self;
    const session = ben.logic.replica?.session;
    if (other === undefined || session === undefined) throw new Error('expected three members');

    // An action entry that comes next in Ben's log, and a refusal of Ben's pending proposal.
    const action = { proposer: other, counter: 1, payload: 'from Chloe' };
    const entry: Message = {
      t: 'Entry',
      body: {
        n: session.last.n + 1,
        entryEpoch: new EntryEpoch(session.epoch, session.leader),
        previous: session.last.entryEpoch,
        kind: 'action',
        action,
      },
    };
    ben.logic.proposeAction('pending');
    const refusal: Message = { t: 'ActionRefused', body: { counter: 1, reason: 'rules' } };

    // From Chloe, who is not the leader Ben follows: dropped.
    arrives(world, ben, chloe, session.epoch, entry);
    arrives(world, ben, chloe, session.epoch, refusal);
    expect(ben.logic.replica?.session.last.n).toBe(session.last.n);
    expect(ben.logic.replica?.pending?.counter).toBe(1);
    // The same from Ana, the leader it follows: applied.
    arrives(world, ben, ana, session.epoch, entry);
    arrives(world, ben, ana, session.epoch, refusal);
    expect(ben.logic.replica?.session.last.n).toBe(session.last.n + 1);
    expect(ben.logic.replica?.pending).toBeUndefined();
  });
});
