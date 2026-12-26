import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it } from 'vitest';
import { EntryEpoch } from '../../domain/entry-epoch.ts';
import {
  ELECTION_WAIT,
  ENTRIES_WAIT,
  HEARTBEAT_INTERVAL,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import { FakeWorld } from '../../testing/fake-world.ts';
import { MemoryStorage } from '../../testing/memory-storage.ts';
import {
  deviceIn,
  joinThrough,
  listApp,
  sessionOf,
  type TestDevice,
} from '../../testing/test-device.ts';
import { arrives, encodedId, sentBy, typesOf } from '../../testing/envelopes.ts';
import {
  entriesAfter,
  epoch,
  epochOf,
  fail,
  follows,
  idOf,
} from '../../testing/session-queries.ts';
import { sessionWith } from '../../testing/scenarios.ts';

/**
 * Ana numbers Chloe's first action, which reaches Chloe and Dan, then her
 * second, which reaches Chloe only; Ben has neither when Ana goes silent.
 */
async function longerLogs() {
  const session = await sessionWith(4);
  const { world, chloe } = session;
  world.network.drop('Ana', 'Ben', ['Entry']);
  chloe.logic.proposeAction('first');
  await world.settle();
  world.network.drop('Ana', 'Dan', ['Entry']);
  chloe.logic.proposeAction('second');
  await world.settle();
  return session;
}

/** The device closes every link it has. */
function closeAll(device: TestDevice, name: string, world: FakeWorld): void {
  for (const link of world.network.openLinks(name)) device.transport.close(link);
}

describe('SessionLogic, a new leader catching up', () => {
  it("SC-19: a source answers `EntriesRequest` with the `Entries` after the new leader's last entry when its log holds that entry", async () => {
    const { world, ben, chloe } = await longerLogs();
    const sent = sentBy(chloe);
    const last = ben.logic.replica?.session.last ?? fail('expected a replica');
    const ask = (lastSequence: number, lastEntryEpoch: EntryEpoch) =>
      arrives(world, chloe, ben, epoch(1), {
        t: 'EntriesRequest',
        body: { lastSequence, lastEntryEpoch },
      });
    ask(last.n, last.entryEpoch);
    ask(last.n, new EntryEpoch(epoch(2), last.entryEpoch.leader));
    const replies = sent().filter(({ t }) => t === 'Entries');
    expect(replies).toEqual([
      expect.objectContaining({
        to: encodedId(ben),
        body: {
          entries: [
            expect.objectContaining({ n: last.n + 1 }),
            expect.objectContaining({ n: last.n + 2 }),
          ],
        },
      }),
    ]);
  });

  it('SC-19: a new leader sends `EntriesRequest` again when its route to the source changes, and gives up a source that does not answer within `ENTRIES_WAIT` for the next longest log acknowledged by a member still heard', async () => {
    const { world, ben, chloe, dan } = await longerLogs();
    const own = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    // Chloe's answers never reach Ben, on their link or through Dan.
    world.network.drop('Chloe', 'Ben', ['Entries']);
    world.network.drop('Chloe', 'Dan', ['Entries']);
    const toChloe = sentBy(ben);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    const requests = (to: TestDevice) =>
      toChloe().filter(
        ({ t, to: receiver }) => t === 'EntriesRequest' && receiver === encodedId(to),
      );
    expect(requests(chloe)).toHaveLength(1);

    // Ben's link with Chloe closes: he asks again, through Dan.
    await world.pass(ENTRIES_WAIT / 2);
    const [, benToChloe] = world.network.openLinks('Ben');
    if (benToChloe === undefined) throw new Error('expected a link');
    ben.transport.close(benToChloe);
    await world.settle();
    expect(requests(chloe).length).toBeGreaterThan(1);
    expect(requests(dan)).toHaveLength(0);
    // ENTRIES_WAIT counts from the first request for the page, not from the route change (K4).
    await world.pass(ENTRIES_WAIT / 2 - 1);
    expect(requests(dan)).toHaveLength(0);
    await world.pass(1);
    // Chloe given up, Ben fetches Dan's shorter log, then leads, Ana disconnected.
    expect(requests(dan)).toHaveLength(1);
    expect(ben.logic.replica?.session.last.n).toBe(own + 2);
    expect(follows(dan, ben)).toBe(true);
    ben.logic.proposeAction('third');
    await world.settle();
    expect(ben.logic.replica?.session.last.n).toBe(own + 3);
  });

  it('K4: a source whose route changes without closing, a link becoming quiet then carrying again, is given up `ENTRIES_WAIT` after the first request for each page', async () => {
    const { world, ana, ben, chloe, dan } = await longerLogs();
    // Ben's and Chloe's link carries nothing either way: quiet at both ends, Dan relays between them.
    world.network.drop('Chloe', 'Ben');
    world.network.drop('Ben', 'Chloe');
    world.network.drop('Chloe', 'Dan', ['Entries']);
    const sent = sentBy(ben);
    const requests = (to: TestDevice) =>
      sent().filter(({ t, to: receiver }) => t === 'EntriesRequest' && receiver === encodedId(to));
    // Ana's links close: no route goes through her.
    closeAll(ana, 'Ana', world);
    await world.pass(SILENCE_TIMEOUT);
    expect(follows(dan, ben)).toBe(true);
    expect(requests(chloe)).toHaveLength(1);
    const first = world.clock.now();

    // Halfway, their link carries messages again, Chloe's answers still lost: Ben asks again, directly.
    await world.pass(ENTRIES_WAIT / 2);
    world.network.restore('Chloe');
    world.network.drop('Chloe', 'Ben', ['Entries']);
    world.network.drop('Chloe', 'Dan', ['Entries']);
    chloe.visibility.hide();
    await world.settle();
    chloe.visibility.show();
    await world.settle();
    expect(requests(chloe).length).toBeGreaterThan(1);
    // Chloe is given up ENTRIES_WAIT after the first request, for Dan's shorter log.
    await world.pass(first + ENTRIES_WAIT - 1 - world.clock.now());
    expect(requests(dan)).toHaveLength(0);
    await world.pass(1);
    expect(requests(dan)).toHaveLength(1);
  });

  it('SC-19: a new leader gives up at once a source that no route reaches, as it chooses its source or once the route to it is gone', async () => {
    // Ana's and then Chloe's links all close: no route reaches Chloe, whom Ben still hears.
    const chosen = await longerLogs();
    const own = chosen.ben.logic.replica?.session.last.n ?? fail('expected a replica');
    // Dan's EpochAck is lost: Ben waits ELECTION_WAIT for it, Chloe's in.
    chosen.world.network.drop('Dan', 'Ben', ['EpochAck']);
    const sent = sentBy(chosen.ben);
    closeAll(chosen.ana, 'Ana', chosen.world);
    await chosen.world.pass(SILENCE_TIMEOUT);
    expect([follows(chosen.ben, chosen.ben), epochOf(chosen.ben)]).toEqual([true, 2]);
    closeAll(chosen.chloe, 'Chloe', chosen.world);
    await chosen.world.pass(ELECTION_WAIT);
    // Chloe given up as Ben chose her, and no other log acknowledged: Ben numbers at once.
    expect(sent().filter(({ t }) => t === 'EntriesRequest')).toEqual([]);
    chosen.ben.logic.proposeAction('third');
    await chosen.world.settle();
    expect(chosen.ben.logic.replica?.session.last.n).toBe(own + 2);

    const gone = await longerLogs();
    const { world, ana, ben, chloe, dan } = gone;
    // Chloe's answers never reach Ben, on their link or through Dan.
    world.network.drop('Chloe', 'Ben', ['Entries']);
    world.network.drop('Chloe', 'Dan', ['Entries']);
    const requests = sentBy(ben);
    const to = (device: TestDevice) =>
      requests().filter(
        ({ t, to: receiver }) => t === 'EntriesRequest' && receiver === encodedId(device),
      );
    closeAll(ana, 'Ana', world);
    await world.pass(SILENCE_TIMEOUT);
    expect(to(chloe).length).toBeGreaterThan(0);
    closeAll(chloe, 'Chloe', world);
    await world.settle();
    // No route reaches Chloe: Ben gives her up at once, and fetches Dan's log.
    expect(to(dan)).toHaveLength(1);
    expect(ben.logic.replica?.session.last.n).toBe(own + 2);
    expect(follows(dan, ben)).toBe(true);
  });

  it('SC-19: a new leader gives up a source whose page brings no new entry, for the next longest log acknowledged', async () => {
    const { world, ben, chloe, dan } = await longerLogs();
    const own = ben.logic.replica?.session.log.at(-1) ?? fail('expected an entry');
    // Chloe's answers never reach Ben, on their link or through Dan.
    world.network.drop('Chloe', 'Ben', ['Entries']);
    world.network.drop('Chloe', 'Dan', ['Entries']);
    const requests = sentBy(ben);
    const to = (device: TestDevice) =>
      requests().filter(
        ({ t, to: receiver }) => t === 'EntriesRequest' && receiver === encodedId(device),
      );
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect(to(chloe)).toHaveLength(1);
    // A page from Chloe that holds only an entry Ben has: Ben gives her up at once for Dan.
    arrives(world, ben, chloe, epoch(2), { t: 'Entries', body: { entries: [own] } });
    await world.settle();
    expect(to(dan)).toHaveLength(1);
    expect(ben.logic.replica?.session.last.n).toBe(own.n + 2);
  });
});

describe("SessionLogic, a source's `Snapshot`", () => {
  it("DR-03: a source whose log does not hold the new leader's last entry answers its `EntriesRequest` with a `Snapshot`, which the new leader adopts, its kept proposals following the snapshot; SC-28: it tells the new leader that its actions were discarded when the entries it replaces hold one of them", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('one');
    ana.logic.proposeAction('two');
    await world.settle();
    world.network.silence('Ana');
    ben.logic.proposeAction('lost');
    // Ben's log went another way at the next number, with that action of his own.
    arrives(world, ben, ana, epoch(1), {
      t: 'Entry',
      body: {
        n: before + 1,
        entryEpoch: new EntryEpoch(epoch(1), idOf(chloe)),
        previous: (ben.logic.replica?.session.last ?? fail('expected a replica')).entryEpoch,
        kind: 'action',
        action: { proposer: idOf(ben), counter: 1, payload: 'lost' },
      },
    });
    ben.logic.proposeAction('kept');
    const snapshots = sentBy(chloe);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(chloe, ben)).toBe(true);
    expect(snapshots().filter(({ t }) => t === 'Snapshot')).toHaveLength(1);
    expect(ben.shown()?.messages.some(({ code }) => code === 'actionsLost')).toBe(true);
    // The snapshot's 'one' and 'two', then Ana disconnected and Ben's kept proposal.
    expect(ben.logic.replica?.session.last.n).toBe(before + 4);
    expect(entriesAfter(ben, before + 2)).toEqual(['participantDisconnected', 'kept']);
    expect(entriesAfter(chloe, before)).toEqual(['one', 'two', 'participantDisconnected', 'kept']);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });
});

