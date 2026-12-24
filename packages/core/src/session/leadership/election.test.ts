import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { Entry } from '../../domain/entry.ts';
import type { Session } from '../../domain/session.ts';
import { EntryEpoch } from '../../domain/entry-epoch.ts';
import { Epoch } from '../../domain/epoch.ts';
import type { Message } from '../../protocol/messages.ts';
import {
  ELECTION_WAIT,
  HEARTBEAT_INTERVAL,
  LEAVE_GRACE,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import { decodeUtf8 } from '../../protocol/utf8.ts';
import { FakeWorld } from '../../testing/fake-world.ts';
import { MemoryStorage } from '../../testing/memory-storage.ts';
import {
  deviceIn,
  joinThrough,
  listApp,
  sessionOf,
  type TestDevice,
} from '../../testing/test-device.ts';
import {
  arrives,
  encodedEntryEpoch,
  encodedId,
  epochStarted,
  leading,
  sentBy,
  typesOf,
} from '../../testing/envelopes.ts';
import {
  entriesAfter,
  epoch,
  epochOf,
  fail,
  follows,
  idOf,
} from '../../testing/session-queries.ts';
import { danSilent, sessionWith } from '../../testing/scenarios.ts';

/**
 * Ana's messages to Ben are lost while Ben's reach her: Ben finds her
 * silent and starts an epoch, which reaches Chloe while she still hears Ana.
 */
async function benLeadsWhileChloeHearsAna(world: FakeWorld) {
  world.network.drop('Ana', 'Ben');
  await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
}

describe('SessionLogic, heartbeats', () => {
  it('DR-07: a member sends a `Heartbeat` every `HEARTBEAT_INTERVAL`, with the leader it follows and its last entry, and a device in no session sends none', async () => {
    const { world, ana, ben } = await sessionWith(2);
    const sent = sentBy(ben);
    await world.pass(HEARTBEAT_INTERVAL * 3);
    const beats = sent().filter(({ t }) => t === 'Heartbeat');
    expect(beats).toHaveLength(3);
    const last = ben.logic.replica?.session.last;
    expect(beats[0]?.body).toEqual({
      leader: encodedId(ana),
      lastSequence: last?.n,
      lastEntryEpoch: last === undefined ? undefined : encodedEntryEpoch(last.entryEpoch),
    });

    const alone = deviceIn(world, 'Eve', 5, [listApp], new MemoryStorage());
    const none = sentBy(alone);
    await world.pass(HEARTBEAT_INTERVAL * 3);
    expect(none()).toEqual([]);
  });
});

describe('SessionLogic, an election', () => {
  it('SC-19: no election before the leader has been silent for `SILENCE_TIMEOUT`, one then', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    let heard = world.clock.now();
    const message = ben.logic.message.bind(ben.logic);
    vi.spyOn(ben.logic, 'message').mockImplementation((link, bytes) => {
      if (JSON.parse(decodeUtf8(bytes) ?? '').from === encodedId(ana)) heard = world.clock.now();
      message(link, bytes);
    });
    await world.pass(HEARTBEAT_INTERVAL / 2);
    world.network.silence('Ana');
    const sent = sentBy(ben);
    await world.pass(heard + SILENCE_TIMEOUT - 1 - world.clock.now());
    expect(typesOf(sent())).not.toContain('EpochStarted');
    await world.pass(1);
    expect(typesOf(sent())).toContain('EpochStarted');
    expect([epochOf(ben), epochOf(chloe)]).toEqual([2, 2]);
  });

  it("SC-19: a follower that does not rank first waits `ELECTION_WAIT` for the first in rank, then ranks again without it; the new leader's `EpochStarted` leaves out a skipped candidate", async () => {
    const { world, ben, chloe, dan } = await sessionWith(4);
    // Ben's epoch reaches neither Chloe nor Dan.
    world.network.drop('Ben', 'Chloe', ['EpochStarted']);
    world.network.drop('Ben', 'Dan', ['EpochStarted']);
    world.network.silence('Ana');
    const sent = sentBy(chloe);
    await world.pass(SILENCE_TIMEOUT);
    expect(typesOf(sent())).not.toContain('EpochStarted');
    await world.pass(ELECTION_WAIT);
    const started = sent().find(({ t }) => t === 'EpochStarted');
    expect(started?.body['members']).toEqual([encodedId(chloe), encodedId(dan)]);
    expect(follows(dan, chloe)).toBe(true);
    expect(follows(chloe, chloe)).toBe(true);
    // Ben, a second leader of epoch 2, makes two groups meet: the merge keeps Chloe's, the larger (SC-28).
    await world.pass(HEARTBEAT_INTERVAL);
    expect([ben, chloe, dan].every((device) => follows(device, chloe))).toBe(true);
    expect([ben, chloe, dan].map(epochOf)).toEqual([3, 3, 3]);
  });

  it("DR-07: a leader's `Away` starts an election at once, a follower's does not", async () => {
    const { world, ben, chloe, devices } = await sessionWith(3);
    chloe.visibility.hide();
    await world.settle();
    expect(devices.map(epochOf)).toEqual([1, 1, 1]);
    chloe.visibility.show();
    devices[0]?.visibility.hide();
    await world.settle();
    expect(devices.map(epochOf)).toEqual([2, 2, 2]);
    expect(follows(chloe, ben)).toBe(true);
  });

  it('DR-07: a member back after `Away` is ranked again', async () => {
    const { world, ben, chloe } = await sessionWith(3);
    ben.visibility.hide();
    await world.settle();
    ben.visibility.show();
    await world.settle();
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect(follows(chloe, ben)).toBe(true);
    expect(follows(ben, ben)).toBe(true);
  });

  it('SC-19, DR-07: an election under way ends when its leader is heard again and not away', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    // Chloe alone misses Ana's messages: she ranks Ben first and waits for his epoch.
    world.network.drop('Ana', 'Chloe');
    const sent = sentBy(chloe);
    await world.pass(SILENCE_TIMEOUT);
    // Ana's next Heartbeat reaches her, before ELECTION_WAIT has passed: her election ends.
    world.network.restore('Chloe');
    await world.pass(ELECTION_WAIT * 2);
    expect(typesOf(sent())).not.toContain('EpochStarted');
    expect(follows(chloe, ana)).toBe(true);
    expect(epochOf(chloe)).toBe(1);

    // Ana's Away reaches Chloe alone, then her Back: Chloe's election ends again.
    world.network.drop('Ana', 'Ben', ['Away']);
    ana.visibility.hide();
    await world.settle();
    ana.visibility.show();
    await world.pass(ELECTION_WAIT * 2);
    expect(typesOf(sent())).not.toContain('EpochStarted');
    expect([follows(ben, ana), follows(chloe, ana)]).toEqual([true, true]);
  });

  it('SC-19: a kept `EpochStarted` whose sender is no longer heard is not followed: the device ranks', async () => {
    const { world, ben, chloe } = await sessionWith(3);
    await benLeadsWhileChloeHearsAna(world);
    expect([epochOf(ben), epochOf(chloe)]).toEqual([2, 1]);
    world.network.silence('Ben');
    await world.pass(SILENCE_TIMEOUT);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    // Chloe ranks only herself, above the epoch she kept aside.
    expect(follows(chloe, chloe)).toBe(true);
    expect(epochOf(chloe)).toBe(3);
  });

  it('SC-19: the kept `EpochStarted` is the one with the highest epoch, then the sender with the higher seniority, and the entries that its sender numbers meanwhile are applied once the device follows it', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    const arrive = (from: TestDevice, e: Epoch, message: Message) =>
      arrives(world, chloe, from, e, message);
    arrive(dan, epoch(2), epochStarted([dan, chloe], ana));
    arrive(ben, epoch(2), epochStarted([ben, chloe], ana));
    const last = chloe.logic.replica?.session.last ?? fail('expected a replica');
    const entry = (n: number, payload: string, leader: TestDevice): Entry => ({
      n,
      entryEpoch: new EntryEpoch(epoch(2), idOf(leader)),
      previous: n === last.n + 1 ? last.entryEpoch : new EntryEpoch(epoch(2), idOf(leader)),
      kind: 'action',
      action: { proposer: idOf(chloe), counter: 1, payload },
    });
    // Dan's entries are dropped: Ben ranks before him in epoch 2.
    arrive(dan, epoch(2), { t: 'Entry', body: entry(last.n + 1, 'by Dan', dan) });
    arrive(ben, epoch(2), { t: 'Entry', body: entry(last.n + 1, 'by Ben', ben) });
    expect([epochOf(chloe), follows(chloe, ana)]).toEqual([1, true]);

    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect(follows(chloe, ben)).toBe(true);
    expect(chloe.logic.replica?.session.log.at(-1)).toMatchObject({ n: last.n + 1 });
    expect(chloe.shown()?.appState).toMatchObject({ action: 'by Ben' });

    // A higher epoch replaces a kept one, whatever its sender's seniority.
    const { world: other, ana: ana2, ben: ben2, chloe: chloe2, dan: dan2 } = await sessionWith(4);
    arrives(other, chloe2, ben2, epoch(2), epochStarted([ben2, chloe2], ana2));
    arrives(other, chloe2, dan2, epoch(3), epochStarted([dan2, chloe2], ana2));
    other.network.silence('Ana');
    await other.pass(SILENCE_TIMEOUT);
    expect(follows(chloe2, dan2)).toBe(true);
    expect(epochOf(chloe2)).toBe(3);
  });

  it('DR-07: a `Heartbeat` from the leader it follows that names another leader starts its election, and it follows the kept `EpochStarted` that names it', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    await benLeadsWhileChloeHearsAna(world);
    expect([follows(chloe, ana), epochOf(chloe)]).toEqual([true, 1]);
    const last = chloe.logic.replica?.session.last ?? fail('expected a replica');
    arrives(world, chloe, ana, epoch(2), {
      t: 'Heartbeat',
      body: { leader: idOf(ben), lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    expect(follows(chloe, ben)).toBe(true);
    expect(epochOf(chloe)).toBe(2);
  });

  it('SC-19: a candidate skips the first in rank `ELECTION_WAIT` after its election started, though its former leader goes on sending `Heartbeat`s that name another leader', async () => {
    const { world, ana, ben, chloe } = await sessionWith(4);
    world.network.drop('Ana', 'Chloe');
    const last = chloe.logic.replica?.session.last ?? fail('expected a replica');
    const namingBen = (): void =>
      arrives(world, chloe, ana, epoch(2), {
        t: 'Heartbeat',
        body: { leader: idOf(ben), lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
      });
    // Ana's Heartbeat names Ben in a newer epoch: Chloe's election starts, Ben ranks first.
    namingBen();
    // Ana goes on with a Heartbeat each HEARTBEAT_INTERVAL until Chloe's ELECTION_WAIT ends.
    for (let waited = HEARTBEAT_INTERVAL; waited < ELECTION_WAIT; waited += HEARTBEAT_INTERVAL) {
      await world.pass(HEARTBEAT_INTERVAL);
      namingBen();
    }
    await world.pass(ELECTION_WAIT % HEARTBEAT_INTERVAL || HEARTBEAT_INTERVAL);
    // Ben sent no EpochStarted within ELECTION_WAIT: Chloe skipped him and leads.
    expect(follows(chloe, chloe)).toBe(true);
  });

  it("DR-07: a device whose page is hidden ranks nobody when its leader goes silent, and follows at once a new leader's `EpochStarted` that names it", async () => {
    const { world, ben, chloe } = await sessionWith(3);
    // Hidden, Chloe follows Ben's epoch at once, though she still hears Ana.
    chloe.visibility.hide();
    await benLeadsWhileChloeHearsAna(world);
    expect(follows(chloe, ben)).toBe(true);

    // Hidden, Dan's leader and Ben go silent: Dan ranks nobody, though he would rank first.
    const { world: other, ana: ana2, dan } = await sessionWith(4);
    dan.visibility.hide();
    await other.settle();
    for (const name of ['Ana', 'Ben', 'Chloe']) other.network.silence(name);
    const sent = sentBy(dan);
    await other.pass(SILENCE_TIMEOUT + ELECTION_WAIT * 3);
    expect(typesOf(sent())).not.toContain('EpochStarted');
    expect(follows(dan, ana2)).toBe(true);
  });

  it('DR-07: a device whose page is hidden follows at once the `EpochStarted` it kept aside when its leader goes silent, if its sender is heard', async () => {
    const { world, ben, chloe } = await sessionWith(3);
    await benLeadsWhileChloeHearsAna(world);
    expect(epochOf(chloe)).toBe(1);
    chloe.visibility.hide();
    await world.settle();
    const sent = sentBy(chloe);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect(follows(chloe, ben)).toBe(true);
    // Of her own messages, besides her LinkState once her link with Ana is quiet (Relays).
    const own = sent().filter(({ from, t }) => from === encodedId(chloe) && t !== 'LinkState');
    expect(typesOf(own)).toEqual(['EpochAck']);
  });

  it('DR-07: a device whose page becomes visible starts its election only if its leader is still silent, away or gone', async () => {
    const { world, ana, chloe } = await sessionWith(3);
    chloe.visibility.hide();
    await world.settle();
    chloe.visibility.show();
    await world.pass(ELECTION_WAIT);
    expect([follows(chloe, ana), epochOf(chloe)]).toEqual([true, 1]);

    // Hidden, Chloe waits while Ana and Ben go silent; visible again, she leads alone.
    chloe.visibility.hide();
    await world.settle();
    world.network.silence('Ana');
    world.network.silence('Ben');
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(epochOf(chloe)).toBe(1);
    chloe.visibility.show();
    await world.settle();
    expect(follows(chloe, chloe)).toBe(true);
    expect(epochOf(chloe)).toBe(2);
  });
});

describe('SessionLogic, disconnections', () => {
  it('SC-22: the leader numbers `participant-disconnected` for a member silent for `SILENCE_TIMEOUT`, which keeps its place, and every member that applies it says so', async () => {
    const { world, ana, chloe } = await sessionWith(3);
    const own = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    world.network.silence('Ben');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    for (const member of [ana, chloe]) {
      expect(entriesAfter(member, own)).toEqual(['participantDisconnected']);
      expect(
        member.logic.replica?.session.members.map(({ displayName, status }) => [
          displayName.text,
          status,
        ]),
      ).toEqual([
        ['Ana', 'connected'],
        ['Ben', 'disconnected'],
        ['Chloe', 'connected'],
      ]);
      expect(member.shown()?.messages.at(-1)).toMatchObject({
        code: 'participantDisconnected',
        values: { name: 'Ben' },
      });
    }
    // Numbered once: a member already disconnected is not numbered again.
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(entriesAfter(ana, own)).toEqual(['participantDisconnected']);
  });

  it('DR-17: a new leader that has caught up numbers `participant-disconnected` for the members already silent before its own kept proposals', async () => {
    const { world, ben, chloe } = await sessionWith(3);
    const own = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    world.network.silence('Ana');
    // Sent to Ana, lost: Ben keeps it pending and numbers it once he leads.
    ben.logic.proposeAction('mine');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(chloe, ben)).toBe(true);
    for (const member of [ben, chloe]) {
      expect(entriesAfter(member, own)).toEqual(['participantDisconnected', 'mine']);
    }
    expect(ben.logic.replica?.proposals).toEqual([]);
  });
});

