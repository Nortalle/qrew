import { describe, expect, it } from 'vitest';
import { ParticipantId } from '../../domain/participant-id.ts';
import { toBase64Url } from '../../protocol/base64url.ts';
import type { Message } from '../../protocol/messages.ts';
import { ELECTION_WAIT, HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../../protocol/constants.ts';
import type { TestDevice } from '../../testing/test-device.ts';
import {
  arrives,
  dansSummary,
  encodedId,
  epochStarted,
  following,
  outsidersSnapshot,
  outsider,
  outsidersSummary,
  lastBody,
  leading,
  linksOf,
  mergingOf,
  newId,
  sentBy,
  sentTo,
  typesOf,
} from '../../testing/envelopes.ts';
import {
  entriesAfter,
  epoch,
  epochOf,
  fail,
  codes,
  follows,
  idOf,
} from '../../testing/session-queries.ts';
import { carryAgain, danSilent, sessionWith, split } from '../../testing/scenarios.ts';

describe('SessionLogic, two groups that meet', () => {
  it("SC-28: an `EpochStarted` with the epoch number of the leader followed, from another leader, named or not, makes two groups meet, so that a follower that it did not name goes through the merge with its own leader (slice 4's implementation review, F12)", async () => {
    for (const named of [false, true]) {
      const { world, ana, ben, dan } = await sessionWith(4);
      await danSilent(world);
      const bens = sentBy(ben);
      const members = named ? [dan, ben] : [dan];
      arrives(world, ben, dan, epoch(1), epochStarted(members, ana));
      expect(follows(ben, ana)).toBe(true);
      const seen = bens().filter(({ t }) => t === 'GroupSeen');
      expect(seen.map(({ to, body }) => [to, body])).toEqual([
        [encodedId(ana), { leader: encodedId(dan), epoch: 1 }],
      ]);
      // Dan's summary names Ana: Ana's group, the larger, is kept, and Ben follows Ana's new epoch.
      const summary = dansSummary(ana, dan, epoch(1), [dan], ana);
      arrives(world, ana, dan, epoch(1), summary);
      arrives(world, ben, dan, epoch(1), summary);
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
    for (const device of [ana, ben, chloe]) arrives(world, device, dan, epoch(2), summary, id);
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

describe('SessionLogic, a follower that has just followed a merge', () => {
  it("SC-28: a leader's summary lists a member whose `EpochAck` of its epoch came after a `Heartbeat` naming the leader of that member's former group: Dan, alone, merges into Chloe's group of one, kept by D-15, his `Heartbeat`s to her lost after one naming him as leader in her epoch, and Chloe's answer to Ana's summary lists him; without the `EpochAck` it would not, and Dan would be in neither summary (P-SUMMARY-17, P-BOTH-03)", async () => {
    const { world, ana, chloe, dan } = await groupsOfOne();
    const before = epoch(epochOf(chloe) ?? fail('expected an epoch'));
    expect(epochOf(dan)).toBe(before.number);
    // Dan's Heartbeats never reach Chloe again: the last she holds names Dan, leading his group of one.
    carryAgain(world, ['Chloe'], ['Dan']);
    world.network.drop('Dan', 'Chloe', ['Heartbeat']);
    arrives(world, chloe, dan, before, leading(dan));
    await world.pass(HEARTBEAT_INTERVAL + ELECTION_WAIT);
    expect([follows(dan, chloe), epochOf(dan)]).toEqual([true, before.number + 1]);
    const chloes = sentBy(chloe);
    const anas = ana.logic.replica?.session.summary([idOf(ana)], idOf(chloe));
    const e = epoch(epochOf(ana) ?? fail('expected an epoch'));
    arrives(world, chloe, ana, e, { t: 'GroupSummary', body: anas ?? fail('expected a replica') });
    await world.settle();
    const answer = chloes().find(
      ({ t, body }) => t === 'GroupSummary' && body['to'] === encodedId(ana),
    );
    expect(answer?.body['members']).toEqual(
      [chloe, dan].map((one) => expect.objectContaining({ participant: encodedId(one) })),
    );
  });
  it.each([
    ['in his former epoch', false, false],
    ["in Chloe's epoch", true, false],
    ["in Chloe's epoch, after his `Heartbeat` of a later epoch naming Ana", true, true],
  ])(
    "SC-28: Dan's own `EpochAck` to Chloe lost, an `EpochAck` %s puts him in her summary: %s; only one sent in the leader's own epoch counts, and not over a `Heartbeat` of that epoch or a later one (P-SUMMARY-17)",
    async (_when, current, beatFirst) => {
      const { world, ana, chloe, dan } = await groupsOfOne();
      const before = epoch(epochOf(chloe) ?? fail('expected an epoch'));
      carryAgain(world, ['Chloe'], ['Dan']);
      world.network.drop('Dan', 'Chloe', ['Heartbeat', 'EpochAck']);
      arrives(world, chloe, dan, before, leading(dan));
      await world.pass(HEARTBEAT_INTERVAL + ELECTION_WAIT);
      expect([follows(dan, chloe), epochOf(dan)]).toEqual([true, before.number + 1]);
      const now = epoch(before.number + 1);
      if (beatFirst) arrives(world, chloe, dan, epoch(now.number + 1), following(dan, ana));
      arrives(world, chloe, dan, current ? now : before, { t: 'EpochAck', body: lastBody(dan) });
      const chloes = sentBy(chloe);
      const anas = ana.logic.replica?.session.summary([idOf(ana)], idOf(chloe));
      const e = epoch(epochOf(ana) ?? fail('expected an epoch'));
      arrives(world, chloe, ana, e, {
        t: 'GroupSummary',
        body: anas ?? fail('expected a replica'),
      });
      const answer = chloes().find(
        ({ t, body }) => t === 'GroupSummary' && body['to'] === encodedId(ana),
      );
      const listed = JSON.stringify(answer?.body['members'] ?? []).includes(encodedId(dan));
      expect(listed).toBe(current && !beatFirst);
    },
  );
});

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
    arrives(world, self, from, e, { t: 'GroupSeen', body: { leader: idOf(self), epoch: e } });
    arrives(world, self, from, e, { t: 'GroupSeen', body: { leader: idOf(from), epoch: e } });
    const other = leader === ana ? ana : ben;
    arrives(world, from, other, e, {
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
    arrives(world, ana, ben, epoch(1), {
      t: 'GroupSeen',
      body: { leader: idOf(dan), epoch: epoch(2) },
    });
    expect(sentTo(anas(), 'GroupSummary')).toEqual([]);
    expect(typesOf(anas())).toContain('GroupSummary');
    // During that merge, another GroupSeen is dropped.
    const during = sentBy(ana);
    arrives(world, ana, ben, epoch(1), {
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
    arrives(world, ben, dan, epoch(2), linksOf([ana, ben]));
    const summary = dansSummary(ana, dan, epoch(2), [dan], ana);
    arrives(world, ben, dan, epoch(2), summary);
    await world.pass(HEARTBEAT_INTERVAL);
    arrives(world, ana, dan, epoch(2), summary);
    await world.pass(ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect([follows(ben, ana), epochOf(ben)]).toEqual([true, 3]);
    // Right after the merge, a GroupSeen naming Dan in epoch 2, a summary merged, is dropped.
    const after = sentBy(ana);
    arrives(world, ana, ben, epoch(3), {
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
    arrives(world, ben, dan, epoch(2), linksOf([ana, ben]));
    const bens = sentBy(ben);
    const seen = () => bens().filter(({ t, from }) => t === 'GroupSeen' && from === encodedId(ben));
    for (let second = 0; second <= SILENCE_TIMEOUT / HEARTBEAT_INTERVAL; second += 1) {
      arrives(world, ben, dan, epoch(2), leading(dan));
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
    arrives(other.world, other.chloe, other.dan, epoch(epochOf(other.chloe) ?? 1), {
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
    arrives(third.world, third.chloe, third.dan, epoch(2), {
      t: 'GroupSeen',
      body: { leader: idOf(third.ana), epoch: epoch(1) },
    });
    await third.world.pass(HEARTBEAT_INTERVAL);
    expect(
      thirds().filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(third.chloe)),
    ).toEqual([]);
  });
});

/** Ben hears Dan lead a group of its own, Chloe silent; Ana never gets Ben's `GroupSeen`. */
async function benHearsDan() {
  const devices = await sessionWith(4);
  const { world, ana, ben, dan } = devices;
  world.network.silence('Chloe');
  await danSilent(world);
  world.network.drop('Ben', 'Ana', ['GroupSeen']);
  arrives(world, ben, dan, epoch(2), linksOf([ana, ben]));
  const bens = sentBy(ben);
  const seen = () =>
    bens()
      .filter(({ t, from }) => t === 'GroupSeen' && from === encodedId(ben))
      .map(({ body }) => body);
  return { ...devices, seen };
}

describe('SessionLogic, GroupSeen only for a device that still leads', () => {
  it("SC-28: a follower repeats `GroupSeen` `SILENCE_TIMEOUT` later only while the named device's latest `Heartbeat` names itself as leader, not once it names another in an epoch not below, and tells its leader again once that device leads again, the repeat naming the latest epoch in which it was shown leading (P-MEET-02)", async () => {
    const { world, ben, chloe, dan, seen } = await benHearsDan();
    arrives(world, ben, dan, epoch(2), leading(dan));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(seen()).toEqual([{ leader: encodedId(dan), epoch: 2 }]);
    // Dan now follows Chloe in epoch 3, heard every second: no repeat, nor a GroupSeen naming Chloe.
    for (let second = 0; second <= SILENCE_TIMEOUT / HEARTBEAT_INTERVAL; second += 1) {
      arrives(world, ben, dan, epoch(3), following(dan, chloe));
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen()).toHaveLength(1);
    // Dan leads again, in epoch 4: Ben tells Ana again, naming that epoch.
    arrives(world, ben, dan, epoch(4), leading(dan));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(seen()).toEqual([2, 4].map((e) => ({ leader: encodedId(dan), epoch: e })));
    // Dan leads epoch 5 before the repeat, Chloe still following it in epoch 4: the repeat names
    // epoch 5, the epoch Dan leads now.
    for (let second = 0; second < SILENCE_TIMEOUT / HEARTBEAT_INTERVAL; second += 1) {
      arrives(world, ben, dan, epoch(5), leading(dan));
      arrives(world, ben, chloe, epoch(4), following(chloe, dan));
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen()).toEqual([2, 4, 5].map((e) => ({ leader: encodedId(dan), epoch: e })));
  });

  it("SC-28: a follower sends no `GroupSeen` for a leader that a member names when that leader's own latest `Heartbeat` names another leader in an epoch not below, and sends it, naming the member's epoch, once a member's `Heartbeat` names that leader in an epoch above (P-MEET-02)", async () => {
    const { world, ben, chloe, dan, seen } = await benHearsDan();
    // Dan's own last Heartbeat names Chloe in epoch 3; Chloe's, heard by Ben, names Dan in epoch 3.
    arrives(world, ben, dan, epoch(3), following(dan, chloe));
    arrives(world, ben, chloe, epoch(3), following(chloe, dan));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(seen()).toEqual([]);
    // Dan leads epoch 4, which Chloe's Heartbeat names first: Ben tells Ana, and again, with epoch 4.
    for (let second = 0; second <= SILENCE_TIMEOUT / HEARTBEAT_INTERVAL; second += 1) {
      arrives(world, ben, chloe, epoch(4), following(chloe, dan));
      arrives(world, ben, dan, epoch(4), leading(dan));
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(seen()).toEqual([4, 4].map((e) => ({ leader: encodedId(dan), epoch: e })));
  });

  it("SC-28: a leader drops a `GroupSeen` naming a device whose last `Heartbeat` names another leader, not this one, in an epoch not below the `GroupSeen`'s, whether it still hears that device or not, starts no merge when a member's `Heartbeat` names that device as leader in such an epoch, and starts step 1 on a `GroupSeen` naming it in an epoch above (P-ORDER-19, P-MEET-02)", async () => {
    const { world, ana, ben, chloe, dan } = await sessionWith(4);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    expect([follows(dan, chloe), epochOf(chloe)]).toEqual([true, 2]);
    // Ana hears Chloe, now following Dan in epoch 3, then Dan's stale Heartbeat naming Chloe.
    arrives(world, ana, chloe, epoch(3), following(chloe, dan));
    const anas = sentBy(ana);
    const own = () =>
      anas().filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(ana));
    arrives(world, ana, dan, epoch(3), following(dan, chloe));
    const naming = (e: number): Message => ({
      t: 'GroupSeen',
      body: { leader: idOf(chloe), epoch: epoch(e) },
    });
    for (const e of [2, 3]) arrives(world, ana, ben, epoch(1), naming(e));
    await world.settle();
    expect(own()).toEqual([]);
    // Chloe no longer heard: still dropped.
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    arrives(world, ana, ben, epoch(1), naming(3));
    await world.settle();
    expect(own()).toEqual([]);
    arrives(world, ana, ben, epoch(1), naming(4));
    await world.settle();
    expect([...new Set(own().map(({ body }) => body['to']))]).toEqual([encodedId(chloe)]);
  });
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
      arrives(world, device, dan, epoch(e), message);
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
    arrives(world, ana, chloe, epoch(5), dansSummary(ana, chloe, epoch(5), [chloe], ana));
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
    arrives(world, ben, chloe, epoch(5), dansSummary(ana, chloe, epoch(5), [chloe, dan], ana));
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
    arrives(world, chloe, ana, epoch(1), leading(ana));
    await world.pass(HEARTBEAT_INTERVAL);
    expect(typesOf(chloes())).not.toContain('GroupSummary');
    arrives(world, chloe, ana, epoch(1), {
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

/** The partner named by each of the device's own summaries, one per broadcast, which goes once on each link. */
function namedBy(device: TestDevice): () => unknown[] {
  const sent = sentBy(device);
  return () => [
    ...new Map(
      sent()
        .filter(({ t, from }) => t === 'GroupSummary' && from === encodedId(device))
        .map(({ id, body }) => [id, body['to']]),
    ).values(),
  ];
}

/** A follower's GroupSeen naming that leader in its current epoch. */
const seenOf = (leader: TestDevice): Message => ({
  t: 'GroupSeen',
  body: { leader: idOf(leader), epoch: epoch(epochOf(leader) ?? fail('expected an epoch')) },
});

/**
 * Four groups of one, or Ana leading Ben, Chloe alone and Dan alone, their
 * links open. The identifiers rank Ana, Chloe, Dan, Ben.
 */
async function groupsOfOne(benWithAna = false) {
  const devices = await sessionWith(4);
  const { world, ana, ben, chloe, dan } = devices;
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  split(world, ['Chloe'], ['Dan']);
  if (!benWithAna) split(world, ['Ana'], ['Ben']);
  await world.pass(10_000);
  expect([ben, chloe, dan].map((one) => follows(one, one))).toEqual([!benWithAna, true, true]);
  const named = namedBy(ana);
  const at = (from: TestDevice, message: Message, e = epochOf(from)) =>
    arrives(world, ana, from, epoch(e ?? fail('expected an epoch')), message);
  return { ...devices, named, at };
}

/**
 * Ana alone, Ben alone, Chloe leading Dan: Chloe's group meets a smaller
 * leader, Ana, and a larger one, Ben (identifiers: Ana, Chloe, Dan, Ben).
 */
async function chloeBetween() {
  const devices = await sessionWith(4);
  const { world, ben, chloe, dan } = devices;
  split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
  split(world, ['Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  expect([follows(dan, chloe), follows(ben, ben)]).toEqual([true, true]);
  const named = namedBy(chloe);
  const at = (from: TestDevice, message: Message, e = epochOf(from)) =>
    arrives(world, chloe, from, epoch(e ?? fail('expected an epoch')), message);
  return { ...devices, named, at };
}

describe('SessionLogic, groups that meet at once, one pair after another', () => {
  it.each<[string, 'Chloe' | 'Dan']>([
    ['names no partner any more', 'Chloe'],
    ['falls silent', 'Dan'],
    ['follows Dan', 'Dan'],
  ])(
    "SC-28: a leader that hears three live leaders starts a merge only with the smallest of them, and waits while that leader's last `Heartbeat` names a partner, taking no other; Chloe, the smallest, %s: Ana's partner is %s (P-PAIR-10, P-PAIR-11)",
    async (end, partner) => {
      const { world, ben, chloe, dan, named, at } = await groupsOfOne();
      at(chloe, leading(chloe, dan));
      at(dan, leading(dan));
      at(ben, leading(ben));
      await world.pass(HEARTBEAT_INTERVAL);
      expect(named()).toEqual([]);
      const meanwhile: unknown[] = [];
      if (end === 'names no partner any more') at(chloe, leading(chloe));
      if (end === 'follows Dan') {
        at(chloe, following(chloe, dan), (epochOf(chloe) ?? 0) + 1);
        at(dan, leading(dan));
      }
      if (end === 'falls silent') {
        // Chloe is a live leader until SILENCE_TIMEOUT after her Heartbeat; Ben and Dan go on.
        for (let waited = HEARTBEAT_INTERVAL; waited < SILENCE_TIMEOUT;) {
          at(ben, leading(ben));
          at(dan, leading(dan));
          meanwhile.push(...named());
          await world.pass(HEARTBEAT_INTERVAL);
          waited += HEARTBEAT_INTERVAL;
        }
        at(dan, leading(dan));
      }
      expect(meanwhile).toEqual([]);
      expect(named()).toEqual([encodedId({ Chloe: chloe, Dan: dan }[partner])]);
    },
  );

  it("SC-28: the leader of a summary in a leader's records of a merge is no live leader while its `Heartbeat` of that epoch is heard again, and the next merge is with the next smallest live leader; Ana's group, the larger, kept, her epoch is one above the highest that she knows, here another leader's, above both summaries' (P-PAIR-10, P-PAIR-11)", async () => {
    const { world, ana, chloe, dan, named, at } = await groupsOfOne(true);
    const chloes = epochOf(chloe) ?? fail('expected an epoch');
    at(chloe, leading(chloe));
    expect(named()).toEqual([encodedId(chloe)]);
    // Dan's EpochStarted of epoch 7, during Ana's merge, raises the highest epoch she knows.
    at(dan, epochStarted([dan], dan), 7);
    at(chloe, dansSummary(ana, chloe, epoch(chloes), [chloe], ana));
    await world.settle();
    expect(epochOf(ana)).toBe(8);
    for (let waited = 0; waited < 3 * SILENCE_TIMEOUT; waited += HEARTBEAT_INTERVAL) {
      at(chloe, leading(chloe), chloes);
      at(dan, leading(dan), 7);
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(named().slice(0, 2)).toEqual([encodedId(chloe), encodedId(dan)]);
  });

  it('SC-28: a leader that is not the smallest of the live leaders that it hears starts nothing on a `Heartbeat` or a `GroupSeen` naming a larger leader, and starts its part on a summary that names it (P-PAIR-11, P-PAIR-06)', async () => {
    const { ana, ben, chloe, dan, named, at } = await chloeBetween();
    at(ana, leading(ana));
    at(dan, seenOf(ben), epochOf(chloe));
    at(ben, leading(ben));
    expect(named()).toEqual([]);
    at(ana, {
      t: 'GroupSummary',
      body:
        ana.logic.replica?.session.summary([idOf(ana)], idOf(chloe)) ?? fail('expected a replica'),
    });
    expect(named()).toEqual([encodedId(ana)]);
  });

  it("SC-28: a leader that a member's `Heartbeat` names stays a live leader only while a message of its own was heard within `SILENCE_TIMEOUT` (P-PAIR-10)", async () => {
    const { world, ben, chloe, dan, named, at } = await groupsOfOne();
    at(chloe, leading(chloe, dan));
    at(ben, leading(ben));
    let started: number | undefined;
    for (let waited = 0; started === undefined && waited < 3 * SILENCE_TIMEOUT;) {
      await world.pass(HEARTBEAT_INTERVAL);
      waited += HEARTBEAT_INTERVAL;
      // Dan follows Chloe; Chloe herself is heard no more.
      at(dan, following(dan, chloe), epochOf(chloe));
      at(ben, leading(ben));
      if (named().length > 0) started = waited;
    }
    expect(started).toBe(SILENCE_TIMEOUT);
    expect(named()).toEqual([encodedId(ben)]);
  });

  it("SC-28: the smallest live leader, named by a follower's `GroupSeen` after its last `Heartbeat` named a partner, keeps that partner while it is not heard, so the leader waits until the `GroupSeen` no longer counts (P-PAIR-10, P-PAIR-11)", async () => {
    const { world, chloe, dan, named, at } = await groupsOfOne(true);
    // Ben, Ana's follower, hears Chloe through Ana and tells her with GroupSeen.
    at(chloe, leading(chloe, dan));
    let started: number | undefined;
    for (let waited = 0; started === undefined && waited < 3 * SILENCE_TIMEOUT;) {
      await world.pass(HEARTBEAT_INTERVAL);
      waited += HEARTBEAT_INTERVAL;
      at(dan, leading(dan));
      if (named().length > 0) started = waited;
    }
    expect(started).toBe(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(named()).toEqual([encodedId(dan)]);
  });

  it("SC-28: another leader's summary that names a third leader in `to` makes its sender a live leader, so that a larger leader waits (P-PAIR-10, P-PAIR-11)", async () => {
    const { ana, ben, named, at } = await chloeBetween();
    at(ana, {
      t: 'GroupSummary',
      body:
        ana.logic.replica?.session.summary([idOf(ana)], idOf(ben)) ?? fail('expected a replica'),
    });
    at(ben, leading(ben));
    expect(named()).toEqual([]);
  });

  it('SC-28: a leader that a `GroupSeen` names and that sent `Leave` is no live leader (P-PAIR-10)', async () => {
    const { ana, ben, chloe, dan, named, at } = await chloeBetween();
    at(dan, seenOf(ana), epochOf(chloe));
    at(ben, leading(ben));
    expect(named()).toEqual([]);
    at(ana, { t: 'Leave', body: {} });
    at(ben, leading(ben));
    expect(named()).toEqual([encodedId(ben)]);
  });

  it('SC-28: a leader heard first that is not the smallest is not taken: the leader waits for the smallest, whose last `Heartbeat` names a partner, and then takes it (P-PAIR-11)', async () => {
    const { ben, chloe, dan, named, at } = await groupsOfOne();
    at(ben, leading(ben, dan));
    at(dan, leading(dan, ben));
    at(chloe, leading(chloe, dan));
    at(ben, leading(ben));
    at(dan, leading(dan));
    expect(named()).toEqual([]);
    at(chloe, leading(chloe));
    expect(named()).toEqual([encodedId(chloe)]);
  });

  it('SC-28: the smallest live leader whose last `Heartbeat` names this leader in `merging` is taken at once (P-PAIR-11)', async () => {
    const { ana, chloe, named, at } = await groupsOfOne();
    at(chloe, leading(chloe, ana));
    expect(named()).toEqual([encodedId(chloe)]);
  });

  it("SC-28: a leader that a member's `Heartbeat` names and from which no message ever arrived, which the replica does not hold, is no live leader; it is one once a message of its own arrives (P-PAIR-10)", async () => {
    const { world, ana, dan, named, at } = await groupsOfOne();
    const ghost = new ParticipantId(new Uint8Array(16).fill(0xff));
    expect(idOf(ana).compare(ghost)).toBe(-1);
    const dansBeat: Message = { t: 'Heartbeat', body: { leader: ghost, ...lastBody(dan) } };
    for (let waited = 0; waited < 3 * SILENCE_TIMEOUT; waited += HEARTBEAT_INTERVAL) {
      at(dan, dansBeat);
      await world.pass(HEARTBEAT_INTERVAL);
    }
    expect(named()).toEqual([]);
    arrives(world, ana, ghost, epoch(epochOf(dan) ?? 0), {
      t: 'Heartbeat',
      body: { leader: ghost, ...lastBody(dan) },
    });
    at(dan, dansBeat);
    expect(named()).toEqual([toBase64Url(ghost.bytes)]);
  });

  it('SC-28: a `GroupSeen` that arrives during another merge starts nothing, and its leader still counts among the live leaders once that merge is dropped (P-PAIR-10, P-ORDER-19)', async () => {
    const { world, ana, ben, chloe, dan, named, at } = await chloeBetween();
    at(ben, leading(ben));
    expect(named()).toEqual([encodedId(ben)]);
    at(dan, seenOf(ana), epochOf(chloe));
    // Ben says nothing more: the merge is dropped SILENCE_TIMEOUT later; Ana still counts then.
    await world.pass(SILENCE_TIMEOUT + 100);
    at(ben, leading(ben));
    expect(named()).toEqual([encodedId(ben)]);
    await world.pass(HEARTBEAT_INTERVAL);
    at(ben, leading(ben));
    expect(named()).toEqual([encodedId(ben), encodedId(ben)]);
  });

  it('SC-28: a leader that only a `GroupSeen` names counts among the live leaders for `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` after it, no longer (P-PAIR-10)', async () => {
    const { world, ana, ben, chloe, dan, named, at } = await chloeBetween();
    at(dan, seenOf(ana), epochOf(chloe));
    let started: number | undefined;
    for (let waited = 0; started === undefined && waited < 3 * SILENCE_TIMEOUT;) {
      await world.pass(HEARTBEAT_INTERVAL);
      waited += HEARTBEAT_INTERVAL;
      at(ben, leading(ben));
      if (named().length > 0) started = waited;
    }
    expect(started).toBe(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(named()).toEqual([encodedId(ben)]);
  });
});

describe('SessionLogic, the summary of a leader that a member names', () => {
  it.each<[string, string]>([
    [
      'starts its part of the merge on it',
      'a member heard within `SILENCE_TIMEOUT` whose latest `Heartbeat` names its sender as leader',
    ],
    ['drops it', 'no `Heartbeat` naming its sender'],
    [
      'drops it',
      'a member whose `Heartbeat` naming its sender came `SILENCE_TIMEOUT` ago, unheard since',
    ],
    ['drops it', 'a `Heartbeat` naming its sender from a device that is no member'],
    [
      'drops it',
      'a member heard within `SILENCE_TIMEOUT` whose latest `Heartbeat` names another leader',
    ],
  ])(
    'SC-28: a leader with no merge under way, given a summary naming it in `to` from a sender that is no member of its replica, %s with %s (P-PAIR-12, P-MEET-06)',
    async (outcome, evidence) => {
      const { world, ana, ben, chloe, dan } = await groupsOfOne();
      const e = epoch(epochOf(dan) ?? fail('expected an epoch'));
      const named = namedBy(ben);
      const toBen = (from: TestDevice | ParticipantId, message: Message) =>
        arrives(world, ben, from, e, message);
      const leader = evidence.includes('another leader') ? idOf(dan) : outsider;
      const naming = { t: 'Heartbeat' as const, body: { leader, ...lastBody(dan) } };
      if (evidence.startsWith('a member')) toBen(dan, naming);
      if (evidence.includes('ago')) await world.pass(SILENCE_TIMEOUT);
      if (evidence.includes('no member')) {
        toBen(new ParticipantId(new Uint8Array(16).fill(0x01)), naming);
      }
      toBen(outsider, outsidersSummary(ana, outsider, e, [chloe, dan], ben));
      await world.pass(HEARTBEAT_INTERVAL);
      expect(named()).toEqual(outcome === 'drops it' ? [] : [toBase64Url(outsider.bytes)]);
    },
  );

  /**
   * What reaches Dan, following Chloe, in order: the outsider's summary
   * naming Chloe or Ben (`outsider:Chloe`, `outsider:Ben`; `outsider2:Chloe`
   * with two members, not three), Ben's naming Chloe (`ben:Chloe`), Chloe's
   * naming the outsider (`chloe`, last when not listed), a wait in ms.
   */
  type Step =
    'outsider:Chloe' | 'outsider2:Chloe' | 'outsider:Ben' | 'ben:Chloe' | 'chloe' | number;

  it.each<[string, string, Step[]]>([
    ['decides on it', 'its summary naming Chloe', ['outsider:Chloe']],
    ['decides on none', 'its summary naming Ben', ['outsider:Ben']],
    [
      'decides on it',
      "its summary naming Chloe, then Ben's naming Chloe",
      ['outsider:Chloe', 'ben:Chloe'],
    ],
    [
      'decides on it',
      "Ben's summary naming Chloe, then its summary naming Chloe",
      ['ben:Chloe', 'outsider:Chloe'],
    ],
    [
      'decides on none',
      'its summary naming Chloe, then a later one of its naming Ben',
      ['outsider:Chloe', 'outsider:Ben'],
    ],
    [
      'decides on it',
      'its summary of two members naming Chloe, then one of three, the latest',
      ['outsider2:Chloe', 'outsider:Chloe'],
    ],
    [
      'decides on none',
      "its summary naming Chloe, Chloe's coming `SILENCE_TIMEOUT` after it",
      ['outsider:Chloe', SILENCE_TIMEOUT],
    ],
    [
      'decides on it',
      "its summary naming Chloe, again 3 s later, Chloe's coming 3 s after the latest",
      ['outsider:Chloe', 3000, 'outsider:Chloe', 3000],
    ],
    [
      'decides on it',
      "Chloe's summary, then its summary naming Chloe",
      ['chloe', 'outsider:Chloe'],
    ],
  ])(
    "SC-28: a follower given summaries from a sender that is no member of its replica keeps aside the latest one per leader, each for `SILENCE_TIMEOUT`, when it names its own leader, forgets it when that leader's later one names another, sends no `GroupSeen` on them, and decides on such a summary only as a pair with its own leader's summary naming that sender: it %s after %s (P-MEET-07)",
    async (outcome, _story, steps) => {
      const { world, ana, ben, chloe, dan } = await chloeBetween();
      dan.logic.proposeAction('by Dan');
      await world.settle();
      const e = epoch(epochOf(dan) ?? fail('expected an epoch'));
      const dans = sentBy(dan);
      const seen = () => typesOf(dans()).filter((t) => t === 'GroupSeen').length;
      const seenOnOutsider: number[] = [];
      const toDan = (from: TestDevice | ParticipantId, message: Message) =>
        arrives(world, dan, from, e, message);
      const own = chloe.logic.replica?.session ?? fail('expected a replica');
      const chloes = {
        t: 'GroupSummary' as const,
        body: own.summary([idOf(chloe), idOf(dan)], outsider),
      };
      for (const step of steps.includes('chloe') ? steps : [...steps, 'chloe' as const]) {
        if (typeof step === 'number') await world.pass(step);
        else if (step === 'chloe') toDan(chloe, chloes);
        else if (step === 'ben:Chloe') toDan(ben, dansSummary(ana, ben, e, [ana, ben], chloe));
        else {
          const before = seen();
          const members = step.startsWith('outsider2') ? [ana] : [ana, ben];
          const to = step.endsWith('Ben') ? ben : chloe;
          toDan(outsider, outsidersSummary(ana, outsider, e, members, to));
          seenOnOutsider.push(seen() - before);
        }
      }
      arrives(world, dan, outsider, epoch(e.number + 1), outsidersSnapshot(ana, outsider, e));
      await world.settle();
      expect(seenOnOutsider.every((sent) => sent === 0)).toBe(true);
      expect(codes(dan).includes('actionsDiscarded')).toBe(outcome === 'decides on it');
    },
  );
});
