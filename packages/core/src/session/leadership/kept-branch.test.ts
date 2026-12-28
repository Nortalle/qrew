import { describe, expect, it, vi } from 'vitest';
import { decodeMessage, encodeMessage } from '../../protocol/codec.ts';
import type { Envelope } from '../../protocol/messages.ts';
import {
  ELECTION_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LEAVE_GRACE,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import { decodeUtf8 } from '../../protocol/utf8.ts';
import { EntryEpoch } from '../../domain/entry-epoch.ts';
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
  dansSummary,
  encodedId,
  lastBody,
  membershipNumbered,
  newId,
  type Sent,
  sentBy,
  sentTo,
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
import {
  carryAgain,
  comeBack,
  cutOff,
  danSilent,
  NAMES,
  sessionWith,
  split,
} from '../../testing/scenarios.ts';

/** The summary of the device's group of one, naming that partner in `to`. */
const groupOf = (device: TestDevice, to?: TestDevice) =>
  device.logic.replica?.session.summary([idOf(device)], to && idOf(to)) ?? fail('replica');

/**
 * Ben, cut off, comes back through Ana, his merge Snapshot lost: Ana's
 * link with Ben, the JoinRequest that he sent and the merge's epoch.
 */
async function returnWithSnapshotLost() {
  const { world, ana, ben } = await sessionWith(3);
  await cutOff(world, ben);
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
    const body = { ...request.body, group: { ...group, lastSequence } };
    ana.logic.message(link, encodeMessage({ ...request, id: newId(), body }));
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
    arrives(world, ana, ben, epoch(mergeEpoch + 1), {
      t: 'ResyncRequest',
      body: { lastSequence: last.n, lastEntryEpoch: last.entryEpoch },
    });
    expect(typesOf(resync())).toEqual(['Entries']);
  });
});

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
  const [ana, ben, chloe, dan, eve, fay] = NAMES.slice(0, 6).map((name, at) =>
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
    arrives(world, eve, chloe, epoch(chloes.epoch.number + 1), {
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

describe('SessionLogic, a kept leader whose own replica lists it disconnected', () => {
  it("SC-22, SC-28: a new leader that catches up from its follower's log, which lists it disconnected, and is then a merge's kept leader numbers the merge's `participant-rejoined`, then its own, then the upkeep's `participant-disconnected`, and every device lists it connected (P-NEVERLEFT-06, P-CATCH-07)", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
    await world.pass(10_000);
    // Ben's messages stop reaching Ana: she numbers him disconnected, on every device of her group.
    world.network.drop('Ben', 'Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    // Ana goes silent; Chloe's EpochAck lost, Ben leads and catches up as the groups meet.
    world.network.silence('Ana');
    world.network.drop('Chloe', 'Ben', ['EpochAck']);
    while (!follows(ben, ben)) await world.pass(100);
    world.network.carryAgain('Chloe', 'Ben');
    const bens = sentBy(ben);
    world.network.carryAgain('Ben', 'Dan');
    world.network.carryAgain('Chloe', 'Dan');
    await world.pass(8000);
    expect([follows(ben, ben), follows(chloe, ben), follows(dan, ben)]).toEqual([true, true, true]);
    expect(membershipNumbered(bens())).toEqual([
      { kind: 'participant-rejoined', subject: encodedId(dan), realAddress: false },
      { kind: 'participant-rejoined', subject: encodedId(ben), realAddress: false },
      { kind: 'participant-disconnected', subject: encodedId(ana) },
    ]);
    for (const device of [ben, chloe, dan]) {
      expect(
        device.logic.replica?.session.members.find(({ id }) => id.equals(idOf(ben)))?.status,
      ).toBe('connected');
    }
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
        arrives(world, ben, dan, epoch(2), {
          t: 'JoinRequest',
          body: { participant: idOf(dan), realAddress: false, group: groupOf(dan, ben) },
        });
        arrives(world, ben, dan, epoch(2), { t: 'ResyncRequest', body: lastBody(dan) });
        arrives(world, ben, ana, epoch(1), {
          t: 'JoinRequest',
          body: { participant: idOf(ana), realAddress: false, group: groupOf(ana) },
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

describe("SessionLogic, the kept leader's sources", () => {
  it("SC-28: a kept leader catches up from the members that only its own summary lists, never from one in both summaries, though that member's `EpochAck` shows the longer log (step 4)", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    await danSilent(world);
    // Chloe's own acknowledgements never reach Ana; Dan's summary lists Chloe too, and is the smaller group.
    world.network.drop('Chloe', 'Ana', ['EpochAck']);
    const anas = sentBy(ana);
    arrives(world, ana, dan, epoch(2), dansSummary(ana, dan, epoch(2), [dan, chloe], ana));
    await world.settle();
    expect([follows(ana, ana), epochOf(ana)]).toEqual([true, 3]);
    // Chloe, in both summaries, acknowledges the merge's epoch with a longer log: no source of Ana's.
    const longer = { lastSequence: 99, lastEntryEpoch: new EntryEpoch(epoch(1), idOf(ana)) };
    arrives(world, ana, chloe, epoch(3), { t: 'EpochAck', body: longer });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(sentTo(anas(), 'EntriesRequest')).toEqual([]);
    expect(follows(ben, ana)).toBe(true);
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
    arrives(world, ben, dan, epoch(3), { t: 'ResyncRequest', body: lastBody(dan) });
    expect(sentTo(after(), 'EpochStarted')).toEqual([]);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, chloe, dan]) expect(follows(member, ben)).toBe(true);
  });
});

/** The codes of the messages the device shows. */
const codesOf = (device: TestDevice) => device.shown()?.messages.map(({ code }) => code) ?? [];

/**
 * Ana and Ben split from Chloe and Dan; Ben numbers an action, so that the
 * merge keeps Ana's branch (D-15); the links carry messages again with
 * Ben's EpochAck to Ana lost: Ana, the kept leader, has started the merge's
 * epoch and still catches up, waiting `ELECTION_WAIT` for Ben's EpochAck.
 */
async function anaKeptCatchingUp() {
  const devices = await sessionWith(4);
  const { world, ana, ben } = devices;
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  expect(follows(ben, ana)).toBe(true);
  ben.logic.proposeAction('by Ben');
  await world.settle();
  const summaries = epochOf(ana) ?? fail('expected an epoch');
  world.network.drop('Ben', 'Ana', ['EpochAck']);
  carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  while ((epochOf(ana) ?? 0) <= summaries) await world.pass(50);
  return { ...devices, mergeEpoch: epochOf(ana) ?? fail('expected an epoch') };
}

describe('SessionLogic, a kept leader still catching up that follows another leader', () => {
  it("SC-28: a kept leader still catching up, its page hidden, that follows another participant's `EpochStarted` naming it abandons the merge, told nothing, and follows that participant as any follower: another leader's `Heartbeat` makes two groups meet, with `GroupSeen`; leading again after that participant's silence, it numbers nothing for the merge and sends no merge `Snapshot` (P-KEPTLEADER-07)", async () => {
    const { world, ana, ben, chloe, mergeEpoch } = await anaKeptCatchingUp();
    // Only Ana and Ben from now on; Ben's own messages no longer reach Ana.
    world.network.silence('Chloe');
    world.network.silence('Dan');
    world.network.drop('Ben', 'Ana');
    const messages = codesOf(ana);
    const anas = sentBy(ana);
    ana.visibility.hide();
    const e = epoch(mergeEpoch + 1);
    arrives(world, ana, ben, e, {
      t: 'EpochStarted',
      body: { members: [idOf(ben), idOf(ana)], refused: [], ...lastBody(ben) },
    });
    expect(follows(ana, ben)).toBe(true);
    // Told nothing: no message comes with the abandon (P-KEPTLEADER-07).
    expect(codesOf(ana)).toEqual(messages);
    ana.visibility.show();
    arrives(world, ana, chloe, e, {
      t: 'Heartbeat',
      body: { leader: idOf(chloe), ...lastBody(chloe) },
    });
    expect(typesOf(anas())).toContain('GroupSeen');
    await world.pass(SILENCE_TIMEOUT + 2 * ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(ana, ana)).toBe(true);
    const numbered = anas().flatMap(({ t, from, body }) =>
      t === 'Entry' && from === encodedId(ana) ? [body['kind']] : [],
    );
    expect(numbered).not.toContain('participant-rejoined');
    expect(numbered).not.toContain('participant-joined');
    expect(typesOf(anas())).not.toContain('Snapshot');
    // Told nothing of the merge: no outcome shown.
    const told = codesOf(ana).filter((code) => !messages.includes(code));
    expect(told.filter((code) => ['connectedAgain', 'notLinkedAgain'].includes(code))).toEqual([]);
  });

  it("SC-28: a kept leader still catching up that follows another participant's `EpochStarted` keeps no record of the members its `EpochStarted` refused: leading again, it answers a refused member's `ResyncRequest` with no `EpochStarted` of that merge, which would make it leave (P-KEPTLEADER-07)", async () => {
    const { world, ana, ben, eve } = await splitOverMax();
    const summaries = epochOf(ana) ?? fail('expected an epoch');
    world.network.drop('Ben', 'Ana', ['EpochAck']);
    world.network.drop('Fay', 'Ana', ['EpochAck']);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe']);
    while ((epochOf(ana) ?? 0) <= summaries) await world.pass(50);
    world.network.silence('Chloe');
    for (const other of ['Ben', 'Fay', 'Eve']) world.network.drop(other, 'Ana');
    ana.visibility.hide();
    const e = epoch((epochOf(ana) ?? fail('expected an epoch')) + 1);
    arrives(world, ana, ben, e, {
      t: 'EpochStarted',
      body: { members: [idOf(ben), idOf(ana)], refused: [], ...lastBody(ben) },
    });
    expect(follows(ana, ben)).toBe(true);
    ana.visibility.show();
    await world.pass(SILENCE_TIMEOUT + 2 * ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(follows(ana, ana)).toBe(true);
    const anas = sentBy(ana);
    // Ben reaches Eve: Ana's answer has a route.
    const now = epoch(epochOf(ana) ?? fail('expected an epoch'));
    arrives(world, ana, ben, now, { t: 'LinkState', body: { links: [idOf(ana), idOf(eve)] } });
    arrives(world, ana, eve, epoch(summaries), { t: 'ResyncRequest', body: lastBody(eve) });
    const toEve = anas().filter(({ to }) => to === encodedId(eve));
    expect(typesOf(toEve)).not.toContain('EpochStarted');
  });
});