/** The status that the member's replica gives this participant. */
const status = (member: TestDevice, of: TestDevice) =>
  member.logic.replica?.session.members.find(({ id }) => id.equals(idOf(of)))?.status;

/** Ben's messages to Ana lost while Ana's reach him: Ana numbers him disconnected, he keeps following her. */
async function benNumberedDisconnected(lost: readonly Message['t'][] = [], benReal = false) {
  const world = new FakeWorld();
  const [ana, ben, chloe] = ['Ana', 'Ben', 'Chloe'].map((name, at) =>
    deviceIn(world, name, at + 1, [listApp], new MemoryStorage(), name === 'Ben' && benReal),
  );
  if (ana === undefined || ben === undefined || chloe === undefined) fail('three devices');
  await sessionOf(ana, 'Ana');
  await joinThrough(ana, ben, 'Ben');
  await joinThrough(ana, chloe, 'Chloe');
  await world.pass(HEARTBEAT_INTERVAL);
  world.network.drop('Ben', 'Ana');
  if (lost.length > 0) {
    world.network.drop('Ana', 'Ben', lost);
    world.network.drop('Chloe', 'Ben', lost);
  }
  await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
  expect(status(ana, ben)).toBe('disconnected');
  expect(follows(ben, ana)).toBe(true);
  return { world, ana, ben, chloe, own: ana.logic.replica?.session.last.n ?? fail('a replica') };
}

