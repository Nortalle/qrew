import { describe, expect, it } from 'vitest';
import { toBase64Url } from '../../protocol/base64url.ts';
import { EntryEpoch } from '../../domain/entry-epoch.ts';
import { ParticipantId } from '../../domain/participant-id.ts';
import type { Message } from '../../protocol/messages.ts';
import {
  ELECTION_WAIT,
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LEAVE_GRACE,
  SILENCE_TIMEOUT,
} from '../../protocol/constants.ts';
import {
  codeOf,
  joinThrough,
  fragmentOf,
  read,
  type TestDevice,
} from '../../testing/test-device.ts';
import type { FakeWorld } from '../../testing/fake-world.ts';
import {
  arrives,
  dansSummary,
  encodedId,
  epochStarted,
  lastBody,
  leading,
  linksOf,
  mergingOf,
  outsider,
  outsidersSnapshot,
  outsidersSummary,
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
  sessionWith,
  split,
} from '../../testing/scenarios.ts';

const codesOf = (device: TestDevice) => device.shown()?.messages.map(({ code }) => code) ?? [];

describe('SessionLogic, a merge abandoned', () => {
  it('SC-24: a returner decided against its own branch, its kept leader silent by every route without the merge `EpochStarted` and `Snapshot`, abandons the merge `SILENCE_TIMEOUT` after it last heard it, not before and before any election: `sc-23-disconnected` with `notLinkedAgain`, its own log kept, then an epoch of its own at least two above the higher epoch of the two summaries', async () => {
    const { world, ana, ben } = await sessionWith(3);
    await cutOff(world, ben);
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
    await cutOff(world, ben);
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
    await cutOff(world, ben);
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
      await cutOff(world, dan);
      await cutOff(world, ben);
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
        ben.logic.joinFromOffer(fragmentOf(codeOf(dan)));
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
    await cutOff(world, chloe);
    await cutOff(world, ben);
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
  await cutOff(world, returner);
  const summary =
    ana.logic.replica?.session.summary([idOf(ana), idOf(follower)]) ?? fail('replica');
  arrives(world, follower, ana, epoch(epochOf(ana) ?? 1), {
    t: 'GroupSummary',
    body: summary,
  });
  return { world, ana, follower, returner, followerName, returnerName };
}

describe('SessionLogic, a merge abandoned, its kept leader unknown to the returner', () => {
  it('SC-24: a returner abandons the merge at the silence of a kept leader that joined after it was cut off, heard from its summary alone, never taken for heard while it is silent', async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(2);
    await cutOff(world, ben);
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

  it("SC-24, SC-25: a follower of the kept group whose leader's summary and `EpochStarted` are lost, with no merge under way, does nothing at its leader's `Heartbeat` in its own epoch; at one above it, it sends that leader its one `ResyncRequest` and follows the merge `EpochStarted` that answers it (P-RESUME-04)", async () => {
    const { world, ana, follower, returner, followerName } = await followerWithOneSummary();
    // Its leader's EpochStarted is lost, and its Heartbeats come only as the test sends them.
    world.network.drop('Ana', followerName, ['GroupSummary', 'EpochStarted', 'Heartbeat']);
    await comeBack(world, returner, ana);
    const summaries = epochOf(follower) ?? fail('expected an epoch');
    const heartbeatIn = (e: number) =>
      arrives(world, follower, ana, epoch(e), {
        t: 'Heartbeat',
        body: { leader: idOf(ana), ...lastBody(ana) },
      });
    heartbeatIn(summaries);
    ana.logic.proposeAction('one');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(world.network.openLinks(followerName)).toHaveLength(1);
    // The kept leader's answer to its one ResyncRequest, its merge EpochStarted again, passes (P-RESUME-04).
    world.network.carryAgain('Ana', followerName);
    world.network.drop('Ana', followerName, ['GroupSummary', 'Heartbeat']);
    heartbeatIn(epochOf(ana) ?? fail('expected an epoch'));
    ana.logic.proposeAction('two');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(world.network.openLinks(followerName)).toHaveLength(2);
    expect(follows(follower, ana)).toBe(true);
    expect(epochOf(follower)).toBe(epochOf(ana));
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

/**
 * The leader comes to lead an epoch that names Dan: Dan, silenced, is heard
 * only through what arrives, away so that he is not ranked, his Heartbeats
 * naming the leader he follows and saying that his page is hidden (P-ELECT-08); once the leader leads, Dan's EpochAck shows
 * a log ending at that last entry, while the leader still catches up. What
 * the leader sends meanwhile is returned.
 */
async function ackedByAwayDan(
  world: FakeWorld,
  leader: TestDevice,
  dan: TestDevice,
  follows_: TestDevice,
  last: { lastSequence: number; lastEntryEpoch: EntryEpoch },
): Promise<() => readonly Sent[]> {
  world.network.silence('Dan');
  const e = epoch(epochOf(leader) ?? fail('expected an epoch'));
  const sent = sentBy(leader);
  arrives(world, leader, dan, e, { t: 'Away', body: {} });
  for (let beat = 0; beat < 40 && !follows(leader, leader); beat++) {
    arrives(world, leader, dan, e, {
      t: 'Heartbeat',
      body: { leader: idOf(follows_), ...lastBody(dan), away: true },
    });
    await world.pass(HEARTBEAT_INTERVAL / 2);
  }
  expect(follows(leader, leader)).toBe(true);
  arrives(world, leader, dan, epoch(epochOf(leader) ?? 0), { t: 'EpochAck', body: last });
  await world.pass(HEARTBEAT_INTERVAL);
  return sent;
}

describe('SessionLogic, a kept leader that vanishes while it catches up', () => {
  it("SC-28: a device decided against its own branch, its kept leader silent before its merge `Snapshot`, drops another participant's `EpochStarted` meanwhile and, once it abandons, leads an epoch of its own above the merge's, naming itself and the members whose latest `Heartbeat` names it, itself alone if it followed another leader before the merge, whether or not it had followed the merge's `EpochStarted`", async () => {
    for (const danGetsEpoch of [true, false]) {
      const { world, ben, chloe, dan } = await keptWhileCatchingUp(danGetsEpoch);
      expect(follows(dan, ben)).toBe(danGetsEpoch);
      const leader = dan.logic.replica?.session.leader;
      // Chloe's EpochStarted naming Dan, while he awaits his merge Snapshot: dropped.
      arrives(world, dan, chloe, epoch(9), epochStarted([chloe, dan], chloe));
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
    const { world, ben, chloe, dan } = await keptWhileCatchingUp(true);
    // Ben vanishes before he caught up: Chloe leads, naming Dan, and Dan's longer log is no source of hers.
    world.network.silence('Ben');
    const longer = { lastSequence: 99, lastEntryEpoch: new EntryEpoch(epoch(2), idOf(dan)) };
    const chloes = await ackedByAwayDan(world, chloe, dan, ben, longer);
    expect(sentTo(chloes(), 'EntriesRequest')).toEqual([]);
    expect(entriesAfter(chloe, 0)).toContain('by Ana');

    // Once Ben's Heartbeat shows his last entry in the merge's epoch, Dan's acknowledgement is a source.
    const caught = await keptWhileCatchingUp(true);
    caught.world.network.carryAgain('Chloe', 'Ben');
    await caught.world.pass(2 * HEARTBEAT_INTERVAL);
    expect(caught.ben.logic.replica?.session.last.entryEpoch.epoch.number).toBe(3);
    caught.world.network.silence('Ben');
    const requests = await ackedByAwayDan(caught.world, caught.chloe, caught.dan, caught.ben, {
      lastSequence: 99,
      lastEntryEpoch: new EntryEpoch(epoch(3), idOf(caught.ben)),
    });
    expect(sentTo(requests(), 'EntriesRequest')).toContain(encodedId(caught.dan));
  });

  it("SC-28: a follower of the kept group whose later merge is decided against its own branch takes, once it has adopted that merge's `Snapshot`, a source among the members that the first merge excluded, though no `Heartbeat` of its former leader shows the first merge caught up (P-CATCH-03)", async () => {
    const { world, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction('by Ben');
    await world.settle();
    // First meeting: Ben decides for Ana's branch, which excludes Chloe and Dan as his sources; Ana never gets the summaries.
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    for (const from of ['Chloe', 'Dan', 'Ben']) world.network.drop(from, 'Ana', ['GroupSummary']);
    await world.pass(2 * HEARTBEAT_INTERVAL);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(16_000);
    dan.logic.proposeAction('by Dan, later');
    await world.settle();
    // Second meeting, Chloe's branch kept: Ben adopts her merge Snapshot, Ana's Heartbeats never reaching him.
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    world.network.drop('Ana', 'Ben', ['Heartbeat']);
    await world.pass(4 * HEARTBEAT_INTERVAL);
    expect(follows(ben, chloe)).toBe(true);
    // Ana and Chloe gone; Dan's acknowledgement shows a longer log: Ben asks him for it.
    for (const name of ['Ana', 'Chloe']) world.network.silence(name);
    const e = epoch(epochOf(ben) ?? fail('expected an epoch'));
    const bens = await ackedByAwayDan(world, ben, dan, chloe, {
      lastSequence: 99,
      lastEntryEpoch: new EntryEpoch(e, idOf(chloe)),
    });
    expect(sentTo(bens(), 'EntriesRequest')).toEqual([encodedId(dan)]);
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
    expect(ownEpochStarted(dans(), dan)).toEqual([]);
    // Chloe names the member whose Heartbeat names it.
    const [started] = ownEpochStarted(chloes(), chloe);
    expect(started?.body['members']).toEqual([chloe, dan].map(encodedId));
    expect(follows(dan, chloe)).toBe(true);
    expect(epochOf(dan)).toBe(epochOf(chloe));
    expect(epochOf(dan)).toBeGreaterThan(3);
    expect(follows(ana, ana)).toBe(true);

    // Its own leader's EpochStarted, before its own abandon: it abandons the merge at it and follows it.
    const again = await danNeverFollowsTheMerge();
    const started9 = epochStarted([again.chloe, again.dan], again.chloe);
    arrives(again.world, again.dan, again.chloe, epoch(9), started9);
    expect(follows(again.dan, again.chloe)).toBe(true);
    expect(epochOf(again.dan)).toBe(9);
    // The merge abandoned, the kept leader's silence starts nothing on it.
    const later = sentBy(again.dan);
    again.world.network.silence('Ana');
    await again.world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ownEpochStarted(later(), again.dan)).toEqual([]);
  });
});

/** The EpochStarted messages that the device itself sent among these. */
const ownEpochStarted = (sent: readonly Sent[], device: TestDevice) =>
  sent.filter(({ t, from }) => t === 'EpochStarted' && from === encodedId(device));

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

describe('SessionLogic, an undecided merge', () => {
  it("SC-28: a leader's undecided merge lasts only on evidence of its partner: with its starting summary lost (`drop`), it drops the merge `SILENCE_TIMEOUT` after that summary and sends a new one once the partner names no other partner; a partner whose `Heartbeat` names it in `merging` keeps it, then frees it `SILENCE_TIMEOUT` after that last evidence, while another leader's `Heartbeat` and a participant's presence do not keep the merge", async () => {
    const { world, ana, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    await danSilent(world);
    const anas = sentBy(ana);
    const shown = () => mergingOf(anas()).at(-1);
    const fromDan = (message: Message) => arrives(world, ana, dan, epoch(2), message);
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
    arrives(world, ana, chloe, epoch(3), leading(chloe));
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
    arrives(world, ana, dan, epoch(2), linksOf([ana, ben]));
    const anas = sentBy(ana);
    const shown = () => mergingOf(anas()).at(-1);
    // Dan leads and names Ana in merging, then follows Chloe: his last evidence frees Ana later.
    arrives(world, ana, dan, epoch(2), leading(dan));
    arrives(world, ana, dan, epoch(2), leading(dan, ana));
    await world.pass(1000);
    arrives(world, ana, dan, epoch(3), {
      t: 'Heartbeat',
      body: { leader: idOf(chloe), ...lastBody(dan) },
    });
    await world.pass(SILENCE_TIMEOUT - 1000 - 100);
    expect(shown()).toBe(encodedId(dan));
    await world.pass(100 + HEARTBEAT_INTERVAL);
    expect(shown()).toBeNull();

    // SC-24: Ana alone; Ben leads Chloe, then goes silent while Chloe, still following him, reads Ana's code.
    const other = await sessionWith(3);
    await cutOff(other.world, other.ana);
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
    arrives(world, ben, dan, epoch(2), linksOf([ana, ben]));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t }) => t === 'GroupSeen');
    arrives(world, ben, dan, epoch(2), leading(dan));
    expect(seen()).toHaveLength(1);
    // A summary of Ana's naming Dan starts Ben's part; Ana's next Heartbeat names no partner and ends it.
    const own = ana.logic.replica?.session.summary([idOf(ana), idOf(ben)], idOf(dan));
    arrives(world, ben, ana, epoch(1), {
      t: 'GroupSummary',
      body: own ?? fail('expected a replica'),
    });
    arrives(world, ben, dan, epoch(2), leading(dan));
    await world.pass(HEARTBEAT_INTERVAL + 100);
    expect(seen()).toHaveLength(2);
  });

  it("SC-28: a follower's merge started by its leader's summary, with no `Heartbeat` of its leader naming no partner, ends undecided `SILENCE_TIMEOUT` after that summary without the partner's, after which it sends `GroupSeen` again; a later summary of the same leader, with other `members`, replaces the earlier, and the follower decides on it as its leader does", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    world.network.silence('Chloe');
    ana.logic.proposeAction('by Ana');
    await danSilent(world);
    // Dan's links, told again, name Ana and Ben: neither passes anything of Dan's on to the other.
    for (const device of [ana, ben]) arrives(world, device, dan, epoch(2), linksOf([ana, ben]));
    // Ana merges with Dan, his Heartbeat naming her every two seconds; her own summaries never reach Ben.
    world.network.drop('Ana', 'Ben', ['GroupSummary']);
    arrives(world, ana, dan, epoch(2), leading(dan));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t, from }) => t === 'GroupSeen' && from === encodedId(ben));
    const summaryOf = (members: readonly TestDevice[]): Message => ({
      t: 'GroupSummary',
      body: ana.logic.replica?.session.summary(members.map(idOf), idOf(dan)) ?? fail('replica'),
    });
    arrives(world, ben, ana, epoch(1), summaryOf([ana, ben]));
    for (let at = 0; at < 3; at += 1) {
      arrives(world, ana, dan, epoch(2), leading(dan, ana));
      arrives(world, ben, dan, epoch(2), leading(dan));
      await world.pass(2 * HEARTBEAT_INTERVAL);
    }
    // No GroupSeen during its part; one once its part ended, Dan's group still heard.
    expect(seen()).toHaveLength(1);

    // A later summary of Ana's, listing Ben too, replaces the one that lists Ana alone: Ana's branch is kept.
    arrives(world, ben, ana, epoch(1), summaryOf([ana]));
    arrives(world, ben, ana, epoch(1), summaryOf([ana, ben]));
    arrives(world, ben, dan, epoch(2), dansSummary(ana, dan, epoch(2), [dan, chloe], ana));
    ana.logic.proposeAction('after');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(entriesAfter(ben, 1)).toContain('after');
  });

  it("SC-24: a participant that still follows its leader reads a code while another participant is disconnected: its `JoinRequest`'s `group`, its view of its leader's group, lists that leader among its `members`, names it in its epoch and passes validation; the leader answers with its own `GroupSummary` alone, numbers nothing, refuses no later returner with `busy`, and the participant ends its merge at that summary, `JOIN_RETRY` stopped and no message shown", async () => {
    const { world, ana, ben, chloe } = await sessionWith(3);
    await cutOff(world, chloe);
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

// Proposed tests of the review platform-06-kept-follower-fix, once appended to session/leadership.test.ts.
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
    arrives(world, ben, ana, epoch(newer), {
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
    arrives(world, ben, dan, e, epochStarted([dan, ben], ana));
    expect(follows(ben, dan)).toBe(true);
    arrives(world, ben, dan, e, {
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

/**
 * Ana alone, Ben alone, Chloe leading Dan, Dan with an action of his own;
 * then Dan decides on the outsider's summary naming Chloe, its group Ana,
 * Ben, the outsider and, in both summaries, Dan, with Chloe's naming the
 * outsider: the outsider's branch is kept, which Dan awaits a merge
 * `Snapshot` of, or, in both summaries, follows as of the kept group. The
 * outsider's `Heartbeat` naming `leader` in epoch number `n` reaches Dan
 * with `beat`; `heard` sends one in the summaries' epoch, which shows no
 * decision, each `HEARTBEAT_INTERVAL` for that long, so that the outsider
 * never falls silent.
 */
/** Ana, Ben, and Chloe with Dan split apart; Dan, Chloe's follower, numbers an action: their epoch. */
async function danWithChloeAlone() {
  const devices = await sessionWith(4);
  const { world, ben, chloe, dan } = devices;
  split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
  split(world, ['Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  expect([follows(dan, chloe), follows(ben, ben)]).toEqual([true, true]);
  dan.logic.proposeAction('by Dan');
  await world.settle();
  return { ...devices, e: epoch(epochOf(dan) ?? fail('expected an epoch')) };
}

async function danDecidedForTheOutsider(inBoth: boolean, outsiderAbove = 0) {
  const devices = await danWithChloeAlone();
  const { world, ana, ben, chloe, dan, e } = devices;
  const members = inBoth ? [ana, ben, dan] : [ana, ben];
  const theirs = epoch(e.number + outsiderAbove);
  arrives(world, dan, outsider, theirs, outsidersSummary(ana, outsider, theirs, members, chloe));
  const own = chloe.logic.replica?.session ?? fail('expected a replica');
  const chloes = own.summary([idOf(chloe), idOf(dan)], outsider);
  arrives(world, dan, chloe, e, { t: 'GroupSummary', body: chloes });
  // Chloe reaches the outsider: Dan's ResyncRequest has a route to it.
  arrives(world, dan, chloe, e, { t: 'LinkState', body: { links: [idOf(dan), outsider] } });
  arrives(world, dan, outsider, e, { t: 'LinkState', body: { links: [idOf(chloe)] } });
  let current = e.number;
  const beat = (leader: ParticipantId, n: number) => {
    if (leader.equals(outsider)) current = n;
    arrives(world, dan, outsider, epoch(n), {
      t: 'Heartbeat',
      body: { leader, ...lastBody(ana) },
    });
  };
  const heard = async (span: number) => {
    for (let waited = 0; waited < span; waited += HEARTBEAT_INTERVAL) {
      beat(outsider, current);
      await world.pass(Math.min(HEARTBEAT_INTERVAL, span - waited));
    }
  };
  return { ...devices, e, beat, heard };
}

/** The outsider's `EpochStarted` of the merge naming these members and itself, its log as Ana's. */
const mergeStarted = (members: readonly TestDevice[], ana: TestDevice): Message => ({
  t: 'EpochStarted',
  body: {
    members: [...members.map(idOf), outsider],
    refused: [],
    ...lastBody(ana),
  },
});

describe('SessionLogic, a kept leader that follows another leader or shows no decision', () => {
  it.each<[string, string, string, boolean]>([
    [
      'decided against its own branch',
      'names another leader in the epoch of its summary',
      'abandons the merge',
      false,
    ],
    [
      'decided against its own branch',
      "names another leader in an epoch above its summary's",
      'abandons the merge',
      false,
    ],
    [
      'decided against its own branch',
      'names another leader in an older epoch, late by another route',
      'keeps the merge',
      false,
    ],
    ['decided against its own branch', 'names itself', 'keeps the merge', false],
    [
      'in both summaries',
      'names another leader in the epoch of its summary',
      'abandons the merge',
      true,
    ],
    [
      'in both summaries',
      "names another leader in an epoch above its summary's",
      'abandons the merge',
      true,
    ],
    [
      'in both summaries',
      'names another leader in an older epoch, late by another route',
      'keeps the merge',
      true,
    ],
    ['in both summaries', 'names itself', 'keeps the merge', true],
  ])(
    "SC-28: a device %s, its merge's outcome not reached, still following and hearing its own leader, abandons the merge as at its kept leader's silence, told `notLinkedAgain` and still following its own leader in its epoch, when a `Heartbeat` of its kept leader names another leader in an epoch not below its summary's; the kept leader's `Heartbeat` %s: it %s (P-VANISH-10, L5)",
    async (_device, heartbeat, outcome, inBoth) => {
      const { world, ana, chloe, dan, e, beat } = await danDecidedForTheOutsider(inBoth);
      const n = heartbeat.includes('older')
        ? e.number - 1
        : e.number + (heartbeat.includes('above') ? 1 : 0);
      beat(heartbeat === 'names itself' ? outsider : idOf(ana), n);
      await world.settle();
      expect(codesOf(dan).includes('notLinkedAgain')).toBe(outcome === 'abandons the merge');
      expect([follows(dan, chloe), epochOf(dan)]).toEqual([true, e.number]);
    },
  );

  it("SC-28: a device decided against its own branch that followed its kept leader's `EpochStarted` of the merge, its `Snapshot` lost, abandons the merge at that leader's `Heartbeat` naming another leader and leads an epoch of its own above the merge's, not following the kept leader any more (P-VANISH-10, P-VANISH-01, P-VANISH-06)", async () => {
    const { world, ana, ben, chloe, dan, e, beat } = await danDecidedForTheOutsider(false);
    arrives(world, dan, outsider, epoch(e.number + 1), mergeStarted([ana, ben, chloe, dan], ana));
    expect(follows(dan, chloe)).toBe(false);
    beat(idOf(ana), e.number + 1);
    await world.settle();
    expect(codesOf(dan)).toContain('notLinkedAgain');
    // It led an epoch of its own, and its group may meet Chloe's again at once (P-VANISH-06).
    expect(dan.logic.replica?.session.leader.equals(outsider)).toBe(false);
    expect(epochOf(dan)).toBeGreaterThanOrEqual(e.number + 2);
  });

  it("SC-28: a device decided against its own branch whose own leader fell silent abandons the merge at its kept leader's `Heartbeat` naming another leader and leads an epoch of its own above the merge's (P-VANISH-10, P-VANISH-03)", async () => {
    const { world, ana, dan, e, beat, heard } = await danDecidedForTheOutsider(false);
    world.network.silence('Chloe');
    await heard(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(codesOf(dan)).not.toContain('notLinkedAgain');
    beat(idOf(ana), e.number);
    await world.settle();
    expect(codesOf(dan)).toContain('notLinkedAgain');
    expect(follows(dan, dan)).toBe(true);
    expect(epochOf(dan)).toBeGreaterThanOrEqual(e.number + 2);
  });

  it("SC-28: a device decided against its own branch, the two summaries in different epochs, whose kept leader's `EpochStarted` that it followed is not above both, nor any `Heartbeat` of it, shows no decision: no `ResyncRequest` at `JOIN_RETRY`, the merge abandoned `HEARTBEAT_INTERVAL` later (P-VANISH-11)", async () => {
    const { world, ana, ben, chloe, dan, e, heard } = await danDecidedForTheOutsider(false, 1);
    const dans = sentBy(dan);
    arrives(world, dan, outsider, epoch(e.number + 1), mergeStarted([ana, ben, chloe, dan], ana));
    expect(follows(dan, chloe)).toBe(false);
    await heard(JOIN_RETRY);
    expect(typesOf(dans())).not.toContain('ResyncRequest');
    await heard(HEARTBEAT_INTERVAL);
    expect(codesOf(dan)).toContain('notLinkedAgain');
  });

  it('SC-28: a device decided against its own branch that hears its kept leader with no `Heartbeat` of it shows no decision: no `ResyncRequest` at `JOIN_RETRY`, the merge abandoned `HEARTBEAT_INTERVAL` later (P-VANISH-11)', async () => {
    const { world, chloe, dan, e } = await danDecidedForTheOutsider(false);
    const dans = sentBy(dan);
    const linkState = () =>
      arrives(world, dan, outsider, e, { t: 'LinkState', body: { links: [idOf(chloe)] } });
    for (let waited = 0; waited < JOIN_RETRY; waited += HEARTBEAT_INTERVAL) {
      linkState();
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(typesOf(dans())).not.toContain('ResyncRequest');
    linkState();
    await world.pass(HEARTBEAT_INTERVAL);
    expect(codesOf(dan)).toContain('notLinkedAgain');
  });

  it.each<[string, boolean]>([
    ['decided against its own branch', false],
    ['in both summaries', true],
  ])(
    "SC-28: a device %s whose kept leader shows no decision, its latest `Heartbeat` still in an epoch not above both summaries', sends no `ResyncRequest` at `JOIN_RETRY` after the decision and abandons the merge, told `notLinkedAgain`, `HEARTBEAT_INTERVAL` later, not before (P-VANISH-11)",
    async (_device, inBoth) => {
      const { dan, heard } = await danDecidedForTheOutsider(inBoth);
      const dans = sentBy(dan);
      await heard(JOIN_RETRY);
      expect(typesOf(dans())).not.toContain('ResyncRequest');
      await heard(HEARTBEAT_INTERVAL - 1);
      expect(codesOf(dan)).not.toContain('notLinkedAgain');
      await heard(1);
      expect(codesOf(dan)).toContain('notLinkedAgain');
      expect(typesOf(dans())).not.toContain('ResyncRequest');
    },
  );

  it.each<[string, string, boolean, number]>([
    [
      'decided against its own branch',
      'before `JOIN_RETRY`',
      false,
      JOIN_RETRY - HEARTBEAT_INTERVAL,
    ],
    [
      'decided against its own branch',
      'between `JOIN_RETRY` and the abandon',
      false,
      JOIN_RETRY + HEARTBEAT_INTERVAL / 2,
    ],
    [
      'decided against its own branch',
      "at the abandon's own instant",
      false,
      JOIN_RETRY + HEARTBEAT_INTERVAL,
    ],
    ['in both summaries', 'before `JOIN_RETRY`', true, JOIN_RETRY - HEARTBEAT_INTERVAL],
    [
      'in both summaries',
      'between `JOIN_RETRY` and the abandon',
      true,
      JOIN_RETRY + HEARTBEAT_INTERVAL / 2,
    ],
    ['in both summaries', "at the abandon's own instant", true, JOIN_RETRY + HEARTBEAT_INTERVAL],
  ])(
    "SC-28: a device %s whose kept leader's `Heartbeat` in an epoch above both summaries' arrives %s does not abandon the merge, and sends `ResyncRequest` to it at `JOIN_RETRY` after the decision when that `Heartbeat` came by then, otherwise `HEARTBEAT_INTERVAL` later (P-VANISH-11)",
    async (_device, _when, inBoth, at) => {
      const { world, dan, e, beat, heard } = await danDecidedForTheOutsider(inBoth);
      const dans = sentBy(dan);
      // Scheduled before the device's own timer at that instant, it is heard first.
      world.clock.setTimer(at, () => beat(outsider, e.number + 1));
      await heard(JOIN_RETRY);
      const atJoinRetry = typesOf(dans()).filter((t) => t === 'ResyncRequest').length;
      await world.pass(HEARTBEAT_INTERVAL);
      expect(codesOf(dan)).not.toContain('notLinkedAgain');
      expect([atJoinRetry, typesOf(dans()).filter((t) => t === 'ResyncRequest').length]).toEqual(
        at < JOIN_RETRY ? [1, 1] : [0, 1],
      );
    },
  );

  it.each([
    ['decided against its own branch', 'names it', false],
    ['in both summaries', 'names it', true],
    ['decided against its own branch', 'names no partner', false],
    ['decided against its own branch', 'names another partner', false],
    ['decided against its own branch', "names this merge's other leader", false],
  ] as const)(
    "SC-28: a device %s whose kept leader's `Heartbeat`, above both summaries' epochs, every second, %s in `merging`: at `JOIN_RETRY` it sends its `ResyncRequest`, and at the next `JOIN_RETRY` it abandons the merge, told `notLinkedAgain`, only when that `Heartbeat` names it, else it sends its `ResyncRequest` again (P-VANISH-12)",
    async (_device, merging, inBoth) => {
      const { world, ana, ben, chloe, dan, e } = await danDecidedForTheOutsider(inBoth);
      const dans = sentBy(dan);
      const partner = {
        'names it': idOf(dan),
        'names no partner': undefined,
        'names another partner': idOf(ben),
        "names this merge's other leader": idOf(chloe),
      }[merging];
      const body = {
        leader: outsider,
        ...lastBody(ana),
        ...(partner === undefined ? {} : { merging: partner }),
      };
      for (let waited = 0; waited < JOIN_RETRY; waited += HEARTBEAT_INTERVAL) {
        arrives(world, dan, outsider, epoch(e.number + 1), { t: 'Heartbeat', body });
        await world.pass(HEARTBEAT_INTERVAL);
      }
      expect(typesOf(dans()).filter((t) => t === 'ResyncRequest')).toHaveLength(1);
      expect(codesOf(dan)).not.toContain('notLinkedAgain');
      for (let waited = 0; waited < JOIN_RETRY; waited += HEARTBEAT_INTERVAL) {
        arrives(world, dan, outsider, epoch(e.number + 1), { t: 'Heartbeat', body });
        await world.pass(HEARTBEAT_INTERVAL);
      }
      const named = merging === 'names it';
      expect(codesOf(dan).includes('notLinkedAgain')).toBe(named);
      expect(typesOf(dans()).filter((t) => t === 'ResyncRequest')).toHaveLength(named ? 1 : 2);
    },
  );

  it("SC-28: a device decided against its own branch whose kept leader showed its decision by `JOIN_RETRY` checks no more: a later `Heartbeat` of it in the summaries' epoch, late by another route, makes it abandon nothing at the next `ResyncRequest` (P-VANISH-11)", async () => {
    const { dan, e, beat, heard } = await danDecidedForTheOutsider(false);
    const dans = sentBy(dan);
    beat(outsider, e.number + 1);
    await heard(JOIN_RETRY);
    beat(outsider, e.number);
    await heard(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(codesOf(dan)).not.toContain('notLinkedAgain');
    expect(typesOf(dans()).filter((t) => t === 'ResyncRequest')).toHaveLength(2);
  });

  it("SC-28: a device decided against its own branch that followed its kept leader's `EpochStarted` of the merge by `JOIN_RETRY`, its `Snapshot` lost and no `Heartbeat` above both summaries' heard, sends `ResyncRequest` at `JOIN_RETRY` and does not abandon (P-VANISH-11)", async () => {
    const { world, ana, ben, chloe, dan, e, heard } = await danDecidedForTheOutsider(false);
    const dans = sentBy(dan);
    arrives(world, dan, outsider, epoch(e.number + 1), mergeStarted([ana, ben, chloe, dan], ana));
    expect(follows(dan, chloe)).toBe(false);
    await heard(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(typesOf(dans())).toContain('ResyncRequest');
    expect(codesOf(dan)).not.toContain('notLinkedAgain');
  });

  it.each<[string, boolean]>([
    ['its `Heartbeat` naming another leader', true],
    ['no decision shown `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after its decision', false],
  ])(
    "SC-28: a leader decided against its own branch abandons the merge at %s as at its kept leader's silence: told `notLinkedAgain`, it leads an epoch of its own at least two above the higher epoch of the two summaries (P-VANISH-10, P-VANISH-11, P-VANISH-01)",
    async (_end, gone) => {
      const { world, ana, ben, chloe, dan } = await sessionWith(4);
      split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
      split(world, ['Ben'], ['Chloe', 'Dan']);
      split(world, ['Chloe'], ['Dan']);
      await world.pass(10_000);
      expect(follows(dan, dan)).toBe(true);
      const e = epoch(epochOf(dan) ?? fail('expected an epoch'));
      const toDan = (from: TestDevice | ParticipantId, message: Message, n = e.number) =>
        arrives(world, dan, from, epoch(n), message);
      // Chloe, heard, names the outsider her leader: Dan takes its summary (P-PAIR-12).
      toDan(chloe, { t: 'Heartbeat', body: { leader: outsider, ...lastBody(chloe) } });
      toDan(chloe, { t: 'LinkState', body: { links: [idOf(dan), outsider] } });
      toDan(outsider, { t: 'LinkState', body: { links: [idOf(chloe)] } });
      toDan(outsider, outsidersSummary(ana, outsider, e, [ana, ben, chloe], dan));
      const beat = (leader: ParticipantId) =>
        toDan(outsider, { t: 'Heartbeat', body: { leader, ...lastBody(ana) } });
      if (gone) beat(idOf(ana));
      const span = gone ? 0 : JOIN_RETRY + HEARTBEAT_INTERVAL;
      for (let waited = 0; waited < span; waited += HEARTBEAT_INTERVAL) {
        beat(outsider);
        await world.pass(HEARTBEAT_INTERVAL);
      }
      await world.settle();
      expect(codesOf(dan)).toContain('notLinkedAgain');
      expect(follows(dan, dan)).toBe(true);
      expect(epochOf(dan)).toBeGreaterThanOrEqual(e.number + 2);
    },
  );
});

/**
 * Dan, Chloe's follower, decided for Chloe's branch: the outsider, heard
 * unless told otherwise, leads Ana alone, and Dan holds its summary and
 * Chloe's (a tie on size, Chloe's branch with Dan's action kept). Without
 * `decided`, Dan holds Chloe's summary only, its part undecided.
 */
async function danDecidedForChloe({ decided = true, heard = true, outsiderAbove = 0 } = {}) {
  const devices = await danWithChloeAlone();
  const { world, ana, chloe, dan, e } = devices;
  const theirs = epoch(e.number + outsiderAbove);
  const outsiderBeat = () =>
    arrives(world, dan, outsider, theirs, {
      t: 'Heartbeat',
      body: { leader: outsider, ...lastBody(ana) },
    });
  if (heard) outsiderBeat();
  if (decided) {
    const summary = outsidersSummary(ana, outsider, theirs, [ana], chloe);
    if (heard) arrives(world, dan, outsider, theirs, summary);
    else arrives(world, dan, chloe, theirs, summary);
  }
  const own = chloe.logic.replica?.session ?? fail('expected a replica');
  arrives(world, dan, chloe, e, {
    t: 'GroupSummary',
    body: own.summary([idOf(chloe), idOf(dan)], outsider),
  });
  const dans = sentBy(dan);
  const seen = () => typesOf(dans()).filter((t) => t === 'GroupSeen').length;
  const chloesBeat = (n: number, merging?: ParticipantId) =>
    arrives(world, dan, chloe, epoch(n), {
      t: 'Heartbeat',
      body: {
        leader: idOf(chloe),
        ...lastBody(chloe),
        ...(merging === undefined ? {} : { merging }),
      },
    });
  return { ...devices, outsiderBeat, chloesBeat, seen };
}

describe("SessionLogic, a follower whose merge kept its own leader's branch, that leader's merge dropped", () => {
  it.each<
    [
      string,
      (
        | 'ends its part, sending `GroupSeen` again'
        | 'keeps its part'
        | 'ends its part as P-KEPTFOLLOWER-01 says, with no `GroupSeen`'
      ),
      'none' | 'Ben' | 'outsider',
      number,
      boolean,
    ]
  >([
    ['no partner in `merging`', 'ends its part, sending `GroupSeen` again', 'none', 0, true],
    [
      'another partner than its summary names',
      'ends its part, sending `GroupSeen` again',
      'Ben',
      0,
      true,
    ],
    ['its partner', 'keeps its part', 'outsider', 0, true],
    [
      'another partner than its summary names, on a follower whose part is undecided (P-UNDECIDED-01)',
      'keeps its part',
      'Ben',
      0,
      false,
    ],
    [
      "no partner, in an epoch above the summaries'",
      'ends its part as P-KEPTFOLLOWER-01 says, with no `GroupSeen`',
      'none',
      1,
      true,
    ],
  ])(
    "SC-28: a follower decided for its own leader's branch, whose leader's `Heartbeat` in an epoch not above the summaries' names no partner, or another, in `merging`, ends its part told nothing and sends `GroupSeen` again while the groups still meet; that `Heartbeat` naming %s: it %s (P-KEPTFOLLOWER-04, P-ORDER-51)",
    async (_names, outcome, merging, above, decided) => {
      const { world, ben, dan, e, chloesBeat, seen } = await danDecidedForChloe({ decided });
      dan.visibility.hide();
      dan.logic.inviteSomeone();
      await world.settle();
      const messages = codesOf(dan);
      const before = seen();
      chloesBeat(
        e.number + above,
        merging === 'none' ? undefined : merging === 'Ben' ? idOf(ben) : outsider,
      );
      expect(seen() - before).toBe(outcome.startsWith('ends its part, sending') ? 1 : 0);
      // Told nothing: no message, and its QR handshake screen stays, which P-KEPTFOLLOWER-01 ends.
      expect(codesOf(dan)).toEqual(messages);
      expect(dan.shown()?.screen).toBe(above > 0 ? 'session' : 'offerShown');
    },
  );

  it("SC-28: a follower decided for its own leader's branch, the other leader never heard, ends its part at its leader's `Heartbeat` naming no partner with no `GroupSeen`, the groups not meeting, nor any while its leader's `Heartbeat`s go on (P-KEPTFOLLOWER-04, P-ORDER-51)", async () => {
    const { world, e, chloesBeat, seen } = await danDecidedForChloe({ heard: false });
    for (let waited = 0; waited < 3 * SILENCE_TIMEOUT; waited += HEARTBEAT_INTERVAL) {
      chloesBeat(e.number);
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen()).toBe(0);
  });

  it("SC-28: a follower decided for its own leader's branch that ended its part at its leader's `Heartbeat` naming no partner sends `GroupSeen` again while it still hears the other leader (P-KEPTFOLLOWER-04, P-MEET-01)", async () => {
    const { world, e, chloesBeat, outsiderBeat, seen } = await danDecidedForChloe();
    for (let waited = 0; waited < 3 * SILENCE_TIMEOUT; waited += HEARTBEAT_INTERVAL) {
      outsiderBeat();
      chloesBeat(e.number);
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen()).toBeGreaterThan(2);
  });

  it("SC-28: two followers decided for their own leader's branch, whose link with each other closes, open it again by a forwarded handshake once their leader's `Heartbeat` names no partner (P-KEPTFOLLOWER-04, SC-24)", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
    await world.pass(10_000);
    const group = [ben, chloe, dan];
    const leader = group.find((d) => follows(dan, d)) ?? fail('expected a leader');
    const [one, other] = group.filter((d) => d !== leader);
    if (one === undefined || other === undefined) fail('expected two followers');
    const links = group.map((d) => world.network.openLinks(d.transport.name).length);
    for (const follower of [one, other]) {
      const e = epoch(epochOf(follower) ?? fail('expected an epoch'));
      arrives(world, follower, outsider, e, {
        t: 'Heartbeat',
        body: { leader: outsider, ...lastBody(ana) },
      });
      arrives(world, follower, outsider, e, outsidersSummary(ana, outsider, e, [ana], leader));
      const own = leader.logic.replica?.session ?? fail('expected a replica');
      arrives(world, follower, leader, e, {
        t: 'GroupSummary',
        body: own.summary(group.map(idOf), outsider),
      });
    }
    const link = world.network.linkBetween(one.transport.name, other.transport.name);
    one.transport.close(link ?? fail('expected a link'));
    await world.pass(3 * HEARTBEAT_INTERVAL);
    expect(group.map((d) => world.network.openLinks(d.transport.name).length)).toEqual(links);
  });
});

describe("SessionLogic, a follower whose merge kept its own leader's branch, that leader's merge dropped for another", () => {
  it.each<[string, 'Ben' | 'outsider' | 'nobody', number]>([
    ['the same partner', 'outsider', 0],
    ['no leader, as to all its members', 'nobody', 0],
    ["another leader, in an epoch above the summaries'", 'Ben', 1],
  ])(
    "SC-28: a follower decided for its own leader's branch keeps its part at its leader's later `GroupSummary` naming %s, and Ben's summary that follows decides nothing: still decided with the outsider, the part lasts at its leader's `Heartbeat` naming the outsider and ends at one naming Ben (P-KEPTFOLLOWER-05, P-KEPTFOLLOWER-04)",
    async (_names, to, above) => {
      const { world, ana, ben, chloe, dan, e, chloesBeat, seen } = await danDecidedForChloe();
      const dans = sentBy(dan);
      const before = seen();
      const own = chloe.logic.replica?.session ?? fail('expected a replica');
      const named = to === 'Ben' ? idOf(ben) : to === 'outsider' ? outsider : undefined;
      const theirs = epoch(e.number + above);
      const summary = { ...own.summary([idOf(chloe), idOf(dan)], named), epoch: theirs };
      arrives(world, dan, chloe, theirs, { t: 'GroupSummary', body: summary });
      arrives(world, dan, ben, e, outsidersSummary(ana, idOf(ben), e, [ana], chloe));
      chloesBeat(e.number, outsider);
      expect(seen() - before).toBe(0);
      expect(typesOf(dans())).not.toContain('ResyncRequest');
      // An undecided part would last at a Heartbeat naming another partner (P-UNDECIDED-01).
      chloesBeat(e.number, idOf(ben));
      expect(seen() - before).toBe(1);
    },
  );

  it("SC-28: a follower decided for its own leader's branch replaces its part, told nothing, by an undecided part of the new merge at its leader's later `GroupSummary` naming another leader in `to` in an epoch not above the summaries', and decides it on that leader's summary: undecided, the part lasts at its leader's `Heartbeat` naming another partner; decided, it ends at one (P-KEPTFOLLOWER-05, P-ORDER-52, P-UNDECIDED-01, P-KEPTFOLLOWER-04)", async () => {
    const { world, ana, ben, chloe, dan, e, chloesBeat, seen } = await danDecidedForChloe();
    const messages = codesOf(dan);
    const before = seen();
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, dan, ben, e, { t: 'Heartbeat', body: { leader: idOf(ben), ...lastBody(ben) } });
    arrives(world, dan, chloe, e, {
      t: 'GroupSummary',
      body: own.summary([idOf(chloe), idOf(dan)], idOf(ben)),
    });
    chloesBeat(e.number, outsider);
    expect(seen() - before).toBe(0);
    // Ben leads Ana and himself on Ana's log: Chloe's branch, with Dan's action, kept again.
    arrives(world, dan, ben, e, outsidersSummary(ana, idOf(ben), e, [ana], chloe));
    chloesBeat(e.number, idOf(ben));
    expect(seen() - before).toBe(0);
    chloesBeat(e.number, outsider);
    expect(seen() - before).toBe(1);
    expect(codesOf(dan)).toEqual(messages);
  });

  it("SC-28: a follower decided for its own leader's branch, the outsider's summary in an epoch above its leader's, whose leader's later `GroupSummary` names another leader in an epoch above its own but not above the outsider's, ends its part and applies the rule of a leader that resumed: one `ResyncRequest` to its leader (P-KEPTFOLLOWER-05, P-RESUME-04)", async () => {
    const { world, ben, chloe, dan, e } = await danDecidedForChloe({ outsiderAbove: 1 });
    const dans = sentBy(dan);
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    const theirs = epoch(e.number + 1);
    const summary = { ...own.summary([idOf(chloe), idOf(dan)], idOf(ben)), epoch: theirs };
    arrives(world, dan, chloe, theirs, { t: 'GroupSummary', body: summary });
    expect(sentTo(dans(), 'ResyncRequest')).toEqual([encodedId(chloe)]);
  });
});

describe('SessionLogic, a returner whose QR handshake asks for its summary during another merge', () => {
  it("SC-24, SC-28: Dan, Chloe's follower, whose part of Chloe's merge with the outsider is decided for Chloe's branch, reads Chloe's code: his return replaces that part, his `JoinRequest` goes at once with his view of Chloe's group, and Chloe's answer ends his handshake's screens (P-SUMMARY-15, P-SUMMARY-05)", async () => {
    const { world, chloe, dan } = await danDecidedForChloe();
    const dans = sentBy(dan);
    const requests = () =>
      dans().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(dan));
    await comeBack(world, dan, chloe);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]?.body['group']).toMatchObject({ leader: encodedId(chloe) });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(dan.shown()?.screen).toBe('session');
    expect(follows(dan, chloe)).toBe(true);
  });

  it("SC-24, SC-28: Dan, Chloe's follower, whose part of Chloe's merge with the outsider is not decided yet, reads Chloe's code: his return replaces that part, his `JoinRequest` goes at once with his view of Chloe's group, and Chloe's answer, her summary with no `to`, ends it with his handshake's screens (P-SUMMARY-15, P-SUMMARY-05)", async () => {
    const { world, chloe, dan, e } = await danWithChloeAlone();
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, dan, chloe, e, {
      t: 'GroupSummary',
      body: own.summary([idOf(chloe), idOf(dan)], outsider),
    });
    const dans = sentBy(dan);
    const requests = () =>
      dans().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(dan));
    await comeBack(world, dan, chloe);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]?.body['group']).toMatchObject({ leader: encodedId(chloe) });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(dan.shown()?.screen).toBe('session');
    expect(follows(dan, chloe)).toBe(true);
  });

  it("SC-24, SC-28: Chloe, whose merge with Ben is not decided yet, reads the code of Dan, her follower: her return replaces that merge, her `JoinRequest` goes at once, not refused for a merge of her own, and Dan's answer ends it with the handshake's screens (P-SUMMARY-15, P-SUMMARY-14)", async () => {
    const { world, ben, chloe, dan, e } = await danWithChloeAlone();
    expect(idOf(chloe).compare(idOf(ben))).toBeLessThan(0);
    // Chloe, with the smaller identifier, starts the merge on Ben's Heartbeat (P-PAIR-11); his summary never comes.
    const chloes = sentBy(chloe);
    arrives(world, chloe, ben, e, leading(ben));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(mergingOf(chloes()).at(-1)).toBe(encodedId(ben));
    const requests = () =>
      chloes().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(chloe));
    await comeBack(world, chloe, dan);
    expect(requests()).toHaveLength(1);
    await world.pass(HEARTBEAT_INTERVAL);
    expect([chloe.shown()?.screen, dan.shown()?.screen]).toEqual(['session', 'session']);
  });

  it("SC-24, SC-28: Dan, Chloe's follower, starts reading her code; his part of Chloe's merge with the outsider is then decided against his branch: once Chloe reads his answer, his `JoinRequest` waits, his part kept, until the outsider's merge `Snapshot`, which he adopts; then his `JoinRequest` goes at `JOIN_RETRY` with his group as it stands (P-SUMMARY-16)", async () => {
    const { world, ana, ben, chloe, dan, e } = await danWithChloeAlone();
    chloe.logic.inviteSomeone();
    await world.settle();
    dan.logic.readACode();
    await world.settle();
    await read(world, dan, codeOf(chloe));
    arrives(world, dan, outsider, e, outsidersSummary(ana, outsider, e, [ana, ben], chloe));
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, dan, chloe, e, {
      t: 'GroupSummary',
      body: own.summary([idOf(chloe), idOf(dan)], outsider),
    });
    const dans = sentBy(dan);
    const requests = () =>
      dans().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(dan));
    chloe.logic.readACode();
    await read(world, chloe, codeOf(dan));
    expect(dan.shown()?.screen).toBe('linking');
    // Before any abandon: the first would be at the outsider's silence, SILENCE_TIMEOUT after the decision.
    await world.pass(HEARTBEAT_INTERVAL);
    expect(requests()).toEqual([]);
    expect(follows(dan, chloe)).toBe(true);
    arrives(world, dan, outsider, epoch(e.number + 1), outsidersSnapshot(ana, outsider, e));
    await world.settle();
    expect(codesOf(dan)).toContain('actionsDiscarded');
    expect(dan.logic.replica?.session.leader.equals(outsider)).toBe(true);
    await world.pass(JOIN_RETRY);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]?.body['group']).toMatchObject({ leader: toBase64Url(outsider.bytes) });
  });

  it("SC-24, SC-28: as above, but the outsider falls silent before its merge `Snapshot`: Dan abandons the merge at its silence, told `notLinkedAgain`, his handshake's screens kept, and his `JoinRequest` goes at the next `JOIN_RETRY`, whose answer ends his handshake's screens (P-SUMMARY-16, P-VANISH-01)", async () => {
    const { world, ana, ben, chloe, dan, e } = await danWithChloeAlone();
    chloe.logic.inviteSomeone();
    await world.settle();
    dan.logic.readACode();
    await world.settle();
    await read(world, dan, codeOf(chloe));
    arrives(world, dan, outsider, e, outsidersSummary(ana, outsider, e, [ana, ben], chloe));
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, dan, chloe, e, {
      t: 'GroupSummary',
      body: own.summary([idOf(chloe), idOf(dan)], outsider),
    });
    const dans = sentBy(dan);
    const requests = () =>
      dans().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(dan));
    chloe.logic.readACode();
    await read(world, chloe, codeOf(dan));
    for (let waited = 0; !codesOf(dan).includes('notLinkedAgain'); waited += 100) {
      expect(waited).toBeLessThan(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
      await world.pass(100);
    }
    expect(dan.shown()?.screen).toBe('linking');
    expect(requests()).toEqual([]);
    await world.pass(JOIN_RETRY);
    expect(requests()).toHaveLength(1);
    expect(dan.shown()?.screen).toBe('session');
  });

  it("SC-24, SC-28: Dan, Chloe's follower, starts reading her code; then he is in both summaries of Chloe's merge with the outsider, whose branch is kept: once Chloe reads his answer, his `JoinRequest` waits, his merge kept, until the outsider's `EpochStarted` naming him, which he follows; then his `JoinRequest` goes at `JOIN_RETRY` with his group as it stands (P-SUMMARY-16, P-BOTH-02)", async () => {
    const { world, ana, ben, chloe, dan, e } = await danWithChloeAlone();
    chloe.logic.inviteSomeone();
    await world.settle();
    dan.logic.readACode();
    await world.settle();
    await read(world, dan, codeOf(chloe));
    arrives(world, dan, outsider, e, outsidersSummary(ana, outsider, e, [ana, ben, dan], chloe));
    const own = chloe.logic.replica?.session ?? fail('expected a replica');
    arrives(world, dan, chloe, e, {
      t: 'GroupSummary',
      body: own.summary([idOf(chloe), idOf(dan)], outsider),
    });
    const dans = sentBy(dan);
    const requests = () =>
      dans().filter(({ t, from }) => t === 'JoinRequest' && from === encodedId(dan));
    chloe.logic.readACode();
    await read(world, chloe, codeOf(dan));
    expect(dan.shown()?.screen).toBe('linking');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(requests()).toEqual([]);
    arrives(world, dan, outsider, epoch(e.number + 1), mergeStarted([ana, ben, dan], ana));
    await world.settle();
    expect(dan.logic.replica?.session.leader.equals(outsider)).toBe(true);
    await world.pass(JOIN_RETRY);
    expect(requests()).toHaveLength(1);
    expect(requests()[0]?.body['group']).toMatchObject({ leader: toBase64Url(outsider.bytes) });
  });
});

describe('SessionLogic, a summary of a leader whose merge it kept on another summary of that epoch', () => {
  it.each([
    ["Dan's, of the same epoch, listing another member too", false, 0, true, false, false],
    ["Dan's, of the same epoch, listing the same members", true, 0, false, false, false],
    ["Dan's, of a later epoch, listing another member too", true, 1, true, false, false],
    ["Ana's, of the same epoch, listing another member too", true, 0, true, true, false],
    [
      "Dan's, of the same epoch, listing another member too, after his `Heartbeat` naming himself in that epoch",
      true,
      0,
      true,
      false,
      true,
    ],
  ] as const)(
    "SC-28: Chloe, which kept a merge with Dan's summary listing Dan alone, gets a summary naming her, %s: she starts a merge on it: %s (P-PAIR-13)",
    async (_summary, starts, later, withBen, fromAna, stillLeading) => {
      const { world, ana, ben, chloe, dan } = await sessionWith(4);
      split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
      split(world, ['Chloe'], ['Dan']);
      await world.pass(10_000);
      expect([follows(chloe, chloe), follows(dan, dan)]).toEqual([true, true]);
      const e = epoch(epochOf(dan) ?? fail('expected an epoch'));
      const dans = dan.logic.replica?.session ?? fail('expected a replica');
      const anas = ana.logic.replica?.session ?? fail('expected a replica');
      const summary = (members: readonly TestDevice[], at: number, of = dans) => ({
        ...of.summary(members.map(idOf), idOf(chloe)),
        epoch: epoch(at),
      });
      const first = sentBy(chloe);
      arrives(world, chloe, dan, e, { t: 'GroupSummary', body: summary([dan], e.number) });
      await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
      // Chloe's identifier is the smaller: she kept her branch and numbered Dan in.
      expect([epochOf(chloe), typesOf(first())]).toEqual([
        e.number + 1,
        expect.arrayContaining(['EpochStarted', 'Entry']),
      ]);
      const kept = epochOf(chloe);
      if (stillLeading) arrives(world, chloe, dan, e, leading(dan));
      const chloes = sentBy(chloe);
      const n = e.number + later;
      const [sender, members] = fromAna ? [ana, [ana, ben]] : [dan, withBen ? [dan, ben] : [dan]];
      const body = summary(members, n, fromAna ? anas : dans);
      arrives(world, chloe, sender, epoch(n), { t: 'GroupSummary', body });
      const named = chloes().filter(
        ({ t, body: sent }) => t === 'GroupSummary' && sent['to'] === encodedId(sender),
      );
      // Starting no merge, she keeps her epoch.
      expect([named.length > 0, starts || epochOf(chloe) === kept]).toEqual([starts, true]);
    },
  );
});
