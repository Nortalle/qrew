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
  JOIN_RETRY,
  LEAVE_GRACE,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import { decodeUtf8 } from '../../protocol/utf8.ts';
import { FakeWorld } from '../../testing/fake-world.ts';
import { MemoryStorage } from '../../testing/memory-storage.ts';
import {
  codeOf,
  deviceIn,
  joinThrough,
  listApp,
  read,
  reloadIn,
  sessionOf,
  type TestDevice,
} from '../../testing/test-device.ts';
import {
  arrives,
  dansSummary,
  encodedEntryEpoch,
  encodedId,
  epochStarted,
  lastBody,
  leading,
  membershipNumbered,
  type Sent,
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
import { comeBack, danSilent, sessionWith } from '../../testing/scenarios.ts';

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

describe('SessionLogic, a leader whose own replica lists it disconnected', () => {
  it('SC-22, SC-24: a follower that its leader numbered disconnected while it kept following, and that then leads, numbers `participant-rejoined` for itself once caught up, with its kept `realAddress`, before the upkeep`s `participant-left` and `participant-disconnected`, and its group lists it connected (P-NEVERLEFT-06, P-CATCH-07)', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    // Ben's messages stop reaching Ana: she numbers him disconnected, and he applies it.
    world.network.drop('Ben', 'Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect([follows(ben, ana), status(ben, ben)]).toEqual([true, 'disconnected']);
    const kept = ben.logic.replica?.session.members.find(({ id }) => id.equals(idOf(ben)));
    const sent = sentBy(ben);
    const leaver = encodedId(chloe);
    world.network.silence('Ana');
    chloe.logic.leave();
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(ben, ben)).toBe(true);
    expect(status(ben, ben)).toBe('connected');
    expect(membershipNumbered(sent())).toEqual([
      {
        kind: 'participant-rejoined',
        subject: encodedId(ben),
        realAddress: kept?.realAddress ?? fail('expected Ben listed'),
      },
      { kind: 'participant-left', subject: leaver },
      { kind: 'participant-disconnected', subject: encodedId(ana) },
    ]);
  });

  it('SC-22, SC-25: a follower numbered disconnected whose page reloads, leading its own epoch, numbers `participant-rejoined` for itself once caught up (P-NEVERLEFT-06)', async () => {
    const { world, ben } = await sessionWith(2);
    world.network.drop('Ben', 'Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(status(ben, ben)).toBe('disconnected');
    const back = reloadIn(world, ben, 41);
    await back.logic.resumeAfterReload();
    await world.settle();
    expect(follows(back, back)).toBe(true);
    expect(status(back, back)).toBe('connected');
  });

  it('SC-22: a leader caught up that its replica lists connected numbers no `participant-rejoined` for itself (P-NEVERLEFT-06)', async () => {
    const { world, ana, ben } = await sessionWith(2);
    const sent = sentBy(ben);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(ben, ben)).toBe(true);
    expect(membershipNumbered(sent())).toEqual([
      { kind: 'participant-disconnected', subject: encodedId(ana) },
    ]);
  });
});

/**
 * Ana leads Ben and Chloe, then her page reloads: she resumes leading an
 * epoch of her own, above the saved one, while Ben and Chloe still follow
 * her in the saved epoch, their links to her closed.
 */
async function anaResumed() {
  const session = await sessionWith(3);
  const { world, ana } = session;
  const back = reloadIn(world, ana, 31);
  await back.logic.resumeAfterReload();
  return { ...session, back, saved: epochOf(session.ben) ?? fail('expected an epoch') };
}

/** The messages of the resumed leader that show it leading its epoch above the saved one. */
const resumedSays: readonly [string, (back: TestDevice) => Message][] = [
  ['its `Heartbeat` naming itself', (back) => leading(back)],
  [
    'its `GroupSummary`',
    (back) => ({
      t: 'GroupSummary',
      body: back.logic.replica?.session.summary([idOf(back)]) ?? fail('replica'),
    }),
  ],
  ['its `EpochStarted` that does not name the follower', (back) => epochStarted([back], back)],
];

/**
 * Ana leads Ben and Chloe, Dan a session of his own. Ana's summary, naming
 * Dan as her partner in the saved epoch, reaches Ben: his part of her merge
 * is under way. When decided, Dan's summary reaches him too, and his part is
 * decided for Ana's branch, the larger group's.
 */