/** A Heartbeat of the leader's: naming that leader, with the last entry of the given session. */
function beatNaming(leader: TestDevice, { last }: { last: Session['last'] }): Message {
  return {
    t: 'Heartbeat',
    body: { leader: idOf(leader), lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
  };
}

describe('SessionLogic, a member numbered disconnected that never left', () => {
  it.each([false, true])(
    'SC-22, SC-24: a leader caught up hears a `Heartbeat` naming it in its epoch from a member that its replica lists disconnected and numbers `participant-rejoined` once, with the realAddress it kept (%s), sent at once to every member; every device lists it connected again, and the leader says it is back (P-NEVERLEFT-02)',
    async (benReal) => {
      const { world, ana, ben, chloe, own } = await benNumberedDisconnected([], benReal);
      world.network.restore('Ben');
      for (
        let waited = 0;
        entriesAfter(ana, own).length === 0 && waited < 2 * HEARTBEAT_INTERVAL;
        waited += 50
      ) {
        await world.pass(50);
      }
      // No Heartbeat of Ana's yet: Chloe has the entry from Ana's broadcast, not from a resync.
      await world.settle();
      for (const member of [ana, ben, chloe]) {
        expect(entriesAfter(member, own)).toEqual(['participantRejoined']);
        expect(status(member, ben)).toBe('connected');
      }
      const entry = ana.logic.replica?.session.log.at(-1);
      expect(entry?.kind === 'participantRejoined' && entry.realAddress).toBe(benReal);
      expect(
        ana.logic.replica?.session.members.find(({ id }) => id.equals(idOf(ben)))?.realAddress,
      ).toBe(benReal);
      expect(ana.shown()?.messages.at(-1)).toMatchObject({
        code: 'participantBack',
        values: { name: 'Ben' },
      });
      await world.pass(3 * HEARTBEAT_INTERVAL);
      expect(entriesAfter(ana, own)).toEqual(['participantRejoined']);
    },
  );

  it('SC-22, SC-24: the member that missed its `participant-disconnected` entry resyncs at the `participant-rejoined` entry, its `ResyncRequest` answered once it is listed connected (P-NEVERLEFT-05)', async () => {
    const { world, ana, ben, own } = await benNumberedDisconnected(['Entry']);
    expect(ben.logic.replica?.session.last.n).toBe(own - 1);
    world.network.restore('Ben');
    world.network.restore('Ana');
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(entriesAfter(ben, own - 1)).toEqual(['participantDisconnected', 'participantRejoined']);
    expect(status(ben, ben)).toBe('connected');
    expect(ben.logic.replica?.session.last).toEqual(ana.logic.replica?.session.last);
  });

  it('SC-22: no `participant-rejoined` for a `Heartbeat` of a member listed disconnected naming another leader (P-NEVERLEFT-04)', async () => {
    const { world, ana, ben, chloe, own } = await benNumberedDisconnected();
    const session = ana.logic.replica?.session ?? fail('a replica');
    arrives(world, ana, ben, session.epoch, beatNaming(chloe, session));
    await world.settle();
    expect(entriesAfter(ana, own)).toEqual([]);
    expect(status(ana, ben)).toBe('disconnected');
  });

  it('SC-22: no `participant-rejoined` for a `Heartbeat` of a member listed disconnected naming this leader in an older epoch (P-NEVERLEFT-04)', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + 2 * HEARTBEAT_INTERVAL);
    expect(follows(chloe, ben)).toBe(true);
    expect(status(ben, ana)).toBe('disconnected');
    const own = ben.logic.replica?.session.last.n ?? fail('a replica');
    const anas = ana.logic.replica?.session ?? fail('a replica');
    arrives(world, ben, ana, Epoch.FIRST, beatNaming(ben, anas));
    await world.settle();
    expect(entriesAfter(ben, own)).toEqual([]);
    expect(status(ben, ana)).toBe('disconnected');
  });

  it('SC-22, SC-28: no `participant-rejoined` while a merge is under way on the leader, one once that merge is dropped (P-NEVERLEFT-02)', async () => {
    const { world, ana, ben, dan } = await sessionWith(4);
    world.network.drop('Ben', 'Ana');
    await danSilent(world);
    expect(status(ana, ben)).toBe('disconnected');
    const own = ana.logic.replica?.session.last.n ?? fail('a replica');
    // Dan leads alone: Ana starts a merge, and her summary never reaches him.
    arrives(world, ana, dan, epoch(2), leading(dan));
    world.network.restore('Ben');
    await world.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL);
    expect(entriesAfter(ana, own)).toEqual([]);
    await world.pass(3 * HEARTBEAT_INTERVAL);
    expect(entriesAfter(ana, own)).toEqual(['participantRejoined']);
  });

  it('SC-22: no `participant-rejoined` for a `Heartbeat` naming this leader in a newer epoch than its own (P-NEVERLEFT-02)', async () => {
    const { world, ana, ben, own } = await benNumberedDisconnected();
    const session = ana.logic.replica?.session ?? fail('a replica');
    arrives(world, ana, ben, epoch(session.epoch.number + 1), beatNaming(ana, session));
    await world.settle();
    expect(entriesAfter(ana, own)).toEqual([]);
  });

  it('SC-22: a device that does not lead numbers nothing for a `Heartbeat` naming it from a member listed disconnected (P-NEVERLEFT-02)', async () => {
    const { world, ana, ben, dan } = await sessionWith(4);
    await danSilent(world);
    expect(status(ben, dan)).toBe('disconnected');
    const own = ben.logic.replica?.session.last.n ?? fail('a replica');
    const session = ben.logic.replica?.session ?? fail('a replica');
    arrives(world, ben, dan, session.epoch, beatNaming(ben, session));
    await world.settle();
    expect(entriesAfter(ben, own)).toEqual([]);
    expect(follows(ben, ana)).toBe(true);
  });

  it('SC-22, DR-17: a new leader that has not caught up numbers nothing for a `Heartbeat` naming it in its epoch from a member listed disconnected (P-NEVERLEFT-02)', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    await danSilent(world);
    // Chloe's EpochAck is lost: Ben waits ELECTION_WAIT for it before he catches up.
    world.network.drop('Chloe', 'Ben', ['EpochAck']);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    for (let waited = 0; !follows(ben, ben) && waited < 2 * ELECTION_WAIT; waited += 10) {
      await world.pass(10);
    }
    expect(follows(ben, ben)).toBe(true);
    const own = ben.logic.replica?.session.last.n ?? fail('a replica');
    const session = ben.logic.replica?.session ?? fail('a replica');
    arrives(world, ben, dan, session.epoch, beatNaming(ben, session));
    await world.settle();
    expect(entriesAfter(ben, own)).toEqual([]);
    // Caught up, its first entry disconnects the silent Ana (DR-17); Dan's one Heartbeat brought nothing.
    await world.pass(ELECTION_WAIT);
    expect(entriesAfter(ben, own)).toEqual(['participantDisconnected']);
    expect(status(chloe, ana)).toBe('disconnected');
  });
});

