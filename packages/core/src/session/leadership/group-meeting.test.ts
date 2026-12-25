import { describe, expect, it } from 'vitest';
import type { Message } from '../../protocol/messages.ts';
import { ELECTION_WAIT, HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../../protocol/constants.ts';
import type { TestDevice } from '../../testing/test-device.ts';
import {
  arrives,
  dansSummary,
  encodedId,
  epochStarted,
  following,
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
