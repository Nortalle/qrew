import type { AppContract, Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { Entry } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { LogPoint } from '../domain/log-point.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { decodeMessage, type Envelope, encodeMessage, type Message } from '../protocol/codec.ts';
import {
  ELECTION_WAIT,
  ENTRIES_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LEAVE_GRACE,
  PROTOCOL_VERSION,
  SILENCE_TIMEOUT,
} from '../protocol/constants.ts';
import { decodeUtf8 } from '../protocol/utf8.ts';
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

const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan'] as const;

/**
 * Ana's session of the list app, which the next count − 1 devices join in
 * that order through her; the others stay out of any session.
 */
async function sessionWith(count: number) {
  const world = new FakeWorld();
  const [ana, ben, chloe, dan] = NAMES.map((name, at) =>
    deviceIn(world, name, at + 1, [listApp], new MemoryStorage()),
  );
  if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
    throw new Error('expected four devices');
  }
  const devices = [ana, ben, chloe, dan].slice(0, count);
  await sessionOf(ana, 'Ana');
  for (const [at, other] of devices.slice(1).entries()) {
    await joinThrough(ana, other, NAMES[at + 1] ?? '');
  }
  return { world, ana, ben, chloe, dan, devices };
}

function fail(message: string): never {
  throw new Error(message);
}

interface Sent {
  readonly t: string;
  readonly from: string;
  readonly to?: string;
  readonly body: Record<string, unknown>;
}

/** The envelopes that the device's transport sends from now on, as JSON. */
function sentBy(device: TestDevice): () => Sent[] {
  const sent = vi.spyOn(device.transport, 'send');
  const from = sent.mock.calls.length;
  return () =>
    sent.mock.calls.slice(from).map(([, bytes]): Sent => JSON.parse(decodeUtf8(bytes) ?? ''));
}

const typesOf = (sent: readonly Sent[]) => sent.flatMap(({ t }) => (t === 'Heartbeat' ? [] : [t]));

const idOf = (device: TestDevice): ParticipantId =>
  device.logic.replica?.self ?? fail('expected a member');

/** The device's participant identifier, as the envelopes carry it. */
const encodedId = (device: TestDevice) => toBase64Url(idOf(device).bytes);
/** An entry epoch as the message protocol writes it. */
const encodedEntryEpoch = ({ epoch: { number }, leader }: EntryEpoch) => ({
  epoch: number,
  leader: toBase64Url(leader.bytes),
});

/** Whether the device follows the other device as its leader. */
const follows = (device: TestDevice, leader: TestDevice) =>
  device.logic.replica?.session.leader.equals(idOf(leader)) === true;

const epochOf = (device: TestDevice) => device.logic.replica?.session.epoch.number;

const epoch = (number: number) => Epoch.of(number) ?? fail('expected an epoch');

/** The entries that the device numbered or applied after this number: an action's payload, or the entry's kind. */
const entriesAfter = (device: TestDevice, n: number) =>
  (device.logic.replica?.session.log ?? [])
    .filter((entry) => entry.n > n)
    .map((entry) => (entry.kind === 'action' ? entry.action.payload : entry.kind));

let nextId = 1_000_000;

/** A message identifier that no message of the tests used before. */
function newId(): number {
  nextId += 1;
  return nextId;
}

/**
 * A message from another member arrives at the device, as that member would
 * send it in that epoch; a new message identifier unless given one, which a
 * message that reaches several devices keeps, so that their relays drop the
 * copies (message protocol, Relays).
 */
function arrives(
  world: FakeWorld,
  device: TestDevice,
  name: string,
  from: TestDevice,
  e: Epoch,
  message: Message,
  id = newId(),
): void {
  const [link] = world.network.openLinks(name);
  if (link === undefined) throw new Error(`expected a link of ${name}'s`);
  const envelope = { v: PROTOCOL_VERSION, id, from: idOf(from), e, ...message };
  device.logic.message(link, encodeMessage(envelope));
}