describe("SessionLogic, the leader's own proposals and kept join requests", () => {
  it('SC-08, SC-19: a JoinRequest that reaches a new leader while it catches up is kept aside, then handled once it has caught up, after its own kept proposals and the ProposeAction that came first', async () => {
    const { world, ben, chloe, dan } = await longerLogs();
    const own = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    // Chloe's answers never reach Ben: he catches up from Dan, ENTRIES_WAIT later.
    world.network.drop('Chloe', 'Ben', ['Entries']);
    world.network.drop('Chloe', 'Dan', ['Entries']);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect([follows(ben, ben), follows(dan, ben), follows(chloe, ben)]).toEqual([true, true, true]);
    ben.logic.proposeAction('by Ben');
    dan.logic.proposeAction('by Dan');
    await world.settle();
    const eve = deviceIn(world, 'Eve', 5, [listApp], new MemoryStorage());
    await joinThrough(ben, eve, 'Eve');
    // All kept aside: nothing numbered, Eve not welcomed.
    expect(entriesAfter(ben, own)).toEqual([]);
    expect(eve.logic.replica).toBeUndefined();

    await world.pass(ENTRIES_WAIT);
    expect(entriesAfter(ben, own)).toEqual([
      'first',
      'participantDisconnected',
      'by Ben',
      'by Dan',
      'participantJoined',
    ]);
    expect(eve.logic.replica?.session.members).toHaveLength(5);
    expect(entriesAfter(dan, own)).toEqual(entriesAfter(ben, own));
  });

  it("SC-18, DR-17: the leader's own proposal that the app refuses, by its rules or while paused, is dropped, sent to no one, and its next one is numbered", async () => {
    const pickyApp: AppContract<Json> = {
      ...listApp,
      minParticipants: 2,
      validate: (_state, action) => action !== 'refused',
    };
    const world = new FakeWorld();
    const [ana, ben] = ['Ana', 'Ben'].map((name, at) =>
      deviceIn(world, name, at + 1, [pickyApp], new MemoryStorage()),
    );
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    await sessionOf(ana, 'Ana');
    // Alone, below the app's minimum: paused.
    ana.logic.proposeAction('while paused');
    await world.settle();
    expect(ana.logic.replica?.proposals).toEqual([]);
    await joinThrough(ana, ben, 'Ben');
    const own = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    const sent = sentBy(ana);
    ana.logic.proposeAction('refused');
    ana.logic.proposeAction('next');
    await world.settle();
    expect(entriesAfter(ana, own)).toEqual(['next']);
    expect(entriesAfter(ben, own)).toEqual(['next']);
    expect(ana.logic.replica?.proposals).toEqual([]);
    expect(typesOf(sent())).toEqual(['Entry']);
  });
});