/** A session of an app whose minimum is this, with these devices joined in order through the first. */
async function pausingSession(min: number, names: readonly string[]) {
  const pausingApp: AppContract<Json> = { ...listApp, minParticipants: min };
  const world = new FakeWorld();
  const devices = names.map((name, at) =>
    deviceIn(world, name, at + 1, [pausingApp], new MemoryStorage()),
  );
  const [first, ...others] = devices;
  if (first === undefined) throw new Error('expected a device');
  await sessionOf(first, names[0] ?? '');
  for (const [at, other] of others.entries()) await joinThrough(first, other, names[at + 1] ?? '');
  return { world, devices };
}

describe('SessionLogic, a paused app', () => {
  it("DR-17: alone below the app's minimum, a new leader keeps its pending proposal pending, neither numbered nor refused, and numbers it once the group has its minimum again", async () => {
    const { world, devices } = await pausingSession(2, ['Ana', 'Ben', 'Chloe']);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined) fail('expected devices');
    // Chloe leaves first, so that Ana and Ben are the app's minimum.
    chloe.logic.leave();
    await world.pass(LEAVE_GRACE);
    const own = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    world.network.silence('Ana');
    ben.logic.proposeAction('mine');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(ben, ben)).toBe(true);
    expect(entriesAfter(ben, own)).toEqual(['participantDisconnected']);
    expect(ben.logic.replica?.session.isPaused()).toBe(true);
    expect(ben.shown()?.paused).toBe(true);
    expect(ben.logic.replica?.proposals.map(({ payload }) => payload)).toEqual(['mine']);
    const dan = deviceIn(
      world,
      'Dan',
      4,
      [{ ...listApp, minParticipants: 2 }],
      new MemoryStorage(),
    );
    await joinThrough(ben, dan, 'Dan');
    expect(entriesAfter(ben, own)).toEqual([
      'participantDisconnected',
      'participantJoined',
      'mine',
    ]);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });

  it("DR-17: a follower's proposal to a paused leader is refused with `paused`; the follower keeps it pending and sends it again, with the same counter, once an entry shows the app no longer paused, where it is numbered once", async () => {
    const { world, devices } = await pausingSession(3, ['Ana', 'Ben', 'Chloe']);
    const [ana, ben] = devices;
    if (ana === undefined || ben === undefined) fail('expected devices');
    const own = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    world.network.silence('Chloe');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ana.logic.replica?.session.isPaused()).toBe(true);
    const fromBen = sentBy(ben);
    const fromAna = sentBy(ana);
    ben.logic.proposeAction('by Ben');
    await world.settle();
    expect(fromAna().filter(({ t }) => t === 'ActionRefused')).toEqual([
      expect.objectContaining({ body: { counter: 1, reason: 'paused' } }),
    ]);
    expect(ben.logic.replica?.proposals.map(({ counter }) => counter)).toEqual([1]);
    const dan = deviceIn(
      world,
      'Dan',
      4,
      [{ ...listApp, minParticipants: 3 }],
      new MemoryStorage(),
    );
    await joinThrough(ana, dan, 'Dan');
    expect(entriesAfter(ana, own)).toEqual([
      'participantDisconnected',
      'participantJoined',
      'by Ben',
    ]);
    expect(entriesAfter(ben, own)).toEqual(entriesAfter(ana, own));
    expect(ben.logic.replica?.proposals).toEqual([]);
    expect(
      fromBen()
        .filter(({ t }) => t === 'ProposeAction')
        .map(({ body }) => body['counter']),
    ).toEqual([1, 1]);
  });
});