/** An EpochStarted from the sender, in that epoch, naming these members, its log as the creator left it. */
function epochStarted(members: readonly TestDevice[], creator: TestDevice): Message {
  const { n, entryEpoch } = LogPoint.start(idOf(creator));
  return {
    t: 'EpochStarted',
    body: { members: members.map(idOf), refused: [], lastSequence: n, lastEntryEpoch: entryEpoch },
  };
}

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
      arrives(world, chloe, 'Chloe', from, e, message);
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
    arrives(other, chloe2, 'Chloe', ben2, epoch(2), epochStarted([ben2, chloe2], ana2));
    arrives(other, chloe2, 'Chloe', dan2, epoch(3), epochStarted([dan2, chloe2], ana2));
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
    arrives(world, chloe, 'Chloe', ana, epoch(2), {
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
      arrives(world, chloe, 'Chloe', ana, epoch(2), {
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

describe('SessionLogic, a new leader catching up', () => {
  it("SC-19: a source answers `EntriesRequest` with the `Entries` after the new leader's last entry when its log holds that entry", async () => {
    const { world, ben, chloe } = await longerLogs();
    const sent = sentBy(chloe);
    const last = ben.logic.replica?.session.last ?? fail('expected a replica');
    const ask = (lastSequence: number, lastEntryEpoch: EntryEpoch) =>
      arrives(world, chloe, 'Chloe', ben, epoch(1), {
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
    arrives(world, ben, 'Ben', chloe, epoch(2), { t: 'Entries', body: { entries: [own] } });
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
    arrives(world, ben, 'Ben', ana, epoch(1), {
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

/** Every link of the device closes, and it leads a group of one once the others are silent. */
async function cutOff(world: FakeWorld, device: TestDevice, name: string): Promise<void> {
  for (const link of world.network.openLinks(name)) device.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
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

/**
 * Ben, cut off, comes back through Ana, his merge Snapshot lost: Ana's
 * link with Ben, the JoinRequest that he sent and the merge's epoch.
 */
async function returnWithSnapshotLost() {
  const { world, ana, ben } = await sessionWith(3);
  await cutOff(world, ben, 'Ben');
  world.network.drop('Ana', 'Ben', ['Snapshot']);
  const bens = vi.spyOn(ben.transport, 'send');
  await comeBack(world, ben, ana);
  const shared = (one: { value: number }) =>
    world.network.openLinks('Ben').some((other) => other.value === one.value);
  const [link] = world.network.openLinks('Ana').filter(shared);
  const request = bens.mock.calls
    .map(([, bytes]) => decodeMessage(bytes))
    .find(
      (envelope): envelope is Envelope & { t: 'JoinRequest' } =>
        't' in envelope && envelope.t === 'JoinRequest',
    );
  if (link === undefined || request === undefined) fail('expected a JoinRequest on a link');
  const mergeEpoch = epochOf(ana) ?? fail('expected an epoch');
  /** Ben's JoinRequest reaches Ana again, under a new identifier, with this group's last sequence number. */
  const again = (lastSequence = request.body.group?.lastSequence ?? 0) => {
    const group = request.body.group ?? fail('expected a group');
    nextId += 1;
    const body = { ...request.body, group: { ...group, lastSequence } };
    ana.logic.message(link, encodeMessage({ ...request, id: nextId, body }));
  };
  return { world, ana, ben, again, mergeEpoch };
}

describe("SessionLogic, a kept leader's record of a merge", () => {
  it("SC-24: the kept leader answers a `JoinRequest` whose `group` has the epoch, leader and `lastSequence` of the summary merged with the same `GroupSummary` and its `Snapshot` again; its record stays while the participant's `Heartbeat` shows a last entry before the merge's epoch, its `ResyncRequest` getting the merge `Snapshot` again, not `Entries`, and goes once that `Heartbeat` shows one in the merge's entry epoch: a `JoinRequest` then starts a new merge", async () => {
    const { world, ana, ben, again, mergeEpoch } = await returnWithSnapshotLost();
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ben, ana)).toBe(true);
    const sent = sentBy(ana);
    again();
    expect(typesOf(sent())).toEqual(['GroupSummary', 'Snapshot']);
    const resync = sentBy(ana);
    await world.pass(JOIN_RETRY);
    expect(typesOf(resync())).toContain('Snapshot');
    expect(typesOf(resync())).not.toContain('Entries');
    // Its Snapshot adopted, its Heartbeat shows the merge's entry epoch: the record goes.
    world.network.restore('Ana');
    await world.pass(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(ben.logic.replica?.session.last.entryEpoch.epoch.number).toBe(mergeEpoch);
    const after = sentBy(ana);
    again();
    expect(typesOf(after())).toContain('EpochStarted');
    expect(epochOf(ana)).toBe(mergeEpoch + 1);
  });

  it("SC-24: a `JoinRequest` whose `group` has the epoch and leader of the summary merged but another `lastSequence` starts a new merge; once the participant is numbered disconnected, its record is gone and its `ResyncRequest` is answered with `Entries`, as any follower's", async () => {
    const { world, ana, ben, again, mergeEpoch } = await returnWithSnapshotLost();
    const sent = sentBy(ana);
    again((ben.logic.replica?.session.last.n ?? 0) + 1);
    expect(typesOf(sent())).toContain('EpochStarted');
    expect(epochOf(ana)).toBe(mergeEpoch + 1);
    // Ben's messages lost: numbered disconnected, with its record.
    world.network.restore('Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.drop('Ben', 'Ana');
    world.network.drop('Ben', 'Chloe');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    expect(entriesAfter(ana, 0).at(-1)).toBe('participantDisconnected');
    // Ben's messages pass again, so that his link with Ana carries them again (Relays).
    world.network.restore('Ben');
    await world.pass(HEARTBEAT_INTERVAL);
    const last = ana.logic.replica?.session.log.at(-2) ?? fail('expected entries');
    const resync = sentBy(ana);
    arrives(world, ana, 'Ana', ben, epoch(mergeEpoch + 1), {
      t: 'ResyncRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    expect(typesOf(resync())).toEqual(['Entries']);
  });
});

const codesOf = (device: TestDevice) => device.shown()?.messages.map(({ code }) => code) ?? [];

describe('SessionLogic, a merge abandoned', () => {
  it('SC-24: a returner decided against its own branch, its kept leader silent by every route without the merge `EpochStarted` and `Snapshot`, abandons the merge `SILENCE_TIMEOUT` after it last heard it, not before and before any election: `sc-23-disconnected` with `notLinkedAgain`, its own log kept, then an epoch of its own at least two above the higher epoch of the two summaries', async () => {
    const { world, ana, ben } = await sessionWith(3);
    await cutOff(world, ben, 'Ben');
    const own = ben.logic.replica?.session.log.length ?? fail('expected a replica');
    const summaries = Math.max(epochOf(ana) ?? 0, epochOf(ben) ?? 0);
    const lost = ['EpochStarted', 'Snapshot', 'Entry', 'Heartbeat', 'LinkState'] as const;
    world.network.drop('Ana', 'Ben', lost);
    // Nor through Chloe, who relays Ana's messages once Ana's link with Ben is quiet (Relays).
    world.network.drop('Chloe', 'Ben', lost);
    await comeBack(world, ben, ana);
    expect(ben.shown()?.screen).toBe('linking');
    await world.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL);
    expect(ben.shown()?.screen).toBe('linking');
    await world.pass(2 * HEARTBEAT_INTERVAL);
    expect(ben.shown()?.screen).toBe('session');
    expect(ben.shown()?.disconnected).toBe(true);
    expect(codesOf(ben).at(-1)).toBe('notLinkedAgain');
    expect(codesOf(ben)).not.toContain('connectedAgain');
    expect(follows(ben, ben)).toBe(true);
    expect(epochOf(ben)).toBeGreaterThanOrEqual(summaries + 2);
    expect(ben.logic.replica?.session.log.slice(0, own)).toHaveLength(own);
  });

  it("SC-24: a returner that followed the merge's `EpochStarted` but lost its `Snapshot`, having sent `ResyncRequest`, abandons the merge once the kept leader is silent for `SILENCE_TIMEOUT`, before its election, the entries kept aside dropped, and starts an epoch above the merge's", async () => {
    const { world, ana, ben } = await sessionWith(3);
    await cutOff(world, ben, 'Ben');
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    const requests = sentBy(ben);
    await comeBack(world, ben, ana);
    const mergeEpoch = epochOf(ana) ?? fail('expected an epoch');
    expect(follows(ben, ana)).toBe(true);
    ana.logic.proposeAction('aside');
    await world.pass(JOIN_RETRY);
    expect(typesOf(requests())).toContain('ResyncRequest');
    world.network.drop('Ana', 'Ben');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(codesOf(ben).at(-1)).toBe('notLinkedAgain');
    expect(ben.shown()?.screen).toBe('session');
    expect(ben.shown()?.disconnected).toBe(true);
    expect(follows(ben, ben)).toBe(true);
    expect(epochOf(ben)).toBeGreaterThan(mergeEpoch);
    expect(entriesAfter(ben, 0)).not.toContain('aside');
  });

  it("SC-24: a leader decided against its own branch that still hears a follower of the kept group abandons by the kept leader's silence alone", async () => {
    const { world, ben, chloe } = await sessionWith(3);
    await cutOff(world, ben, 'Ben');
    world.network.drop('Ana', 'Chloe', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBack(world, ben, chloe);
    expect(ben.shown()?.screen).toBe('linking');
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(codesOf(ben)).toContain('notLinkedAgain');
    expect(ben.shown()?.screen).toBe('session');
    expect(follows(ben, ben)).toBe(true);
  });

  for (const way of ['Read a code', 'Invite someone', 'an offer opened'] as const) {
    it(`SC-24: a returner decided against its own branch, with no merge \`Snapshot\` and its kept leader still heard, that starts a new QR handshake (${way}) abandons the merge at once and starts an epoch of its own above the merge's, with no \`notLinkedAgain\` and its new handshake's screen kept, then or at the kept leader's silence`, async () => {
      const { world, ana, ben, dan } = await sessionWith(4);
      await cutOff(world, dan, 'Dan');
      await cutOff(world, ben, 'Ben');
      world.network.drop('Ana', 'Ben', ['EpochStarted', 'Snapshot', 'Entry']);
      await comeBack(world, ben, ana);
      const mergeEpoch = epochOf(ana) ?? fail('expected an epoch');
      expect(ben.shown()?.screen).toBe('linking');
      ben.logic.cancelHandshake();
      await world.settle();
      if (way === 'Read a code') ben.logic.readACode();
      else if (way === 'Invite someone') ben.logic.inviteSomeone();
      else {
        dan.logic.inviteSomeone();
        await world.settle();
        ben.logic.joinFromOffer(codeOf(dan).slice(codeOf(dan).indexOf('#') + 1));
      }
      expect(follows(ben, ben)).toBe(true);
      expect(epochOf(ben)).toBeGreaterThan(mergeEpoch);
      await world.settle();
      const screen = ben.shown()?.screen;
      expect(screen).not.toBe('session');
      world.network.silence('Ana');
      await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
      expect(codesOf(ben)).not.toContain('notLinkedAgain');
      expect(ben.shown()?.screen).toBe(screen);
    });
  }

  it('SC-23, SC-24: a leader whose merge, not decided yet, hears neither its returner nor the other group for `SILENCE_TIMEOUT` drops the merge, and answers the next returner without `busy`', async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    await cutOff(world, chloe, 'Chloe');
    await cutOff(world, ben, 'Ben');
    // Ben's merge never decides: Ana's summary is lost, then her link closes.
    world.network.drop('Ana', 'Ben', ['GroupSummary']);
    await comeBack(world, ben, ana);
    for (const link of world.network.openLinks('Ben')) ben.transport.close(link);
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    ben.logic.cancelHandshake();
    await world.settle();
    const answers = sentBy(ben);
    await comeBack(world, chloe, ben);
    expect(typesOf(answers())).toContain('GroupSummary');
    expect(typesOf(answers())).not.toContain('JoinRefused');
  });
});

/**
 * Ana's session of three: of Ben and Chloe, the one that offers in their
 * forwarded handshake (DR-02, the smaller identifier) stays Ana's follower,
 * the other is cut off; the follower gets Ana's summary alone, which starts
 * a merge on its side.
 */
async function followerWithOneSummary() {
  const { world, ana, ben, chloe } = await sessionWith(3);
  const [follower, returner] = idOf(ben).compare(idOf(chloe)) < 0 ? [ben, chloe] : [chloe, ben];
  const [followerName, returnerName] = follower === ben ? ['Ben', 'Chloe'] : ['Chloe', 'Ben'];
  await cutOff(world, returner, returnerName);
  const summary =
    ana.logic.replica?.session.summary([idOf(ana), idOf(follower)]) ?? fail('replica');
  arrives(world, follower, followerName, ana, epoch(epochOf(ana) ?? 1), {
    t: 'GroupSummary',
    body: summary,
  });
  return { world, ana, follower, returner, followerName, returnerName };
}

describe('SessionLogic, a merge abandoned, its kept leader unknown to the returner', () => {
  it('SC-24: a returner abandons the merge at the silence of a kept leader that joined after it was cut off, heard from its summary alone, never taken for heard while it is silent', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(2);
    await cutOff(world, ben, 'Ben');
    await joinThrough(ana, dan, 'Dan');
    await joinThrough(ana, chloe, 'Chloe');
    ana.logic.leave();
    await world.pass(LEAVE_GRACE + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(chloe, dan)).toBe(true);
    world.network.drop('Dan', 'Chloe', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBack(world, ben, chloe);
    expect(ben.shown()?.screen).toBe('linking');
    world.network.silence('Dan');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(codesOf(ben)).toContain('notLinkedAgain');
    expect(ben.shown()?.screen).toBe('session');
  });
});

describe('SessionLogic, a follower of the kept group', () => {
  it('SC-24: a follower of the kept group that received only one of the two summaries ends its merge at the `EpochStarted` it follows, after which it starts its forwarded handshakes again', async () => {
    const { world, ana, follower, returner, followerName } = await followerWithOneSummary();
    world.network.drop('Ana', followerName, ['GroupSummary']);
    await comeBack(world, returner, ana);
    await world.pass(LEAVE_GRACE);
    expect(follows(follower, ana)).toBe(true);
    expect(world.network.openLinks(followerName)).toHaveLength(2);
  });

  it("SC-24: a follower of the kept group whose leader's `EpochStarted` is lost ends its merge at its leader's `Heartbeat` in an epoch above the summaries', not at one in the summaries' epoch", async () => {
    const { world, ana, follower, returner, followerName } = await followerWithOneSummary();
    // Its leader's EpochStarted is lost, and its Heartbeats come only as the test sends them.
    world.network.drop('Ana', followerName, ['GroupSummary', 'EpochStarted', 'Heartbeat']);
    await comeBack(world, returner, ana);
    const summaries = epochOf(follower) ?? fail('expected an epoch');
    const heartbeatIn = (e: number) =>
      arrives(world, follower, followerName, ana, epoch(e), {
        t: 'Heartbeat',
        body: { leader: idOf(ana), ...lastBody(ana) },
      });
    heartbeatIn(summaries);
    ana.logic.proposeAction('one');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(world.network.openLinks(followerName)).toHaveLength(1);
    heartbeatIn(epochOf(ana) ?? fail('expected an epoch'));
    ana.logic.proposeAction('two');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(world.network.openLinks(followerName)).toHaveLength(2);
  });
});

/** The device's last entry, as a Heartbeat or an EpochAck carries it. */
function lastBody(device: TestDevice) {
  const last = device.logic.replica?.session.last ?? fail('expected a replica');
  return { lastSequence: last.n, lastEntryEpoch: last.entryEpoch };
}

/** Nothing passes between the two groups any more, either way; their links stay open (spike H-06). */
function split(world: FakeWorld, one: readonly string[], other: readonly string[]): void {
  for (const a of one) {
    for (const b of other) {
      world.network.drop(a, b);
      world.network.drop(b, a);
    }
  }
}

/** Every link between the two groups carries messages again. */
function carryAgain(world: FakeWorld, one: readonly string[], other: readonly string[]): void {
  for (const a of one) for (const b of other) world.network.carryAgain(a, b);
}

/**
 * Ana, Ben, Chloe and Dan in a session of the list app of this maximum,
 * split into Ana and Ben, and Chloe and Dan, who leads epoch 2 with Chloe
 * once Dan has left it; Eve joins Chloe's group, Fay Ana's, neither with a
 * display name, and Ben numbers an action. Eve and Fay both show
 * "Participant 1".
 */
async function splitWithNewcomers(max: number) {
  const world = new FakeWorld();
  const app = { ...listApp, maxParticipants: max };
  const [ana, ben, chloe, dan, eve, fay] = [...NAMES, 'Eve', 'Fay'].map((name, at) =>
    deviceIn(world, name, at + 1, [app], new MemoryStorage()),
  );
  if (!ana || !ben || !chloe || !dan || !eve || !fay) throw new Error('expected six devices');
  await sessionOf(ana, 'Ana');
  for (const [at, other] of [ben, chloe, dan].entries()) {
    await joinThrough(ana, other, NAMES[at + 1] ?? '');
  }
  await world.pass(HEARTBEAT_INTERVAL);
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  dan.logic.leave();
  await world.pass(LEAVE_GRACE + HEARTBEAT_INTERVAL);
  await joinThrough(chloe, eve, '');
  await joinThrough(ana, fay, '');
  ben.logic.proposeAction('by Ben');
  await world.pass(HEARTBEAT_INTERVAL);
  return { world, ana, ben, chloe, dan, eve, fay };
}

const namesOf = (device: TestDevice) =>
  device.logic.replica?.session.members.map(({ displayName }) => displayName.text);

/**
 * Ana, Ben and Chloe in a session of the list app of maximum 4, split into
 * Ana and Ben, and Chloe alone; Eve joins Chloe's group and Fay Ana's, so
 * that once linked again Ana's branch is kept and Eve is one too many.
 * Chloe's EpochStarted messages to Eve are lost.
 */
async function splitOverMax() {
  const world = new FakeWorld();
  const app = { ...listApp, maxParticipants: 4 };
  const [ana, ben, chloe, eve, fay] = ['Ana', 'Ben', 'Chloe', 'Eve', 'Fay'].map((name, at) =>
    deviceIn(world, name, at + 1, [app], new MemoryStorage()),
  );
  if (!ana || !ben || !chloe || !eve || !fay) throw new Error('expected five devices');
  await sessionOf(ana, 'Ana');
  await joinThrough(ana, ben, 'Ben');
  await joinThrough(ana, chloe, 'Chloe');
  await world.pass(HEARTBEAT_INTERVAL);
  split(world, ['Ana', 'Ben'], ['Chloe']);
  await world.pass(10_000);
  await joinThrough(chloe, eve, 'Eve');
  await joinThrough(ana, fay, 'Fay');
  await world.pass(HEARTBEAT_INTERVAL);
  world.network.drop('Chloe', 'Eve', ['EpochStarted']);
  return { world, ana, ben, chloe, eve, fay };
}

describe('SessionLogic, members joined or refused in a merge', () => {
  it("SC-28: a member admitted in the other group during the split, which the kept replica does not hold, is numbered `participant-joined` after the `participant-rejoined` entries and the `participant-left` entries of the other summary's `left`, last in seniority, one that fits only once those members left joined too, a default name already used replaced by a new default", async () => {
    const { world, ana, ben, chloe, eve, fay } = await splitWithNewcomers(5);
    expect([namesOf(chloe), namesOf(ana)]).toEqual([
      ['Ana', 'Ben', 'Chloe', 'Participant 1'],
      ['Ana', 'Ben', 'Chloe', 'Dan', 'Participant 1'],
    ]);
    const before = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    carryAgain(world, ['Ana', 'Ben'], ['Chloe']);
    await world.pass(10_000);
    expect(entriesAfter(ana, before)).toEqual([
      'participantRejoined',
      'participantLeft',
      'participantJoined',
    ]);
    for (const member of [ana, ben, chloe, eve, fay]) {
      expect(follows(member, ana)).toBe(true);
      expect(namesOf(member)).toEqual(['Ana', 'Ben', 'Participant 1', 'Chloe', 'Participant 2']);
    }
  });

  it("SC-28: with an app maximum that the merged group would exceed, the newest members to be joined are named in `EpochStarted`'s `refused`, neither in its `members` nor numbered; a refused member whose `EpochStarted` was lost (`drop`) gets it again on its `ResyncRequest`; a device accepts `refused` only from the kept leader of the merge it decided, not from another member; once refused it sends `Leave` to everyone, forgets the session, closes its links `LEAVE_GRACE` later and shows `fullAfterMerge`", async () => {
    const { world, ana, ben, chloe, eve, fay } = await splitOverMax();
    // An EpochStarted that names Eve in refused, from Chloe, who leads no merge that Eve decided: nothing.
    const chloes = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, eve, 'Eve', chloe, epoch(chloes.epoch.number + 1), {
      t: 'EpochStarted',
      body: { members: [idOf(chloe)], refused: [idOf(eve)], ...lastBody(chloe) },
    });
    expect(eve.logic.replica).toBeDefined();

    const anas = sentBy(ana);
    const eves = sentBy(eve);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe']);
    await world.pass(10_000);
    const started = anas().filter(({ t }) => t === 'EpochStarted');
    expect(started.map(({ to }) => to)).toContain(encodedId(eve));
    for (const { body } of started) {
      expect(body['refused']).toEqual([encodedId(eve)]);
      expect(body['members']).not.toContain(encodedId(eve));
    }
    // Eve's EpochStarted keeps being lost: Eve waits, still a member, and asks again.
    expect(eve.logic.replica).toBeDefined();
    expect(typesOf(eves())).toContain('ResyncRequest');
    for (const member of [ana, ben, chloe, fay]) {
      expect(follows(member, ana)).toBe(true);
      expect(namesOf(member)).toEqual(['Ana', 'Ben', 'Fay', 'Chloe']);
    }

    // Its EpochStarted passes again: the next one, sent on its ResyncRequest, refuses it.
    world.network.carryAgain('Chloe', 'Eve');
    const leaving = sentBy(eve);
    await world.pass(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(typesOf(leaving())).toContain('Leave');
    expect(eve.logic.replica).toBeUndefined();
    expect(eve.shown()).toMatchObject({
      screen: 'explained',
      handshake: { side: 'newcomer', failure: 'fullAfterMerge', max: 4 },
    });
    await world.pass(LEAVE_GRACE);
    expect(world.network.openLinks('Eve')).toEqual([]);
    for (const member of [ana, ben, chloe, fay]) {
      expect(namesOf(member)).toEqual(['Ana', 'Ben', 'Fay', 'Chloe']);
    }
  });

  it('SC-28: a member refused over the maximum whose kept leader vanishes before its `EpochStarted` reaches it abandons the merge with the others of its group and keeps its log', async () => {
    const { world, ana, chloe, eve } = await splitOverMax();
    const own = eve.logic.replica?.session.log ?? fail('expected a replica');
    const before = epochOf(ana) ?? fail('expected an epoch');
    carryAgain(world, ['Ana', 'Ben'], ['Chloe']);
    while (epochOf(ana) === before) await world.pass(100);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    expect(eve.logic.replica?.session.log.slice(0, own.length)).toEqual(own);
    expect(eve.shown()?.screen).toBe('session');
    expect(follows(eve, ana)).toBe(false);
    expect(follows(chloe, ana)).toBe(false);
  });
});

/**
 * Dan's devices goes silent, numbered disconnected by Ana, so that the
 * messages of Dan's that a test makes arrive show another leader alone.
 */
async function danSilent(world: FakeWorld): Promise<void> {
  world.network.silence('Dan');
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}

/**
 * The summary of a group that Dan would lead in that epoch with these
 * members, Dan among them, its log as Ana's without its last action,
 * naming its partner in `to`.
 */
function dansSummary(
  ana: TestDevice,
  dan: TestDevice,
  e: Epoch,
  members: readonly TestDevice[],
  to?: TestDevice,
): Message {
  const base = ana.logic.replica?.session ?? fail('expected a replica');
  // Its log as Ana's, without her last action: Dan's group numbered none.
  const { lastAction: _, ...own } = base.summary(
    members.map(idOf),
    to === undefined ? undefined : idOf(to),
  );
  const history = [
    ...base.history,
    { entryEpoch: new EntryEpoch(e, idOf(dan)), from: base.last.n + 1 },
  ];
  return { t: 'GroupSummary', body: { ...own, leader: idOf(dan), epoch: e, history, left: [] } };
}

/** A LinkState naming these devices: its sender tells its links again, which a silent member's made forgotten (Relays). */
const linksOf = (devices: readonly TestDevice[]): Message => ({
  t: 'LinkState',
  body: { links: devices.map(idOf) },
});

/** The participants that the sent messages of this type name in `to`. */
const sentTo = (sent: readonly Sent[], type: string) =>
  sent.flatMap(({ t, to }) => (t === type && to !== undefined ? [to] : []));

describe('SessionLogic, two groups that meet', () => {
  it("SC-28: an `EpochStarted` with the epoch number of the leader followed, from another leader, named or not, makes two groups meet, so that a follower that it did not name goes through the merge with its own leader (slice 4's implementation review, F12)", async () => {
    for (const named of [false, true]) {
      const { world, ana, ben, dan } = await sessionWith(4);
      await danSilent(world);
      const bens = sentBy(ben);
      const members = named ? [dan, ben] : [dan];
      arrives(world, ben, 'Ben', dan, epoch(1), epochStarted(members, ana));
      expect(follows(ben, ana)).toBe(true);
      const seen = bens().filter(({ t }) => t === 'GroupSeen');
      expect(seen.map(({ to, body }) => [to, body])).toEqual([
        [encodedId(ana), { leader: encodedId(dan), epoch: 1 }],
      ]);
      // Dan's summary names Ana: Ana's group, the larger, is kept, and Ben follows Ana's new epoch.
      const summary = dansSummary(ana, dan, epoch(1), [dan], ana);
      arrives(world, ana, 'Ana', dan, epoch(1), summary);
      arrives(world, ben, 'Ben', dan, epoch(1), summary);
      await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
      expect(follows(ben, ana)).toBe(true);
      expect(epochOf(ben)).toBe(2);
    }
  });

  it("SC-28: a leader's own summary lists itself and the connected members it hears, in seniority order, without the returner and without a member whose `Heartbeat` names another leader; the kept leader numbers `participant-rejoined` for each of the other summary's `members`, in that order, names both summaries' `members` once each in `EpochStarted`, and sends each of the other summary's `members` its merge `Snapshot`, a member of the other group that it does not hear included", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction('by Ben');
    await world.pass(HEARTBEAT_INTERVAL);
    const before = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    const anas = sentBy(ana);
    // Every link carries again, but nothing of Dan's reaches Ana or Ben.
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    world.network.drop('Dan', 'Ana');
    world.network.drop('Dan', 'Ben');
    await world.pass(10_000);
    const summaries = anas().filter(({ t }) => t === 'GroupSummary');
    expect(summaries.length).toBeGreaterThan(0);
    for (const { body } of summaries) {
      expect(body['members']).toEqual(
        [ana, ben].map((one) => expect.objectContaining({ participant: encodedId(one) })),
      );
    }
    const started =
      anas().find(({ t }) => t === 'EpochStarted') ?? fail('expected an EpochStarted');
    expect(started.body['members']).toEqual([ana, ben, chloe, dan].map(encodedId));
    // Dan, never heard, is numbered disconnected afterwards.
    expect(entriesAfter(ana, before).slice(0, 2)).toEqual([
      'participantRejoined',
      'participantRejoined',
    ]);
    const merged = (ana.logic.replica?.session.log ?? []).filter(({ n }) => n > before);
    const rejoined = merged
      .slice(0, 2)
      .map((entry) => ('subject' in entry ? entry.subject : undefined));
    expect(rejoined).toEqual([idOf(chloe), idOf(dan)]);
    expect(sentTo(anas(), 'Snapshot').toSorted()).toEqual([chloe, dan].map(encodedId).toSorted());
    for (const member of [ben, chloe, dan]) expect(follows(member, ana)).toBe(true);
    expect(dan.logic.replica?.session.last).toEqual(ana.logic.replica?.session.last);
  });

  it("SC-28: a participant in both summaries of a decided merge counts in the kept leader's own list only: named once in `EpochStarted`, no `participant-rejoined`, no merge `Snapshot`, no `mergedIn` record, never the source of the kept leader's catching up; that device follows the `EpochStarted` and awaits no merge `Snapshot`; a device in neither list awaits no merge `Snapshot` and starts an epoch of its own above the merge's at once, after which it meets the kept group as a group of one", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    // Chloe's messages reach nobody: Ana numbers her disconnected, as Dan, who goes silent.
    for (const other of ['Ana', 'Ben', 'Dan']) world.network.drop('Chloe', other);
    await danSilent(world);
    ana.logic.proposeAction('by Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    const before = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    const anas = sentBy(ana);
    // Dan's summary of epoch 2 names Ben and Dan, and Ana as its partner: it reaches Ana, Ben and Chloe.
    const summary = dansSummary(ana, dan, epoch(2), [ben, dan], ana);
    const id = newId();
    for (const [device, name] of [
      [ana, 'Ana'],
      [ben, 'Ben'],
      [chloe, 'Chloe'],
    ] as const) {
      arrives(world, device, name, dan, epoch(2), summary, id);
    }
    await world.settle();
    // Chloe, in neither list, leads an epoch of her own above the merge's at once.
    const merge = epochOf(ana) ?? fail('expected an epoch');
    expect(merge).toBe(3);
    expect([follows(chloe, chloe), epochOf(chloe)]).toEqual([true, 4]);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    const started =
      anas().find(({ t }) => t === 'EpochStarted') ?? fail('expected an EpochStarted');
    expect(started.body['members']).toEqual([ana, ben, dan].map(encodedId));
    expect(entriesAfter(ana, before)).toEqual(['participantRejoined']);
    const last = ana.logic.replica?.session.log.at(-1);
    expect(last !== undefined && 'subject' in last ? last.subject : undefined).toEqual(idOf(dan));
    // Dan, silent, has no route: no Snapshot goes, and none to Ben.
    expect(sentTo(anas(), 'Snapshot')).toEqual([]);
    expect(sentTo(anas(), 'EntriesRequest')).toEqual([]);
    // Ben follows the EpochStarted and applies the entries that follow, no merge Snapshot awaited.
    expect([follows(ben, ana), epochOf(ben)]).toEqual([true, merge]);
    expect(ben.logic.replica?.session.last).toEqual(ana.logic.replica?.session.last);
    // Chloe's messages pass again: her group of one meets the kept group, and merges into it.
    world.network.restore('Chloe');
    await world.pass(10_000);
    for (const member of [ben, chloe]) expect(follows(member, ana)).toBe(true);
  });
});

/**
 * Dan split from the others; Ana's action reaches Chloe, not Ben, and Ana
 * goes silent: Ben leads, Chloe's EpochAck lost, and while he still catches
 * up the split ends for his group, which meets Dan's: Ben's branch is kept
 * and Dan decides against his own. Chloe's entries never reach Ben, nor, if
 * told, the merge's EpochStarted Dan.
 */
async function keptWhileCatchingUp(danGetsEpoch: boolean) {
  const session = await sessionWith(4);
  const { world, ana, ben } = session;
  split(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
  await world.pass(10_000);
  world.network.drop('Ana', 'Ben', ['Entry']);
  ana.logic.proposeAction('by Ana');
  await world.settle();
  world.network.silence('Ana');
  world.network.drop('Chloe', 'Ben', ['EpochAck']);
  while (!follows(ben, ben)) await world.pass(100);
  world.network.carryAgain('Chloe', 'Ben');
  world.network.drop('Chloe', 'Ben', ['Entries']);
  carryAgain(world, ['Ben', 'Chloe'], ['Dan']);
  if (!danGetsEpoch) {
    world.network.drop('Ben', 'Dan', ['EpochStarted']);
    world.network.drop('Chloe', 'Dan', ['EpochStarted']);
  }
  while (epochOf(ben) !== 3) await world.pass(100);
  return session;
}

describe('SessionLogic, a kept leader that vanishes while it catches up', () => {
  it("SC-28: a device decided against its own branch, its kept leader silent before its merge `Snapshot`, drops another participant's `EpochStarted` meanwhile and, once it abandons, leads an epoch of its own above the merge's, naming itself and the members whose latest `Heartbeat` names it, itself alone if it followed another leader before the merge, whether or not it had followed the merge's `EpochStarted`", async () => {
    for (const danGetsEpoch of [true, false]) {
      const { world, ben, chloe, dan } = await keptWhileCatchingUp(danGetsEpoch);
      expect(follows(dan, ben)).toBe(danGetsEpoch);
      const leader = dan.logic.replica?.session.leader;
      // Chloe's EpochStarted naming Dan, while he awaits his merge Snapshot: dropped.
      arrives(world, dan, 'Dan', chloe, epoch(9), epochStarted([chloe, dan], chloe));
      expect(dan.logic.replica?.session.leader).toEqual(leader);
      const dans = sentBy(dan);
      world.network.silence('Ben');
      await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
      const started = dans().filter(
        ({ t, from }) => t === 'EpochStarted' && from === encodedId(dan),
      );
      expect(started.length).toBeGreaterThan(0);
      for (const one of started) {
        expect(one.body['members']).toEqual([encodedId(dan)]);
        expect('e' in one ? one.e : undefined).toBeGreaterThan(3);
      }
    }
  });

  it("SC-28: a new leader of the kept group takes no source among the members that the merge's `EpochStarted` named and its own leader's summary did not list, until a `Heartbeat` of the kept leader shows its last entry in the merge's epoch", async () => {
    const { world, chloe, dan } = await keptWhileCatchingUp(true);
    // Ben vanishes before he caught up: Chloe leads, and Dan's longer log is no source of hers.
    world.network.silence('Ben');
    world.network.drop('Dan', 'Chloe', ['EpochAck']);
    while (!follows(chloe, chloe)) await world.pass(100);
    const chloes = sentBy(chloe);
    const longer = { lastSequence: 99, lastEntryEpoch: new EntryEpoch(epoch(2), idOf(dan)) };
    arrives(world, chloe, 'Chloe', dan, epoch(epochOf(chloe) ?? 1), {
      t: 'EpochAck',
      body: longer,
    });
    await world.pass(ELECTION_WAIT);
    expect(sentTo(chloes(), 'EntriesRequest')).toEqual([]);
    expect(entriesAfter(chloe, 0)).toContain('by Ana');

    // Once Ben's Heartbeat shows his last entry in the merge's epoch, Dan's acknowledgement is a source.
    const caught = await keptWhileCatchingUp(true);
    caught.world.network.carryAgain('Chloe', 'Ben');
    await caught.world.pass(2 * HEARTBEAT_INTERVAL);
    expect(caught.ben.logic.replica?.session.last.entryEpoch.epoch.number).toBe(3);
    caught.world.network.silence('Ben');
    caught.world.network.drop('Dan', 'Chloe', ['EpochAck']);
    while (!follows(caught.chloe, caught.chloe)) await caught.world.pass(100);
    const requests = sentBy(caught.chloe);
    arrives(caught.world, caught.chloe, 'Chloe', caught.dan, epoch(epochOf(caught.chloe) ?? 1), {
      t: 'EpochAck',
      body: { lastSequence: 99, lastEntryEpoch: new EntryEpoch(epoch(3), idOf(caught.ben)) },
    });
    await caught.world.pass(ELECTION_WAIT);
    expect(sentTo(requests(), 'EntriesRequest')).toContain(encodedId(caught.dan));
  });
});

/**
 * Ana and Ben, and Chloe, who leads epoch 2, and Dan, split; Ben numbers an
 * action, so that once linked again Ana's branch is kept. Neither the
 * merge's EpochStarted nor a merge Snapshot reaches Chloe or Dan, which
 * still follows Chloe.
 */
async function danNeverFollowsTheMerge() {
  const session = await sessionWith(4);
  const { world, ana, ben, chloe, dan } = session;
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  expect([follows(dan, chloe), epochOf(chloe)]).toEqual([true, 2]);
  ben.logic.proposeAction('by Ben');
  await world.pass(HEARTBEAT_INTERVAL);
  carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  for (const from of ['Ana', 'Ben']) {
    for (const to of ['Chloe', 'Dan']) world.network.drop(from, to, ['EpochStarted', 'Snapshot']);
  }
  while (epochOf(ana) !== 3) await world.pass(100);
  await world.pass(HEARTBEAT_INTERVAL);
  expect([follows(dan, chloe), epochOf(dan), follows(chloe, chloe)]).toEqual([true, 2, true]);
  return session;
}

describe('SessionLogic, a discarded follower that never followed the merge', () => {
  it("SC-28: a follower decided against its own branch that never followed the merge's `EpochStarted` and still hears its own leader keeps following it once the kept leader is silent, starts nothing, and follows that leader's new epoch, which names it, abandoning the merge at it should it come first", async () => {
    const { world, ana, chloe, dan } = await danNeverFollowsTheMerge();
    const dans = sentBy(dan);
    const chloes = sentBy(chloe);
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    const own = (sent: readonly Sent[], device: TestDevice) =>
      sent.filter(({ t, from }) => t === 'EpochStarted' && from === encodedId(device));
    expect(own(dans(), dan)).toEqual([]);
    // Chloe names the member whose Heartbeat names it.
    const [started] = own(chloes(), chloe);
    expect(started?.body['members']).toEqual([chloe, dan].map(encodedId));
    expect(follows(dan, chloe)).toBe(true);
    expect(epochOf(dan)).toBe(epochOf(chloe));
    expect(epochOf(dan)).toBeGreaterThan(3);
    expect(follows(ana, ana)).toBe(true);

    // Its own leader's EpochStarted, before its own abandon: it abandons the merge at it and follows it.
    const again = await danNeverFollowsTheMerge();
    const started9 = epochStarted([again.chloe, again.dan], again.chloe);
    arrives(again.world, again.dan, 'Dan', again.chloe, epoch(9), started9);
    expect(follows(again.dan, again.chloe)).toBe(true);
    expect(epochOf(again.dan)).toBe(9);
    // The merge abandoned, the kept leader's silence starts nothing on it.
    const later = sentBy(again.dan);
    again.world.network.silence('Ana');
    await again.world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(own(later(), again.dan)).toEqual([]);
  });
});

describe('SessionLogic, no election while decided against its own branch', () => {
  it("SC-28: a device decided against its own branch starts no election, its own leader silent or its `Heartbeat` naming the kept leader, which shows the merge's `EpochStarted` lost and is answered by the `JOIN_RETRY` `ResyncRequest`", async () => {
    // Chloe, which leads Dan, follows the merge's EpochStarted; neither it nor a merge Snapshot reaches Dan.
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction('by Ben');
    await world.pass(HEARTBEAT_INTERVAL);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    for (const from of ['Ana', 'Ben', 'Chloe']) {
      world.network.drop(from, 'Dan', ['EpochStarted', 'Snapshot']);
    }
    const dans = sentBy(dan);
    while (!follows(chloe, ana)) await world.pass(100);
    await world.pass(2 * HEARTBEAT_INTERVAL);
    // Chloe's Heartbeat names Ana: no election on Dan, which still follows Chloe.
    expect(follows(dan, chloe)).toBe(true);
    expect(dans().filter(({ t }) => t === 'EpochStarted')).toEqual([]);
    // Chloe silent too: still none.
    world.network.drop('Chloe', 'Dan');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    expect(dans().filter(({ t }) => t === 'EpochStarted')).toEqual([]);
    // The merge's outcome reaches Dan on its next JOIN_RETRY: it follows Ana.
    for (const from of ['Ana', 'Ben']) world.network.carryAgain(from, 'Dan');
    await world.pass(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(follows(dan, ana)).toBe(true);
    expect(dans().filter(({ t }) => t === 'EpochStarted')).toEqual([]);
  });
});

describe('SessionLogic, a kept leader that catches up from its own follower', () => {
  it("SC-28: a kept leader whose own follower holds entries that it does not catches up from that follower before it numbers `participant-rejoined` or sends a merge `Snapshot`, so that the merge `Snapshot` holds them; meanwhile it drops a `JoinRequest` and a `ResyncRequest` from a member of the other summary, refuses another returner with `busy`, and keeps no `mergedIn` record; once caught up, the other group's next `ResyncRequest` gets its merge `Snapshot`", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
    await world.pass(10_000);
    // Ana's action reaches Chloe, not Ben, and Ana goes silent: Ben leads, Chloe's EpochAck lost.
    world.network.drop('Ana', 'Ben', ['Entry']);
    ana.logic.proposeAction('by Ana');
    await world.settle();
    world.network.silence('Ana');
    world.network.drop('Chloe', 'Ben', ['EpochAck']);
    while (!follows(ben, ben)) await world.pass(100);
    world.network.carryAgain('Chloe', 'Ben');
    const before = ben.logic.replica?.session.last.n ?? fail('expected a replica');
    expect(entriesAfter(chloe, before)).toEqual(['by Ana']);
    const bens = sentBy(ben);
    // Once Ben has started the merge's epoch, before Chloe's EpochAck reaches him, Dan and Ana ask him.
    let meanwhile: Sent[] | undefined;
    const send = Object.getPrototypeOf(ben.transport).send.bind(ben.transport);
    vi.spyOn(ben.transport, 'send').mockImplementation((link, bytes) => {
      send(link, bytes);
      const sent: Sent & { readonly e: number } = JSON.parse(decodeUtf8(bytes) ?? '');
      if (sent.t !== 'EpochStarted' || sent.e !== 3 || meanwhile !== undefined) return;
      meanwhile = [];
      world.clock.setTimer(0, () => {
        const asked = sentBy(ben);
        const group = (device: TestDevice, to?: TestDevice) =>
          device.logic.replica?.session.summary([idOf(device)], to && idOf(to)) ?? fail('replica');
        arrives(world, ben, 'Ben', dan, epoch(2), {
          t: 'JoinRequest',
          body: { participant: idOf(dan), realAddress: false, group: group(dan, ben) },
        });
        arrives(world, ben, 'Ben', dan, epoch(2), { t: 'ResyncRequest', body: lastBody(dan) });
        arrives(world, ben, 'Ben', ana, epoch(1), {
          t: 'JoinRequest',
          body: { participant: idOf(ana), realAddress: false, group: group(ana) },
        });
        meanwhile = asked();
        expect(ben.logic.replica?.session.last.n).toBe(before);
      });
    });
    // The split ends for Ben's group: the two groups meet while Ben, a new leader, still catches up.
    // Ben's Snapshots to Dan are lost.
    world.network.carryAgain('Ben', 'Dan');
    world.network.carryAgain('Chloe', 'Dan');
    world.network.drop('Ben', 'Dan', ['Snapshot']);
    world.network.drop('Chloe', 'Dan', ['Snapshot']);
    await world.pass(3000);
    expect(epochOf(ben)).toBe(3);
    // Meanwhile: nothing to Dan, busy to Ana, nothing numbered.
    expect(
      (meanwhile ?? fail('expected the merge')).flatMap(({ t, to, body }) =>
        t === 'LinkState' ? [] : [[t, to, body]],
      ),
    ).toEqual([['JoinRefused', encodedId(ana), { reason: 'busy' }]]);
    // Ben catches up from Chloe first, then numbers Dan rejoined and sends him the merge Snapshot.
    const kinds = typesOf(bens());
    expect(sentTo(bens(), 'EntriesRequest')).toEqual([encodedId(chloe)]);
    expect(kinds.indexOf('EntriesRequest')).toBeLessThan(kinds.indexOf('Snapshot'));
    expect(entriesAfter(ben, before).slice(0, 2)).toEqual(['by Ana', 'participantRejoined']);
    expect(sentTo(bens(), 'Snapshot')).toEqual([encodedId(dan)]);
    // Its merge Snapshot ends at Ana's action.
    const snapshot = bens().find(({ t }) => t === 'Snapshot') ?? fail('expected a Snapshot');
    expect(snapshot.body['lastAction']).toEqual({
      n: before + 1,
      epoch: { epoch: 1, leader: encodedId(ana) },
    });
    // Dan's next ResyncRequest, JOIN_RETRY after the decision, gets the merge Snapshot, which he adopts.
    world.network.restore('Dan');
    const after = sentBy(ben);
    await world.pass(JOIN_RETRY);
    expect(sentTo(after(), 'Snapshot')).toEqual([encodedId(dan)]);
    expect(follows(dan, ben)).toBe(true);
    expect(dan.shown()?.appState).toEqual(ben.shown()?.appState);
  });
});

describe("SessionLogic, a device in both summaries without the kept leader's `EpochStarted`", () => {
  it("SC-28: a device in both summaries of a decided merge whose kept leader's `EpochStarted` is lost, that leader still heard, sends it `ResyncRequest` `JOIN_RETRY` after the decision, again after each such wait; the kept leader answers with that `EpochStarted` again, `to` set to that device, which follows it and ends its part of the merge; a `ResyncRequest` in the merge's epoch gets no `EpochStarted`", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    // Ben's EpochStarted messages reach Dan only; Ana, hidden, is in both summaries, Ben's kept.
    for (const [from, to] of [
      ['Ben', 'Chloe'],
      ['Dan', 'Chloe'],
      ['Ben', 'Ana'],
      ['Dan', 'Ana'],
    ] as const) {
      world.network.drop(from, to, ['EpochStarted']);
    }
    const anas = sentBy(ana);
    const bens = sentBy(ben);
    ana.visibility.hide();
    await world.pass(HEARTBEAT_INTERVAL);
    expect([follows(ben, ben), epochOf(ben), follows(ana, ana), epochOf(ana)]).toEqual([
      true,
      3,
      true,
      1,
    ]);
    ana.visibility.show();
    world.network.restore('Ben');
    world.network.restore('Dan');
    // JOIN_RETRY after the decision, Ana and Chloe ask Ben; Ben sends each its EpochStarted again.
    await world.pass(JOIN_RETRY);
    expect(sentTo(anas(), 'ResyncRequest')).toEqual([encodedId(ben)]);
    expect(sentTo(bens(), 'EpochStarted').toSorted()).toEqual(
      [ana, chloe].map(encodedId).toSorted(),
    );
    for (const member of [ana, chloe])
      expect([follows(member, ben), epochOf(member)]).toEqual([true, 3]);
    expect(ana.shown()?.screen).toBe('session');
    // Dan, who follows epoch 3, gets no EpochStarted for a ResyncRequest.
    const after = sentBy(ben);
    arrives(world, ben, 'Ben', dan, epoch(3), { t: 'ResyncRequest', body: lastBody(dan) });
    expect(sentTo(after(), 'EpochStarted')).toEqual([]);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, chloe, dan]) expect(follows(member, ben)).toBe(true);
  });
});

/** The partner that each Heartbeat of a leader's own names in `merging`, or none; not those it relays. */
const mergingOf = (sent: readonly Sent[]) =>
  sent.flatMap(({ t, from, body }) =>
    t === 'Heartbeat' && body['leader'] === from ? [body['merging'] ?? null] : [],
  );

describe('SessionLogic, GroupSeen', () => {
  it("SC-28: a follower with no merge under way that hears a member following another leader sends its leader `GroupSeen` with that leader and epoch, and none once its leader's summary has started a merge; a leader drops a `GroupSeen` that names itself, and one whose named leader's last `Heartbeat` names this leader in its epoch; a device that does not lead drops a `GroupSeen`", async () => {
    // Ana's identifier is the smallest of the four (the seeds), so Chloe, leading, never starts.
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    expect([ben, chloe, dan].every((one) => idOf(ana).compare(idOf(one)) < 0)).toBe(true);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    expect([follows(dan, chloe), epochOf(chloe)]).toEqual([true, 2]);
    // Only Ben's links carry again: Ben tells Ana, who starts, and sends GroupSeen no more after.
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t }) => t === 'GroupSeen');
    carryAgain(world, ['Ben'], ['Chloe', 'Dan']);
    while (seen().length === 0) await world.pass(100);
    expect(seen().map(({ to, body }) => [to, body])).toEqual([
      [encodedId(ana), { leader: encodedId(chloe), epoch: 2 }],
    ]);
    await world.pass(10_000);
    expect(seen()).toHaveLength(1);
    const leader = [ana, chloe].find((one) => follows(one, one)) ?? fail('expected a leader');
    for (const member of [ana, ben, chloe, dan]) expect(follows(member, leader)).toBe(true);

    // On a leader: a GroupSeen that names it, or a leader that follows it, is dropped; Ben drops any.
    const anas = sentBy(leader === ana ? ana : chloe);
    const self = leader === ana ? ana : chloe;
    const e = epoch(epochOf(self) ?? 1);
    const from = leader === ana ? ben : dan;
    const name = leader === ana ? 'Ana' : 'Chloe';
    arrives(world, self, name, from, e, { t: 'GroupSeen', body: { leader: idOf(self), epoch: e } });
    arrives(world, self, name, from, e, { t: 'GroupSeen', body: { leader: idOf(from), epoch: e } });
    const other = leader === ana ? ana : ben;
    arrives(world, from, leader === ana ? 'Ben' : 'Dan', other, e, {
      t: 'GroupSeen',
      body: { leader: idOf(chloe), epoch: epoch(2) },
    });
    await world.settle();
    expect(typesOf(anas())).not.toContain('GroupSummary');
  });

  it("SC-28: a leader drops a `GroupSeen` during another merge and one that names the leader and epoch of a summary in `mergedIn`; a merge that `GroupSeen` started is dropped `SILENCE_TIMEOUT` after its summary while the participant that it named is heard every second as a follower; with no merge under way, a follower keeps another leader's `GroupSummary` aside, so that its own leader's summary decides with both", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    // Nothing of Dan's reaches Ana: silent for her, Dan still follows her.
    world.network.drop('Dan', 'Ana');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    expect(follows(dan, ana)).toBe(true);
    const anas = sentBy(ana);
    arrives(world, ana, 'Ana', ben, epoch(1), {
      t: 'GroupSeen',
      body: { leader: idOf(dan), epoch: epoch(2) },
    });
    expect(sentTo(anas(), 'GroupSummary')).toEqual([]);
    expect(typesOf(anas())).toContain('GroupSummary');
    // During that merge, another GroupSeen is dropped.
    const during = sentBy(ana);
    arrives(world, ana, 'Ana', ben, epoch(1), {
      t: 'GroupSeen',
      body: { leader: idOf(chloe), epoch: epoch(2) },
    });
    expect(typesOf(during())).toEqual([]);
    // Dan's messages pass again, a follower heard every second: the merge is dropped all the same.
    world.network.carryAgain('Dan', 'Ana');
    const beats = sentBy(ana);
    await world.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL - 100);
    expect(mergingOf(beats()).at(-1)).toBe(encodedId(dan));
    await world.pass(HEARTBEAT_INTERVAL + 200);
    expect(mergingOf(beats()).at(-1)).toBeNull();
    expect(epochOf(ana)).toBe(1);

    // A summary of Dan's, the leader of a group of one, reaches Ben first, kept aside, then Ana.
    // Dan's links, told again, name Ana: Ben passes nothing of Dan's on to her.
    await danSilent(world);
    arrives(world, ben, 'Ben', dan, epoch(2), linksOf([ana, ben]));
    const summary = dansSummary(ana, dan, epoch(2), [dan], ana);
    arrives(world, ben, 'Ben', dan, epoch(2), summary);
    await world.pass(HEARTBEAT_INTERVAL);
    arrives(world, ana, 'Ana', dan, epoch(2), summary);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect([follows(ben, ana), epochOf(ben)]).toEqual([true, 3]);
    // Right after the merge, a GroupSeen naming Dan in epoch 2, a summary merged, is dropped.
    const after = sentBy(ana);
    arrives(world, ana, 'Ana', ben, epoch(3), {
      t: 'GroupSeen',
      body: { leader: idOf(dan), epoch: epoch(2) },
    });
    expect(typesOf(after())).not.toContain('GroupSummary');
  });
});

describe('SessionLogic, GroupSeen again, while catching up, and the smaller identifier', () => {
  it('SC-28: a follower sends its leader `GroupSeen` again `SILENCE_TIMEOUT` later while it still hears that group and no merge has started; a leader starts step 1 on a `GroupSeen` at once even while it catches up; a leader whose identifier is the larger starts nothing on it', async () => {
    const { world, ana, ben, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    // Ben hears Dan lead, every second; Ana never gets Ben's GroupSeen, nor Dan's messages.
    world.network.drop('Ben', 'Ana', ['GroupSeen']);
    arrives(world, ben, 'Ben', dan, epoch(2), linksOf([ana, ben]));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t, from }) => t === 'GroupSeen' && from === encodedId(ben));
    for (let second = 0; second <= SILENCE_TIMEOUT / HEARTBEAT_INTERVAL; second += 1) {
      arrives(world, ben, 'Ben', dan, epoch(2), leading(dan));
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen().map(({ to, body }) => [to, body])).toEqual(
      [1, 2].map(() => [encodedId(ana), { leader: encodedId(dan), epoch: 2 }]),
    );

    // Chloe, a new leader still catching up (Dan's EpochAck lost), starts at once on a GroupSeen naming Ben.
    const other = await sessionWith(4);
    other.world.network.silence('Ana');
    other.world.network.silence('Ben');
    other.world.network.drop('Dan', 'Chloe', ['EpochAck']);
    while (!follows(other.chloe, other.chloe)) await other.world.pass(100);
    const chloes = sentBy(other.chloe);
    arrives(other.world, other.chloe, 'Chloe', other.dan, epoch(epochOf(other.chloe) ?? 1), {
      t: 'GroupSeen',
      body: { leader: idOf(other.ben), epoch: epoch(1) },
    });
    const own = chloes().filter(
      ({ t, from }) => t === 'GroupSummary' && from === encodedId(other.chloe),
    );
    expect(own.map(({ body }) => body['to'])).toContain(encodedId(other.ben));

    // Chloe leading her group of a split, larger than Ana: a GroupSeen naming Ana starts nothing.
    const third = await sessionWith(4);
    split(third.world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await third.world.pass(10_000);
    const thirds = sentBy(third.chloe);
    arrives(third.world, third.chloe, 'Chloe', third.dan, epoch(2), {
      t: 'GroupSeen',
      body: { leader: idOf(third.ana), epoch: epoch(1) },
    });
    await third.world.pass(HEARTBEAT_INTERVAL);
    expect(
      thirds().filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(third.chloe)),
    ).toEqual([]);
  });
});

/** A Heartbeat of this member as the leader of its own group in that epoch, naming a partner in `merging`. */
const leading = (member: TestDevice, merging?: TestDevice): Message => ({
  t: 'Heartbeat',
  body: {
    leader: idOf(member),
    ...lastBody(member),
    ...(merging === undefined ? {} : { merging: idOf(merging) }),
  },
});

describe('SessionLogic, pairs', () => {
  it("SC-28, pairs: a leader's summary names its partner in `to` and its `Heartbeat` names it in `merging` until the merge ends; without a `JoinRequest`, only the leader with the smaller identifier starts, the other on a summary that names it; a leader drops a summary naming another leader, a third leader's during a merge, and starts no merge with a leader whose `Heartbeat` names another partner; a leader whose partner's summary or `Heartbeat` names another partner drops its merge and starts again once that leader names none; a follower decides only on its leader's latest summary and the partner's that names it", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    const anas = sentBy(ana);
    // One copy of each summary of Ana's own broadcast, which goes once on each link; not those relayed.
    const summaries = () => [
      ...new Map(
        anas()
          .filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(ana))
          .map((one) => [JSON.stringify(one), one]),
      ).values(),
    ];
    const at = (device: TestDevice, message: Message, e = 2) =>
      arrives(world, device, device === ana ? 'Ana' : 'Ben', dan, epoch(e), message);
    // No merge: a summary naming another leader, or a Heartbeat naming another partner, starts none.
    at(ana, dansSummary(ana, dan, epoch(2), [dan], chloe));
    at(ana, leading(dan, chloe));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(summaries()).toEqual([]);
    expect(mergingOf(anas()).at(-1)).toBeNull();
    // Dan leads and names no partner: Ana, the smaller identifier, starts, naming Dan.
    at(ana, leading(dan));
    expect(summaries().map(({ body }) => body['to'])).toEqual([encodedId(dan)]);
    await world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(anas()).at(-1)).toBe(encodedId(dan));
    // A third leader's summary, Chloe's, naming Ana, is dropped during the merge.
    arrives(world, ana, 'Ana', chloe, epoch(5), dansSummary(ana, chloe, epoch(5), [chloe], ana));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(anas()).at(-1)).toBe(encodedId(dan));
    // Dan's Heartbeat names Chloe: Ana is unpaired and drops the merge, then starts again.
    at(ana, leading(dan, chloe));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(anas()).at(-1)).toBeNull();
    at(ana, leading(dan));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(anas()).at(-1)).toBe(encodedId(dan));
    expect(summaries()).toHaveLength(2);
    // Ben, a follower, has Ana's summary; Chloe's, which names Ana and would win, makes no pair.
    arrives(
      world,
      ben,
      'Ben',
      chloe,
      epoch(5),
      dansSummary(ana, chloe, epoch(5), [chloe, dan], ana),
    );
    // Dan's summary names Ana: Ana and Ben decide on that pair, Ana's group kept.
    const summary = dansSummary(ana, dan, epoch(2), [dan], ana);
    at(ana, summary);
    at(ben, summary);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect([follows(ben, ana), epochOf(ben), epochOf(ana)]).toEqual([true, 3, 3]);
    expect(mergingOf(anas()).at(-1)).toBeNull();
  });

  it("SC-28, pairs: without a `JoinRequest`, the leader with the larger identifier starts no merge on another leader's `Heartbeat`, and starts one on a summary that names it, with that summary's leader as its partner", async () => {
    const { world, ana, chloe } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    const chloes = sentBy(chloe);
    arrives(world, chloe, 'Chloe', ana, epoch(1), leading(ana));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(typesOf(chloes())).not.toContain('GroupSummary');
    arrives(world, chloe, 'Chloe', ana, epoch(1), {
      t: 'GroupSummary',
      body:
        ana.logic.replica?.session.summary([idOf(ana)], idOf(chloe)) ?? fail('expected a replica'),
    });
    const answer =
      chloes().find(({ t, from }) => t === 'GroupSummary' && from === encodedId(chloe)) ??
      fail('expected a summary');
    expect(answer.body['to']).toBe(encodedId(ana));
  });
});