async function benInAnasMerge(decided = false) {
  const session = await sessionWith(3);
  const { world, ana, ben, chloe, dan } = session;
  await sessionOf(dan, 'Dan');
  const saved = epochOf(ben) ?? fail('expected an epoch');
  const summary =
    ana.logic.replica?.session.summary([idOf(ana), idOf(ben), idOf(chloe)], idOf(dan)) ??
    fail('replica');
  arrives(world, ben, ana, epoch(saved), { t: 'GroupSummary', body: summary });
  if (decided)
    arrives(world, ben, dan, epoch(saved), dansSummary(ana, dan, epoch(saved), [dan], ana));
  return { ...session, saved };
}

/** Ana's Heartbeat naming herself, with Ben's last entry, or one beyond it. */
const anaBeat = (ana: TestDevice, ben: TestDevice, beyond = 0): Message => {
  const { lastSequence, lastEntryEpoch } = lastBody(ben);
  return {
    t: 'Heartbeat',
    body: { leader: idOf(ana), lastSequence: lastSequence + beyond, lastEntryEpoch },
  };
};

const resyncsFrom = (sent: readonly Sent[], device: TestDevice) =>
  sent.filter(({ t, from }) => t === 'ResyncRequest' && from === encodedId(device));

describe('SessionLogic, a leader that resumed', () => {
  it.each(resumedSays)(
    'SC-25: a follower that receives %s, in an epoch above its own, sends that leader one `ResyncRequest`, and with no `EpochStarted` of it naming the follower within `HEARTBEAT_INTERVAL` starts its election without ranking it, in an epoch above that leader`s (P-RESUME-04, P-ORDER-48)',
    async (_, says) => {
      const { world, ben, back } = await anaResumed();
      const above = epochOf(back) ?? fail('expected an epoch');
      const sent = sentBy(ben);
      arrives(world, ben, back, epoch(above), says(back));
      await world.pass(HEARTBEAT_INTERVAL - 1);
      const last = ben.logic.replica?.session.last ?? fail('replica');
      expect(
        sent()
          .filter(({ t }) => t === 'ResyncRequest')
          .map(({ to, body }) => ({ to, body })),
      ).toEqual([
        {
          to: encodedId(back),
          body: { lastSequence: last.n, lastEntryEpoch: encodedEntryEpoch(last.entryEpoch) },
        },
      ]);
      expect(follows(ben, back)).toBe(true);
      expect(sent().some(({ t, from }) => t === 'EpochStarted' && from === encodedId(ben))).toBe(
        false,
      );
      await world.pass(1);
      // Ana, first in seniority, is not ranked: Ben leads at once, above her epoch.
      expect(follows(ben, ben)).toBe(true);
      expect(epochOf(ben)).toBe(above + 1);
    },
  );

  it('SC-25: a follower sends its resumed leader one `ResyncRequest` only, though that leader`s `Heartbeat` above its epoch comes each `HEARTBEAT_INTERVAL` on a link between them, during the wait and during the election that follows (P-RESUME-04)', async () => {
    const { world, chloe, back } = await anaResumed();
    // Ben's EpochStarted is lost on its way to Chloe: she stays a candidate, awaiting him.
    world.network.drop('Ben', 'Chloe', ['EpochStarted']);
    const sent = sentBy(chloe);
    await comeBack(world, back, chloe);
    // Her JoinRequest started the wait; her Heartbeat comes during it.
    arrives(world, chloe, back, epoch(epochOf(back) ?? 0), leading(back));
    await world.pass(ELECTION_WAIT);
    expect(follows(chloe, back)).toBe(true);
    expect(
      sent()
        .filter(({ t, from }) => t === 'ResyncRequest' && from === encodedId(chloe))
        .map(({ to }) => to),
    ).toEqual([encodedId(back)]);
  });

  it('SC-25: an `EpochStarted` of the leader it follows that does not name it, in its own epoch, starts nothing (P-RESUME-04)', async () => {
    const { world, ana, ben } = await sessionWith(3);
    const sent = sentBy(ben);
    arrives(world, ben, ana, epoch(epochOf(ben) ?? 1), epochStarted([ana], ana));
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(sent().some(({ t, from }) => t === 'ResyncRequest' && from === encodedId(ben))).toBe(
      false,
    );
    expect(follows(ben, ana)).toBe(true);
  });

  it('SC-25: a follower that reads its resumed leader`s code: that leader drops its `JoinRequest`, whose group names it in the saved epoch; its `Heartbeat` on the new link ends the follower`s own view of its group and starts the rule, and the follower`s next `JoinRequest` carries its group as it stands then (P-RESUME-03, P-RESUME-04)', async () => {
    const { world, ben, back } = await anaResumed();
    const benSent = sentBy(ben);
    const backSent = sentBy(back);
    await comeBack(world, ben, back);
    const joins = () =>
      benSent().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(ben));
    expect(joins()).toHaveLength(1);
    expect(
      backSent().filter(({ t }) => ['GroupSummary', 'JoinRefused', 'Welcome'].includes(t)),
    ).toEqual([]);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(
      benSent().filter(({ t, from }) => t === 'ResyncRequest' && from === encodedId(ben)),
    ).toHaveLength(1);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, back)).toBe(false);
    for (let waited = 0; joins().length < 2 && waited < JOIN_RETRY; waited += 100) {
      await world.pass(100);
    }
    expect(joins().at(-1)?.body).toMatchObject({
      group: { leader: expect.not.stringContaining(encodedId(back)) },
    });
  });

  it('SC-25: a follower whose resumed leader answers its `ResyncRequest` within `HEARTBEAT_INTERVAL` with an `EpochStarted` naming it follows it with its `EpochAck`, and starts no election (P-RESUME-04)', async () => {
    const { world, ben, back } = await anaResumed();
    const above = epochOf(back) ?? fail('expected an epoch');
    const sent = sentBy(ben);
    // Ana reads Ben's code: her JoinRequest, its group above Ben's epoch, starts the rule on a link to her.
    await comeBack(world, back, ben);
    expect(sent().filter(({ t }) => t === 'ResyncRequest')).toHaveLength(1);
    arrives(world, ben, back, epoch(above), epochStarted([back, ben], back));
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(follows(ben, back)).toBe(true);
    expect(epochOf(ben)).toBe(above);
    expect(
      sent()
        .filter(({ t }) => t === 'EpochAck')
        .map(({ to }) => to),
    ).toEqual([encodedId(back)]);
    expect(sent().some(({ t, from }) => t === 'EpochStarted' && from === encodedId(ben))).toBe(
      false,
    );
  });

  it('SC-25: a follower with a merge under way, its leader`s summary naming a partner, does not apply the rule to that leader`s `EpochStarted` that does not name it, in an epoch above its own (P-RESUME-04)', async () => {
    const { world, ana, ben, saved } = await benInAnasMerge();
    const sent = sentBy(ben);
    arrives(world, ben, ana, epoch(saved + 1), epochStarted([ana], ana));
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(sent().some(({ t }) => t === 'ResyncRequest' || t === 'EpochStarted')).toBe(false);
    expect(follows(ben, ana)).toBe(true);
  });

  it('SC-25: a returner whose own view of its group became a part of its leader`s merge, that leader`s summary naming a partner, does not apply the rule (P-RESUME-04)', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(3);
    await sessionOf(dan, 'Dan');
    // Ben reads Chloe's code while he still follows Ana: his own view, Ana's answer lost.
    world.network.drop('Ana', 'Ben', ['GroupSummary']);
    world.network.drop('Chloe', 'Ben', ['GroupSummary']);
    await comeBack(world, ben, chloe);
    expect(ben.shown()?.screen).toBe('linking');
    const saved = epochOf(ben) ?? fail('expected an epoch');
    const summary =
      ana.logic.replica?.session.summary([idOf(ana), idOf(ben), idOf(chloe)], idOf(dan)) ??
      fail('replica');
    arrives(world, ben, ana, epoch(saved), { t: 'GroupSummary', body: summary });
    const sent = sentBy(ben);
    arrives(world, ben, ana, epoch(saved + 1), epochStarted([ana], ana));
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(sent().some(({ t, from }) => t === 'ResyncRequest' && from === encodedId(ben))).toBe(
      false,
    );
    expect(follows(ben, ana)).toBe(true);
  });

  it('SC-25: a follower whose part is decided for its own leader`s branch ends it at that leader`s `Heartbeat` above the summaries` epoch, sends it a `ResyncRequest` when that `Heartbeat` shows an entry beyond its own, and with no answer elects only once `JOIN_RETRY` has passed (P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03, P-RESUME-04)', async () => {
    const { world, ana, ben, saved } = await benInAnasMerge(true);
    world.network.drop('Ana', 'Ben', ['Heartbeat', 'EpochStarted', 'Entry']);
    const sent = sentBy(ben);
    const beat = anaBeat(ana, ben, 1);
    arrives(world, ben, ana, epoch(saved + 1), beat);
    expect(resyncsFrom(sent(), ben).map(({ to }) => to)).toEqual([encodedId(ana)]);
    for (let waited = 0; waited < JOIN_RETRY - HEARTBEAT_INTERVAL; waited += HEARTBEAT_INTERVAL) {
      await world.pass(HEARTBEAT_INTERVAL);
      arrives(world, ben, ana, epoch(saved + 1), beat);
    }
    await world.pass(HEARTBEAT_INTERVAL / 2);
    expect(follows(ben, ana)).toBe(true);
    await world.pass(HEARTBEAT_INTERVAL);
    arrives(world, ben, ana, epoch(saved + 1), beat);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(false);
  });

  it.each([
    ['naming no partner', false],
    ['naming its partner', true],
  ])(
    'SC-28: a follower whose part is decided for its own leader`s branch, the merge `EpochStarted` lost, sends that leader a `ResyncRequest` at each of its `Heartbeat`s in the higher epoch, %s in `merging`, its log already the leader`s, and follows the `EpochStarted` that answers, with its `EpochAck` (P-KEPTFOLLOWER-01, P-KEPTFOLLOWER-03)',
    async (_merging, named) => {
      const { world, ana, ben, chloe, dan, saved } = await benInAnasMerge(true);
      world.network.drop('Ana', 'Ben', ['Heartbeat', 'EpochStarted', 'Entry']);
      const sent = sentBy(ben);
      const plain = anaBeat(ana, ben);
      const beat: Message =
        named && plain.t === 'Heartbeat'
          ? { t: 'Heartbeat', body: { ...plain.body, merging: idOf(dan) } }
          : plain;
      arrives(world, ben, ana, epoch(saved + 1), beat);
      expect(resyncsFrom(sent(), ben).map(({ to }) => to)).toEqual([encodedId(ana)]);
      await world.pass(HEARTBEAT_INTERVAL);
      arrives(world, ben, ana, epoch(saved + 1), beat);
      expect(resyncsFrom(sent(), ben)).toHaveLength(2);
      expect(follows(ben, ana)).toBe(true);
      expect(epochOf(ben)).toBe(saved);
      world.network.carryAgain('Ana', 'Ben');
      // The kept leader's answer: its merge EpochStarted again, `to` set to the follower.
      const answer = { ...epochStarted([ana, ben, chloe], ana), to: idOf(ben) };
      arrives(world, ben, ana, epoch(saved + 1), answer);
      expect(epochOf(ben)).toBe(saved + 1);
      expect(follows(ben, ana)).toBe(true);
      expect(sent().filter(({ t }) => t === 'EpochAck')).toHaveLength(1);
    },
  );

  it('SC-28: a follower that asks its leader for the merge`s `EpochStarted` again sends no `ResyncRequest` at a `Heartbeat` of that leader in its own epoch, its log the leader`s (P-KEPTFOLLOWER-01)', async () => {
    const { world, ana, ben, saved } = await benInAnasMerge(true);
    world.network.drop('Ana', 'Ben', ['Heartbeat', 'EpochStarted', 'Entry']);
    const sent = sentBy(ben);
    arrives(world, ben, ana, epoch(saved + 1), anaBeat(ana, ben));
    expect(resyncsFrom(sent(), ben)).toHaveLength(1);
    await world.pass(HEARTBEAT_INTERVAL);
    arrives(world, ben, ana, epoch(saved), anaBeat(ana, ben));
    expect(resyncsFrom(sent(), ben)).toHaveLength(1);
  });

  it('SC-25, SC-29: a device that leaves within `JOIN_RETRY` of the `Heartbeat` that ended its part and joins another session applies the rule there at once (P-RESUME-04)', async () => {
    const { world, ana, ben, saved } = await benInAnasMerge(true);
    arrives(world, ben, ana, epoch(saved + 1), anaBeat(ana, ben));
    ben.logic.leave();
    await world.pass(LEAVE_GRACE);
    const eve = deviceIn(world, 'Eve', 5, [listApp], new MemoryStorage());
    await sessionOf(eve, 'Eve');
    await joinThrough(eve, ben, 'Ben');
    const back = reloadIn(world, eve, 41);
    await back.logic.resumeAfterReload();
    const sent = sentBy(ben);
    arrives(world, ben, back, epoch(epochOf(back) ?? 0), leading(back));
    expect(resyncsFrom(sent(), ben).map(({ to }) => to)).toEqual([encodedId(back)]);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ben)).toBe(true);
  });

  it('SC-25: a follower whose merge part ended at its leader`s `Heartbeat` in a higher epoch, while it asks for the merge`s `EpochStarted` again, does not elect within `JOIN_RETRY` of that `Heartbeat`; after it, the rule applies (P-RESUME-04, P-KEPTFOLLOWER-03)', async () => {
    const { world, ana, ben, saved } = await benInAnasMerge();
    world.network.drop('Ana', 'Ben', ['Heartbeat', 'EpochStarted', 'Entry']);
    const beat = anaBeat(ana, ben);
    arrives(world, ben, ana, epoch(saved + 2), beat);
    const sent = sentBy(ben);
    for (let waited = 0; waited < JOIN_RETRY - HEARTBEAT_INTERVAL; waited += HEARTBEAT_INTERVAL) {
      arrives(world, ben, ana, epoch(saved + 2), beat);
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(sent().some(({ t }) => t === 'EpochStarted')).toBe(false);
    expect(follows(ben, ana)).toBe(true);
    // One more inside the window, just before its end.
    await world.pass(HEARTBEAT_INTERVAL - 100);
    arrives(world, ben, ana, epoch(saved + 2), beat);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(true);
    arrives(world, ben, ana, epoch(saved + 2), beat);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(false);
  });

  it('SC-25: a follower whose merge part ended at its leader`s `Heartbeat` in a higher epoch and that then follows that leader`s `EpochStarted` applies the rule again at once, within `JOIN_RETRY` of that `Heartbeat` (P-RESUME-04, P-KEPTFOLLOWER-03)', async () => {
    const { world, ana, ben, chloe, saved } = await benInAnasMerge();
    world.network.drop('Ana', 'Ben', ['Heartbeat', 'EpochStarted', 'Entry']);
    const beatIn = (e: number) => arrives(world, ben, ana, epoch(e), anaBeat(ana, ben));
    beatIn(saved + 2);
    arrives(world, ben, ana, epoch(saved + 2), epochStarted([ana, ben, chloe], ana));
    expect(epochOf(ben)).toBe(saved + 2);
    beatIn(saved + 3);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(false);
  });

  it('SC-25: the resumed leader`s `JoinRequest`, its group in an epoch above the follower`s, ends that leadership as its `Heartbeat` does and goes to no one; the resumed leader drops a `JoinRequest` whose group names it in an older epoch (P-RESUME-03, P-RESUME-04)', async () => {
    const { world, chloe, back } = await anaResumed();
    const chloeSent = sentBy(chloe);
    const backSent = sentBy(back);
    chloe.logic.inviteSomeone();
    await world.settle();
    back.logic.readACode();
    await world.settle();
    await read(world, back, codeOf(chloe));
    chloe.logic.readACode();
    await read(world, chloe, codeOf(back));
    const types = chloeSent().map(({ t }) => t);
    expect(types).toContain('ResyncRequest');
    expect(types).not.toContain('JoinRequest');
    expect(
      backSent().filter(({ t }) => ['GroupSummary', 'JoinRefused', 'Welcome'].includes(t)),
    ).toEqual([]);
    // Her election: Ben leads, or, still following Ana, is skipped after ELECTION_WAIT.
    await world.pass(HEARTBEAT_INTERVAL + ELECTION_WAIT);
    expect(follows(chloe, back)).toBe(false);
  });

  it('SC-25: a QR handshake participant in an election that the rule started forwards a newcomer`s `JoinRequest` to no one, though a route to that leader exists (P-RESUME-04)', async () => {
    const { world, ben, chloe, back } = await anaResumed();
    const eve = deviceIn(world, 'Eve', 5, [listApp], new MemoryStorage());
    await sessionOf(eve, 'Eve');
    // Ana reads Ben's code: a route from Chloe to her goes through Ben; Ben's EpochStarted is lost on its way to Chloe.
    world.network.drop('Ben', 'Chloe', ['EpochStarted']);
    await comeBack(world, back, ben);
    const above = epochOf(back) ?? fail('expected an epoch');
    arrives(world, chloe, back, epoch(above), leading(back));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(chloe, back)).toBe(true);
    const sent = sentBy(chloe);
    arrives(world, chloe, eve, epoch(1), {
      t: 'JoinRequest',
      body: { participant: idOf(eve), realAddress: false },
    });
    await world.settle();
    expect(sent().filter(({ t }) => t === 'JoinRequest')).toEqual([]);
  });

  it('SC-25: the resumed leader answers a `ResyncRequest` sent from its saved epoch by a follower behind it with neither `Entries` nor a `Snapshot` (P-RESUME-04)', async () => {
    const session = await sessionWith(3);
    const { world, ana, ben } = session;
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('missed');
    await world.settle();
    const saved = epochOf(ben) ?? fail('expected an epoch');
    const back = reloadIn(world, ana, 31);
    await back.logic.resumeAfterReload();
    world.network.carryAgain('Ana', 'Ben');
    world.network.drop('Ana', 'Ben', ['Heartbeat']);
    const backSent = sentBy(back);
    // Ben's own request, at Ana's JoinRequest, gets nothing either.
    await comeBack(world, back, ben);
    arrives(world, back, ben, epoch(saved), { t: 'ResyncRequest', body: lastBody(ben) });
    await world.settle();
    expect(backSent().filter(({ t }) => t === 'Entries' || t === 'Snapshot')).toEqual([]);
  });

  it.each(['paused', 'rules'] as const)(
    'SC-25: a follower keeps its pending proposal at an `ActionRefused` %s of its resumed leader, sent in that leader`s epoch above its own, sends it again to the leader it follows next, which numbers it (P-FILTER-03)',
    async (reason) => {
      const { world, ben, chloe, back } = await anaResumed();
      chloe.logic.proposeAction('late');
      await world.settle();
      const counter = chloe.logic.replica?.pending?.counter ?? fail('expected a pending proposal');
      arrives(world, chloe, back, epoch(epochOf(back) ?? 0), {
        t: 'ActionRefused',
        body: { counter, reason },
      });
      await world.settle();
      expect(chloe.logic.replica?.pending?.counter).toBe(counter);
      const sent = sentBy(chloe);
      await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
      expect(follows(chloe, ben)).toBe(true);
      expect(
        sent()
          .filter(({ t }) => t === 'ProposeAction')
          .map(({ to, body }) => [to, body['counter']]),
      ).toEqual([[encodedId(ben), counter]]);
      for (const device of [ben, chloe]) {
        expect(
          device.logic.replica?.session.log.filter(({ kind }) => kind === 'action'),
        ).toHaveLength(1);
      }
    },
  );

  it('SC-25: a follower applies none of the entries that its resumed leader numbers in its epoch above the follower`s (P-ORDER-08)', async () => {
    const { world, ben, back } = await anaResumed();
    const before = ben.logic.replica?.session.last;
    back.logic.proposeAction('after the reload');
    await world.settle();
    // Its first entry after the follower's last, numbered in its epoch above.
    const entry =
      back.logic.replica?.session.log.find(({ n }) => n === (before?.n ?? 0) + 1) ??
      fail('expected an entry');
    arrives(world, ben, back, epoch(epochOf(back) ?? 0), { t: 'Entry', body: entry });
    await world.settle();
    expect(ben.logic.replica?.session.last).toEqual(before);
  });
});