describe('SessionLogic, the entries held with a kept `EpochStarted`', () => {
  it('SC-28: the entries held with a kept `EpochStarted` are 16 at most, later ones dropped, and resync fills their gap once the device follows its sender', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    const before = chloe.logic.replica?.session.last.n ?? fail('expected a replica');
    await benLeadsWhileChloeHearsAna(world);
    await world.pass(ELECTION_WAIT);
    expect([follows(ben, ben), follows(chloe, ana)]).toEqual([true, true]);
    for (let k = 1; k <= 20; k += 1) ben.logic.proposeAction(k);
    await world.settle();
    // Ben's participant-disconnected for Ana, then his 20 actions: 21 entries, 16 held by Chloe.
    const bens = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    expect(bens).toBe(before + 21);
    const fromChloe = sentBy(chloe);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(follows(chloe, ben)).toBe(true);
    expect(fromChloe().find(({ t }) => t === 'ResyncRequest')?.body['lastSequence']).toBe(
      before + 16,
    );
    expect(chloe.logic.replica?.session.last.n).toBe(bens);
    expect(entriesAfter(chloe, before)).toEqual(entriesAfter(ben, before));
  });
});

describe('SessionLogic, leaving', () => {
  it('SC-29: a participant that leaves sends `Leave` to everyone, closes its links `LEAVE_GRACE` later, and shows the home screen, its record keeping only the language and the sound and vibration choice', async () => {
    const { world, ben } = await sessionWith(3);
    ben.logic.setLanguage('fr');
    const sent = sentBy(ben);
    ben.logic.leave();
    expect(typesOf(sent())).toEqual(['Leave', 'Leave']);
    expect(ben.shown()).toMatchObject({ screen: 'shell', participants: [], messages: [] });
    expect(await ben.ports.storage.load()).toEqual({ feedback: true, language: 'fr' });
    await world.pass(LEAVE_GRACE - 1);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    await world.pass(1);
    expect(world.network.openLinks('Ben')).toEqual([]);
    // Out of the session, it sends nothing more, and leaving again does nothing.
    ben.logic.leave();
    await world.pass(HEARTBEAT_INTERVAL * 2);
    expect(typesOf(sent())).toEqual(['Leave', 'Leave']);
  });

  it('SC-19, SC-29: a member that sent `Leave` is neither ranked nor named, and the new leader removes it once caught up', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    const started = sentBy(chloe);
    const leaving = idOf(ben);
    // Ana goes silent, then Ben leaves while Chloe and Dan still hear him.
    world.network.silence('Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    ben.logic.leave();
    await world.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL);
    // Chloe ranks first at once, Ben left out, and names only Dan and herself.
    expect([follows(chloe, chloe), follows(dan, chloe)]).toEqual([true, true]);
    expect(started().find(({ t }) => t === 'EpochStarted')?.body['members']).toEqual([
      encodedId(chloe),
      encodedId(dan),
    ]);
    // Her first entry in epoch 2 removes Ben, on every replica; the next disconnects Ana.
    for (const member of [chloe, dan]) {
      const last = member.logic.replica?.session.log.at(-2);
      expect(last).toMatchObject({ kind: 'participantLeft', subject: leaving });
      expect(member.logic.replica?.session.log.at(-1)).toMatchObject({
        kind: 'participantDisconnected',
        subject: idOf(ana),
      });
      expect(last?.entryEpoch.epoch).toEqual(epoch(2));
      expect(
        member.logic.replica?.session.members.map(({ displayName }) => displayName.text),
      ).toEqual(['Ana', 'Chloe', 'Dan']);
      expect(member.shown()?.messages.at(-1)).toMatchObject({
        code: 'participantDisconnected',
        values: { name: 'Ana' },
      });
    }
    expect(follows(ana, ana)).toBe(true);
  });

  it('SC-29: a device that left and joins a session next keeps no role, election, catching up or kept proposal from the first', async () => {
    const { world, ben, chloe, dan } = await sessionWith(3);
    // Ben leads epoch 2 and is catching up, Chloe's EpochAck lost, when Chloe and he propose.
    world.network.drop('Chloe', 'Ben', ['EpochAck']);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect([epochOf(ben), epochOf(chloe), follows(chloe, ben)]).toEqual([2, 2, true]);
    chloe.logic.proposeAction({ by: 'Chloe' });
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    expect(ben.logic.replica?.session.log.filter(({ kind }) => kind === 'action')).toEqual([]);

    // He leaves before ELECTION_WAIT ends, then joins Dan's session.
    ben.logic.leave();
    await world.pass(ELECTION_WAIT);
    await sessionOf(dan, 'Dan');
    const sent = sentBy(ben);
    await joinThrough(dan, ben, 'Ben');
    await world.pass(HEARTBEAT_INTERVAL * 2);
    expect(typesOf(sent()).filter((t) => t !== 'JoinRequest' && t !== 'LinkState')).toEqual([]);
    expect(follows(ben, dan)).toBe(true);

    // Dan goes silent: Ben leads the epoch after the first, and numbers nothing from the session he left.
    world.network.silence('Dan');
    await world.pass(SILENCE_TIMEOUT);
    expect([follows(ben, ben), epochOf(ben)]).toEqual([true, 2]);
    expect(ben.logic.replica?.session.log.filter(({ kind }) => kind === 'action')).toEqual([]);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });
});