describe('SessionLogic, an undecided merge', () => {
  it("SC-28: a leader's undecided merge lasts only on evidence of its partner: with its starting summary lost (`drop`), it drops the merge `SILENCE_TIMEOUT` after that summary and sends a new one once the partner names no other partner; a partner whose `Heartbeat` names it in `merging` keeps it, then frees it `SILENCE_TIMEOUT` after that last evidence, while another leader's `Heartbeat` and a participant's presence do not keep the merge", async () => {
    const { world, ana, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    const anas = sentBy(ana);
    const shown = () => mergingOf(anas()).at(-1);
    const fromDan = (message: Message) => arrives(world, ana, 'Ana', dan, epoch(2), message);
    // Dan leads: Ana starts, and her summary never reaches him.
    fromDan(leading(dan));
    const started = world.clock.now();
    await world.pass(SILENCE_TIMEOUT - 100);
    expect(shown()).toBe(encodedId(dan));
    await world.pass(100 + HEARTBEAT_INTERVAL);
    expect(shown()).toBeNull();
    expect(world.clock.now() - started).toBeLessThan(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    // Dan still leads and names no partner: a new merge, which his Heartbeat naming Ana keeps.
    fromDan(leading(dan));
    await world.pass(2000);
    fromDan(leading(dan, ana));
    // Chloe leading and Ben's presence keep nothing.
    await world.pass(2000);
    arrives(world, ana, 'Ana', chloe, epoch(3), leading(chloe));
    await world.pass(SILENCE_TIMEOUT - 2000 - 100);
    expect(shown()).toBe(encodedId(dan));
    await world.pass(100 + HEARTBEAT_INTERVAL);
    expect(shown()).toBeNull();
    expect(epochOf(ana)).toBe(1);
  });

  it("SC-28: a partner whose `Heartbeat` names another leader frees the leader's undecided merge `SILENCE_TIMEOUT` after its last evidence; SC-24: a merge that a returner's view started, its named leader silent, ends the same way though the returner is heard, after which the leader refuses no returner with `busy`, and the returner's `JOIN_RETRY`, going on until the merge's outcome, sends a `JoinRequest` with its own summary once it leads, its group then merged with the leader's", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    // Dan's links, told again, name Ben: Ana passes nothing of Dan's on to him.
    arrives(world, ana, 'Ana', dan, epoch(2), linksOf([ana, ben]));
    const anas = sentBy(ana);
    const shown = () => mergingOf(anas()).at(-1);
    // Dan leads and names Ana in merging, then follows Chloe: his last evidence frees Ana later.
    arrives(world, ana, 'Ana', dan, epoch(2), leading(dan));
    arrives(world, ana, 'Ana', dan, epoch(2), leading(dan, ana));
    await world.pass(1000);
    arrives(world, ana, 'Ana', dan, epoch(3), {
      t: 'Heartbeat',
      body: { leader: idOf(chloe), ...lastBody(dan) },
    });
    await world.pass(SILENCE_TIMEOUT - 1000 - 100);
    expect(shown()).toBe(encodedId(dan));
    await world.pass(100 + HEARTBEAT_INTERVAL);
    expect(shown()).toBeNull();

    // SC-24: Ana alone; Ben leads Chloe, then goes silent while Chloe, still following him, reads Ana's code.
    const other = await sessionWith(3);
    await cutOff(other.world, other.ana, 'Ana');
    expect(follows(other.chloe, other.ben)).toBe(true);
    other.world.network.silence('Ben');
    const others = sentBy(other.ana);
    const chloes = sentBy(other.chloe);
    await comeBack(other.world, other.chloe, other.ana);
    await other.world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(others()).at(-1)).toBe(encodedId(other.ben));
    await other.world.pass(SILENCE_TIMEOUT);
    expect(mergingOf(others()).at(-1)).toBeNull();
    expect(sentTo(others(), 'JoinRefused')).toEqual([]);
    // Chloe's JoinRequest goes again JOIN_RETRY later; she leads once Ben is silent for her, and
    // her next JoinRequest, the only message of hers that reaches Ana as a leader, has her own summary.
    other.world.network.drop('Chloe', 'Ana', ['Heartbeat', 'GroupSummary']);
    await other.world.pass(10_000);
    const groups = chloes().flatMap(({ t, body }) => (t === 'JoinRequest' ? [body['group']] : []));
    expect(groups.length).toBeGreaterThanOrEqual(3);
    expect(groups[0]).toMatchObject({ leader: encodedId(other.ben), epoch: 2 });
    expect(groups.at(-1)).toMatchObject({ leader: encodedId(other.chloe), epoch: 3 });
    other.world.network.carryAgain('Chloe', 'Ana');
    await other.world.pass(HEARTBEAT_INTERVAL);
    expect(follows(other.chloe, other.ana) || follows(other.ana, other.chloe)).toBe(true);
    expect(typesOf(others())).not.toContain('JoinRefused');
  });

  it("SC-28: a follower's merge started by its leader's summary ends undecided when its leader's `Heartbeat` names no partner in `merging`; after it, it sends `GroupSeen` again", async () => {
    const { world, ana, ben, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    // Ben hears Dan lead, and tells Ana; Ana's GroupSeen is lost.
    // Dan's links, told again, name Ana: Ben passes nothing of Dan's on to her.
    world.network.drop('Ben', 'Ana', ['GroupSeen']);
    arrives(world, ben, 'Ben', dan, epoch(2), linksOf([ana, ben]));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t }) => t === 'GroupSeen');
    arrives(world, ben, 'Ben', dan, epoch(2), leading(dan));
    expect(seen()).toHaveLength(1);
    // A summary of Ana's naming Dan starts Ben's part; Ana's next Heartbeat names no partner and ends it.
    const own = ana.logic.replica?.session.summary([idOf(ana), idOf(ben)], idOf(dan));
    arrives(world, ben, 'Ben', ana, epoch(1), {
      t: 'GroupSummary',
      body: own ?? fail('expected a replica'),
    });
    arrives(world, ben, 'Ben', dan, epoch(2), leading(dan));
    await world.pass(HEARTBEAT_INTERVAL + 100);
    expect(seen()).toHaveLength(2);
  });

  it("SC-28: a follower's merge started by its leader's summary, with no `Heartbeat` of its leader naming no partner, ends undecided `SILENCE_TIMEOUT` after that summary without the partner's, after which it sends `GroupSeen` again; a later summary of the same leader, with other `members`, replaces the earlier, and the follower decides on it as its leader does", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    ana.logic.proposeAction('by Ana');
    await danSilent(world);
    // Dan's links, told again, name Ana and Ben: neither passes anything of Dan's on to the other.
    for (const [device, name] of [
      [ana, 'Ana'],
      [ben, 'Ben'],
    ] as const) {
      arrives(world, device, name, dan, epoch(2), linksOf([ana, ben]));
    }
    // Ana merges with Dan, his Heartbeat naming her every two seconds; her own summaries never reach Ben.
    world.network.drop('Ana', 'Ben', ['GroupSummary']);
    arrives(world, ana, 'Ana', dan, epoch(2), leading(dan));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t, from }) => t === 'GroupSeen' && from === encodedId(ben));
    const summaryOf = (members: readonly TestDevice[]): Message => ({
      t: 'GroupSummary',
      body: ana.logic.replica?.session.summary(members.map(idOf), idOf(dan)) ?? fail('replica'),
    });
    arrives(world, ben, 'Ben', ana, epoch(1), summaryOf([ana, ben]));
    for (let at = 0; at < 3; at += 1) {
      arrives(world, ana, 'Ana', dan, epoch(2), leading(dan, ana));
      arrives(world, ben, 'Ben', dan, epoch(2), leading(dan));
      await world.pass(2 * HEARTBEAT_INTERVAL);
    }
    // No GroupSeen during its part; one once its part ended, Dan's group still heard.
    expect(seen()).toHaveLength(1);

    // A later summary of Ana's, listing Ben too, replaces the one that lists Ana alone: Ana's branch is kept.
    arrives(world, ben, 'Ben', ana, epoch(1), summaryOf([ana]));
    arrives(world, ben, 'Ben', ana, epoch(1), summaryOf([ana, ben]));
    arrives(world, ben, 'Ben', dan, epoch(2), dansSummary(ana, dan, epoch(2), [dan, chloe], ana));
    ana.logic.proposeAction('after');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(entriesAfter(ben, 1)).toContain('after');
  });

  it("SC-24: a participant that still follows its leader reads a code while another participant is disconnected: its `JoinRequest`'s `group`, its view of its leader's group, lists that leader among its `members`, names it in its epoch and passes validation; the leader answers with its own `GroupSummary` alone, numbers nothing, refuses no later returner with `busy`, and the participant ends its merge at that summary, `JOIN_RETRY` stopped and no message shown", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    await cutOff(world, chloe, 'Chloe');
    const before = ana.logic.replica?.session.last.n ?? fail('expected a replica');
    const codes = codesOf(ben);
    const anas = sentBy(ana);
    const bens = sentBy(ben);
    await comeBack(world, ben, ana);
    const request = bens().find(({ t }) => t === 'JoinRequest') ?? fail('expected a JoinRequest');
    expect(request.body).toMatchObject({
      group: {
        leader: encodedId(ana),
        epoch: 1,
        members: expect.arrayContaining([expect.objectContaining({ participant: encodedId(ana) })]),
      },
    });
    expect(ana.logic.droppedMessages).toBe(0);
    const answers = anas().filter(({ t }) => t === 'GroupSummary');
    expect(answers.map(({ to, body }) => [to, body['to']])).toEqual([[encodedId(ben), undefined]]);
    expect(typesOf(anas())).not.toContain('EpochStarted');
    expect(ana.logic.replica?.session.last.n).toBe(before);
    expect(ben.shown()?.screen).toBe('session');
    expect(codesOf(ben)).toEqual(codes);
    await world.pass(2 * JOIN_RETRY);
    expect(bens().filter(({ t }) => t === 'JoinRequest')).toHaveLength(1);
    // Chloe comes back through Ana: no busy, one merge.
    const refusals = sentBy(ana);
    await comeBack(world, chloe, ana);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(refusals().filter(({ t }) => t === 'JoinRefused')).toEqual([]);
    for (const member of [ben, chloe]) expect(follows(member, ana)).toBe(true);
  });
});

// Proposed tests of the review platform-06-kept-follower-fix: append to packages/core/src/session/leadership.test.ts.
/**
 * Ana and Ben split from Chloe and Dan; Ben numbers an action, so that the
 * merge keeps Ana's branch (D-15); the links carry messages again with
 * Ana's merge `EpochStarted` to Ben lost: Ben has decided for his own
 * leader's branch, before any Heartbeat of Ana's new epoch.
 */
async function keptForBen() {
  const { world, ana, ben, chloe, dan } = await sessionWith(4);
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  ben.logic.proposeAction('by Ben');
  await world.settle();
  world.network.drop('Ana', 'Ben', ['EpochStarted']);
  carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(HEARTBEAT_INTERVAL);
  return { world, ana, ben, chloe, dan };
}

/** The Heartbeats that the device sends itself among the sent envelopes. */
const beatsOf = (sent: () => Sent[], d: TestDevice) =>
  sent().filter(({ t, from }) => t === 'Heartbeat' && from === encodedId(d));

describe('SessionLogic, a follower whose merge kept its own leader, that stops following it', () => {
  it("SC-28: a follower decided for its own leader's branch, that leader's merge `EpochStarted` lost, ends its part with nothing told when that leader's `Heartbeat` names another leader in a newer epoch and its election starts: leading, its `Heartbeat`s name no partner in `merging` (P-KEPTFOLLOWER-02)", async () => {
    const { world, ana, ben, chloe } = await keptForBen();
    const messages = codesOf(ben);
    const newer = (epochOf(ana) ?? fail('expected an epoch')) + 1;
    arrives(world, ben, 'Ben', ana, epoch(newer), {
      t: 'Heartbeat',
      body: { leader: idOf(chloe), ...lastBody(ana) },
    });
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT * 4);
    const sent = sentBy(ben);
    await world.pass(SILENCE_TIMEOUT * 4);
    const beats = sent().filter(({ t, from }) => t === 'Heartbeat' && from === encodedId(ben));
    expect(beats.length).toBeGreaterThan(0);
    expect(beats.every(({ body }) => body['merging'] === undefined)).toBe(true);
    expect(codesOf(ben).filter((code) => !messages.includes(code))).not.toContain('connectedAgain');
  });

  it("SC-28: a follower decided for its own leader's branch, its page hidden, that follows the `EpochStarted` of another leader ends its part with nothing told: that leader's `Heartbeat` above the summaries' epochs ends no QR handshake screen (P-KEPTFOLLOWER-02)", async () => {
    const { world, ana, ben, dan } = await keptForBen();
    ben.visibility.hide();
    ben.logic.inviteSomeone();
    await world.settle();
    expect(ben.shown()?.screen).toBe('offerShown');
    const e = epoch((epochOf(ana) ?? fail('expected an epoch')) + 3);
    arrives(world, ben, 'Ben', dan, e, epochStarted([dan, ben], ana));
    expect(follows(ben, dan)).toBe(true);
    arrives(world, ben, 'Ben', dan, e, {
      t: 'Heartbeat',
      body: { leader: idOf(dan), ...lastBody(ben) },
    });
    expect(ben.shown()?.screen).toBe('offerShown');
    expect(codesOf(ben)).not.toContain('connectedAgain');
  });

  it("SC-28: a follower decided for its own leader's branch, showing its code, keeps that screen when its leader leaves and its part ends (P-KEPTFOLLOWER-02)", async () => {
    const { world, ana, ben } = await keptForBen();
    ben.logic.inviteSomeone();
    await world.settle();
    ana.logic.leave();
    await world.settle();
    expect(follows(ben, ben)).toBe(true);
    expect(ben.shown()?.screen).toBe('offerShown');
  });

  for (const how of ['leaves', 'hides its page'] as const) {
    it(`SC-28: a follower with its leader's summary alone, its part undecided, ends it when that leader ${how}: leading, its \`Heartbeat\`s name no partner in \`merging\` (P-KEPTFOLLOWER-02)`, async () => {
      const { world, ana, ben } = await sessionWith(4);
      split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
      await world.pass(10_000);
      ben.logic.proposeAction('by Ben');
      await world.settle();
      carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
      for (const from of ['Chloe', 'Dan'])
        for (const to of ['Ana', 'Ben']) world.network.drop(from, to, ['GroupSummary']);
      await world.pass(HEARTBEAT_INTERVAL);
      const sent = sentBy(ben);
      if (how === 'leaves') ana.logic.leave();
      else ana.visibility.hide();
      await world.pass(HEARTBEAT_INTERVAL * 2);
      expect(beatsOf(sent, ben).length).toBeGreaterThan(0);
      expect(beatsOf(sent, ben).every(({ body }) => body['merging'] === undefined)).toBe(true);
    });
  }

  it("SC-24: a follower of the kept group that shows its code ends that screen at its own leader's merge `EpochStarted`", async () => {
    const { world, ana, ben } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction('by Ben');
    await world.settle();
    ben.logic.inviteSomeone();
    await world.settle();
    expect(ben.shown()?.screen).toBe('offerShown');
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(HEARTBEAT_INTERVAL + ELECTION_WAIT);
    expect(follows(ben, ana)).toBe(true);
    expect(ben.shown()?.screen).toBe('session');
  });

  it("SC-28: a part decided for its own leader's branch during its election, both pages hidden, ends when its page is visible again with that leader silent: leading, its `Heartbeat`s name no partner in `merging`, and the three others end with one leader (P-KEPTFOLLOWER-02)", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction('by Ben');
    await world.settle();
    ben.visibility.hide();
    await world.settle();
    ana.visibility.hide();
    await world.settle();
    world.network.drop('Ana', 'Ben', ['EpochStarted']);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.silence('Ana');
    ben.visibility.show();
    await world.pass(SILENCE_TIMEOUT * 4);
    const sent = sentBy(ben);
    await world.pass(SILENCE_TIMEOUT * 10);
    expect(beatsOf(sent, ben).length).toBeGreaterThan(0);
    expect(beatsOf(sent, ben).every(({ body }) => body['merging'] === undefined)).toBe(true);
    const leaders = [ben, chloe, dan].map((d) =>
      [ana, ben, chloe, dan].findIndex((o) => follows(d, o)),
    );
    expect(new Set(leaders).size).toBe(1);
  });
});
