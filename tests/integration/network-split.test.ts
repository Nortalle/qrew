import {
  HEARTBEAT_INTERVAL,
  JOIN_RETRY,
  LINK_OPEN_TIMEOUT,
  MAX_LOG,
  SILENCE_TIMEOUT,
} from '@qrew/core';
import {
  appliedActions,
  carryAgain,
  codes,
  comeBack,
  comeBackLinked,
  cutOff,
  epochOf,
  FakeWorld,
  fail,
  follows,
  idOf,
  joinThrough,
  listed,
  NAMES,
  split,
} from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  type Device,
  device,
  reload,
  shownIdOf,
  testAppSession,
  typesReceived,
} from './devices.ts';

/**
 * The summaries that each device sends as a leader from now on, once each
 * whatever the number of its links: when, by whom and to which partner.
 */
function ownSummaries(world: FakeWorld, devices: readonly Device[]) {
  const sent = new Map<number, { at: number; leader: string; to: unknown }>();
  for (const member of devices) {
    const send = Object.getPrototypeOf(member.transport).send.bind(member.transport);
    vi.spyOn(member.transport, 'send').mockImplementation((link, bytes) => {
      send(link, bytes);
      const { t, id, from, body } = JSON.parse(String.fromCharCode(...bytes));
      if (t === 'GroupSummary' && body.leader === from) {
        sent.set(id, { at: world.clock.now(), leader: from, to: body.to });
      }
    });
  }
  return () => [...sent.values()];
}

/** The envelopes that the device sends from now on, once each whatever the number of its links. */
function envelopesSentBy(member: Device) {
  const sent = new Map<
    number,
    { t: string; from: unknown; self: unknown; e: number; body: Record<string, unknown> }
  >();
  const send = Object.getPrototypeOf(member.transport).send.bind(member.transport);
  const self = () => member.shown().participants.find(({ isLocal }) => isLocal)?.id;
  vi.spyOn(member.transport, 'send').mockImplementation((link, bytes) => {
    send(link, bytes);
    const envelope = JSON.parse(String.fromCharCode(...bytes));
    sent.set(envelope.id, { ...envelope, self: self() });
  });
  return () => [...sent.values()];
}

/** The kinds of the entries in the device's log. */
const kinds = (member: Device) => (member.logic.replica?.session.log ?? []).map(({ kind }) => kind);

function four(devices: readonly Device[]): [Device, Device, Device, Device] {
  const [ana, ben, chloe, dan] = devices;
  if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
    throw new Error('expected four devices');
  }
  return [ana, ben, chloe, dan];
}

function six(devices: readonly Device[]): [Device, Device, Device, Device, Device, Device] {
  const [ana, ben, chloe, dan, eve, fay] = devices;
  if (
    ana === undefined ||
    ben === undefined ||
    chloe === undefined ||
    dan === undefined ||
    eve === undefined ||
    fay === undefined
  ) {
    fail('expected six devices');
  }
  return [ana, ben, chloe, dan, eve, fay];
}

/**
 * Ana's group numbers an action during a split of Ana and Ben from Chloe and
 * Dan, so that the merge keeps Ana's branch (D-15); once the links carry
 * messages again, the merge's `EpochStarted` from Ana never reaches Ben, who
 * has decided for his own leader's branch when this returns.
 */
async function keptForBenWithoutEpochStarted(world: FakeWorld) {
  const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  ben.logic.proposeAction({ by: 'Ben' });
  await world.settle();
  world.network.drop('Ana', 'Ben', ['EpochStarted']);
  carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  // Both summaries have reached Ben: he decided, before any Heartbeat of Ana's new epoch.
  await world.pass(HEARTBEAT_INTERVAL);
  return { ana, ben, chloe, dan };
}

/** The messages of these types to the device are lost on every link that reaches it, relays' included. */
function dropTo(world: FakeWorld, to: string, types: Parameters<FakeWorld['network']['drop']>[2]) {
  for (const from of NAMES.slice(0, 4)) if (from !== to) world.network.drop(from, to, types);
}

/** The device's last entry, as the same log ends on every device. */
const lastOf = (member: Device) => {
  const last = member.logic.replica?.session.last;
  return last === undefined ? undefined : [last.n, last.entryEpoch.epoch.number];
};

/**
 * Two groups of two split, one group numbering an action so that the merge
 * keeps its branch (D-15), then the links carry messages again: every
 * `EpochStarted` to the kept group's follower is lost until the kept leader
 * is in the merge's epoch.
 */
async function keptFollowerWithoutEpochStarted(world: FakeWorld, keptIsAnas: boolean) {
  const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
  split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  await world.pass(10_000);
  (keptIsAnas ? ben : dan).logic.proposeAction({ by: keptIsAnas ? 'Ben' : 'Dan' });
  await world.settle();
  const [kept, follower, followerName] = keptIsAnas ? [ana, ben, 'Ben'] : [chloe, dan, 'Dan'];
  carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
  dropTo(world, followerName, ['EpochStarted']);
  while (epochOf(kept) !== 3) await world.pass(100);
  return { devices: [ana, ben, chloe, dan], kept, follower, followerName };
}

/** Count members join through the device, each then leaving, so that its log holds that many `participant-left` entries. */
async function admitThenGone(world: FakeWorld, admitting: Device, count: number) {
  for (let at = 0; at < count; at += 1) {
    const name = `Gone${String(at)}`;
    const gone = device(world, name, 100 + at);
    await joinThrough(admitting, gone, name);
    await world.pass(HEARTBEAT_INTERVAL);
    gone.logic.leave();
    await world.pass(HEARTBEAT_INTERVAL * 2);
  }
}

/**
 * Ana, Ben and Chloe split, Ben alone, whose action keeps his branch (D-15);
 * on Ana's side count members are admitted then gone, and Chloe leaves
 * before or after them.
 */
async function chloeLeavesAnasSide(count: number, when: 'first' | 'last') {
  const world = new FakeWorld();
  const [ana, ben, chloe] = await testAppSession(world, 3);
  if (ana === undefined || ben === undefined || chloe === undefined) fail('expected three devices');
  split(world, ['Ana', 'Chloe'], ['Ben']);
  await world.pass(10_000);
  ben.logic.proposeAction({ by: 'Ben' });
  await world.settle();
  const leave = async () => {
    chloe.logic.leave();
    await world.pass(HEARTBEAT_INTERVAL * 2);
  };
  if (when === 'first') await leave();
  await admitThenGone(world, ana, count);
  if (when === 'last') await leave();
  expect(listed(ben)).toContainEqual(['Chloe', false]);
  return { world, ana, ben };
}

/** One session: every device follows the leader in its epoch, with its log. */
function expectOneSession(devices: readonly Device[], leader: Device) {
  expect(oneLeader(devices)).toBe(true);
  for (const member of devices) {
    expect(follows(member, leader)).toBe(true);
    expect(epochOf(member)).toBe(epochOf(leader));
    expect(lastOf(member)).toEqual(lastOf(leader));
  }
}

/** One session, as expectOneSession, with these actions applied and every listed member connected. */
function expectOneSessionWith(devices: readonly Device[], leader: Device, actions: unknown) {
  expectOneSession(devices, leader);
  for (const member of devices) {
    expect(appliedActions(member)).toEqual(actions);
    expect(listed(member).every(([, connected]) => connected === true)).toBe(true);
  }
}

/**
 * Makes these devices' sends throw past a total, so that merges repeated at
 * one instant of the fake clock, which would never let it advance, fail the
 * test instead of hanging it. A run that ends takes a few thousand.
 */
function capSends(devices: readonly Device[], most: number): void {
  let sent = 0;
  for (const { transport } of devices) {
    const send = transport.send.bind(transport);
    vi.spyOn(transport, 'send').mockImplementation((link, bytes) => {
      sent += 1;
      if (sent > most) throw new Error(`more than ${most} messages sent`);
      send(link, bytes);
    });
  }
}

/** Passes 50 ms at a time until the condition holds, at most within the bound; returns the time passed. */
async function stepUntil(world: FakeWorld, holds: () => boolean, bound: number): Promise<number> {
  let waited = 0;
  while (!holds()) {
    expect(waited).toBeLessThan(bound);
    await world.pass(50);
    waited += 50;
  }
  return waited;
}

/**
 * Whether these devices are one session: one leader that each follows in its
 * epoch, and, when asked, every member listed connected, as many as the devices.
 */
function oneSession(members: readonly Device[], everyMember = true): boolean {
  const leader = members.find((member) => follows(member, member));
  return (
    leader !== undefined &&
    members.every(
      (member) =>
        follows(member, leader) &&
        epochOf(member) === epochOf(leader) &&
        (!everyMember ||
          (listed(member).length === members.length &&
            listed(member).every(([, connected]) => connected))),
    )
  );
}

/** Whether these devices all follow the same leader. */
function oneLeader(members: readonly Device[]): boolean {
  const [first, ...rest] = members.map((member) => member.logic.replica?.session.leader);
  return first !== undefined && rest.every((leader) => leader?.equals(first) === true);
}

describe('Network split', () => {
  it('SC-27: Each group of a network split goes on with its own leader', async () => {
    const world = new FakeWorld();
    // Given Ana, Ben, Chloe and Dan joined a session in that order
    const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
    // And Ana is the leader
    expect([ana, ben, chloe, dan].every((member) => follows(member, ana))).toBe(true);

    // When a network split separates Ana and Ben from Chloe and Dan
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    // Then within 10 seconds Chloe is the leader of the group of Chloe and Dan
    await world.pass(10_000);
    expect([follows(chloe, chloe), follows(dan, chloe)]).toEqual([true, true]);
    expect([epochOf(chloe), epochOf(dan)]).toEqual([2, 2]);
    // And Ana stays the leader of the group of Ana and Ben
    expect([follows(ana, ana), follows(ben, ana)]).toEqual([true, true]);
    expect([epochOf(ana), epochOf(ben)]).toEqual([1, 1]);

    // Each group shows the other's participants disconnected, and goes on with the app.
    for (const member of [ana, ben]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', true],
        ['Chloe', false],
        ['Dan', false],
      ]);
    }
    for (const member of [chloe, dan]) {
      expect(listed(member)).toEqual([
        ['Ana', false],
        ['Ben', false],
        ['Chloe', true],
        ['Dan', true],
      ]);
    }
    ben.logic.proposeAction({ by: 'Ben' });
    dan.logic.proposeAction({ by: 'Dan' });
    await world.settle();
    for (const member of [ana, ben]) expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
    for (const member of [chloe, dan]) expect(appliedActions(member)).toEqual([{ by: 'Dan' }]);
  });

  it("DR-17: in a network split, a group below the app's minimum pauses: its proposals stay pending, applied by no participant, and every device shows the app paused, not disconnected", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe, dan] = four(await testAppSession(world, 4, 3));
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    dan.logic.proposeAction({ by: 'Dan' });
    await world.settle();
    for (const member of [ana, ben, chloe, dan]) {
      expect(member.shown()).toMatchObject({ paused: true, disconnected: false });
      expect(appliedActions(member)).toEqual([]);
    }
    expect([ben, dan].map((member) => member.logic.replica?.proposals.length)).toEqual([1, 1]);
  });

  it('SC-27: a direct link that stops carrying messages both ways without closing (`drop`): its two ends keep hearing each other through a relay, nobody is marked disconnected and no election starts; once it carries messages again, it is used again', async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined) {
      throw new Error('expected three devices');
    }
    const before = devices.map(kinds);
    world.network.drop('Ana', 'Ben');
    world.network.drop('Ben', 'Ana');
    await world.pass(10_000);
    for (const [at, member] of devices.entries()) {
      expect(follows(member, ana)).toBe(true);
      expect(epochOf(member)).toBe(1);
      expect(kinds(member)).toEqual(before[at]);
      expect(listed(member).every(([, connected]) => connected)).toBe(true);
    }
    // Ben's action reaches Ana through Chloe, and its entry reaches Ben the same way.
    ben.logic.proposeAction({ by: 'Ben', at: 1 });
    await world.settle();
    for (const member of devices) expect(appliedActions(member)).toEqual([{ by: 'Ben', at: 1 }]);

    // The link carries messages again: once told, it is used again, with Chloe silent at once.
    world.network.restore('Ben');
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.silence('Chloe');
    ben.logic.proposeAction({ by: 'Ben', at: 2 });
    await world.settle();
    for (const member of [ana, ben]) {
      expect(appliedActions(member)).toEqual([
        { by: 'Ben', at: 1 },
        { by: 'Ben', at: 2 },
      ]);
    }
  });

  it('SC-28: after a split, the links that stayed open carry messages again: each follower sends its leader `GroupSeen`, the leaders exchange their summaries, one merge keeps one branch and every device follows its leader', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    // Ana's group numbers an action during the split: D-15 keeps its branch, both groups of two.
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    const fromBen = typesReceived(ana, ben);
    const fromDan = typesReceived(chloe, dan);
    const fromChloe = typesReceived(ben, chloe);
    const fromAna = typesReceived(dan, ana);

    // The Wi-Fi is back: every link that stayed open carries messages again.
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    expect(fromBen()).toContain('GroupSeen');
    expect(fromDan()).toContain('GroupSeen');
    expect(fromChloe()).toContain('GroupSummary');
    expect(fromAna()).toContain('GroupSummary');
    const devices = [ana, ben, chloe, dan];
    for (const member of devices) {
      expect(follows(member, ana)).toBe(true);
      expect(epochOf(member)).toBe(3);
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
      expect(listed(member).every(([, connected]) => connected)).toBe(true);
    }
  });

  it('SC-28: after a split, the link between a follower of each group, which stayed open, carries messages again: each follower sends its leader `GroupSeen`, the leaders exchange their summaries, one merge keeps one branch and every device follows its leader', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    const fromBen = typesReceived(ana, ben);
    const fromDan = typesReceived(chloe, dan);

    // Only the link between Ben and Dan, two followers, carries messages again.
    world.network.carryAgain('Ben', 'Dan');
    await world.pass(20_000);
    expect(fromBen()).toContain('GroupSeen');
    expect(fromDan()).toContain('GroupSeen');
    for (const member of [ana, ben, chloe, dan]) {
      expect(follows(member, ana)).toBe(true);
      expect(epochOf(member)).toBe(3);
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
    }
  });

  it("SC-28: the leader hidden and visible again before the new leader's `EpochStarted` reaches a waiting candidate, through a relay: the two groups that this makes merge (slice 4's implementation review, F4)", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
    // Ben's EpochStarted reaches Dan, but neither Ana nor Chloe, who waits for it as a candidate.
    for (const [from, to] of [
      ['Ben', 'Chloe'],
      ['Dan', 'Chloe'],
      ['Ben', 'Ana'],
      ['Dan', 'Ana'],
    ] as const) {
      world.network.drop(from, to, ['EpochStarted']);
    }
    ana.visibility.hide();
    await world.settle();
    await world.pass(HEARTBEAT_INTERVAL);
    expect(epochOf(ben)).toBeGreaterThanOrEqual(2);
    expect(epochOf(chloe)).toBe(1);
    // Ana is visible again, and Ben's messages pass again, as relays would bring them.
    ana.visibility.show();
    await world.settle();
    world.network.restore('Ben');
    world.network.restore('Dan');
    // The two groups meet over their open links, and merge.
    await world.pass(10_000);
    const [leader] = [ana, ben].filter((one) => follows(one, one));
    if (leader === undefined) throw new Error('expected one leader');
    for (const member of [ana, ben, chloe, dan]) {
      expect(follows(member, leader)).toBe(true);
      expect(epochOf(member)).toBe(epochOf(leader));
    }
    expect(epochOf(leader)).toBeGreaterThanOrEqual(3);
  });

  it("SC-28: a participant that still hears its leader `SILENCE_TIMEOUT` after an `EpochStarted` that names it, kept aside, starts the merge of the two groups (`drop`), and before then, with four devices, no `Heartbeat` whose `leader` is that `EpochStarted`'s sender does, neither its own nor those of Dan, who already follows it", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben, chloe, dan] = four(devices);
    // Nothing passes between Ana and Ben or Dan: Ben leads a new epoch, which Dan follows; Chloe still hears Ana.
    split(world, ['Ana'], ['Ben', 'Dan']);
    // Chloe learns no link change, so she relays nothing between the two groups.
    for (const from of ['Ana', 'Ben', 'Dan']) world.network.drop(from, 'Chloe', ['LinkState']);
    const toAna = typesReceived(ana, chloe);
    const fromBen = typesReceived(chloe, ben);
    const fromAna = typesReceived(chloe, ana);
    for (let at = 0; at < 100 && !fromBen().includes('EpochStarted'); at += 1) {
      await world.pass(100);
    }
    await world.pass(100);
    expect([follows(dan, ben), follows(chloe, ana)]).toEqual([true, true]);
    // Neither Ben's Heartbeat nor Dan's, both naming Ben, makes Chloe tell Ana before SILENCE_TIMEOUT.
    await world.pass(SILENCE_TIMEOUT - 1000);
    expect(toAna()).not.toContain('GroupSeen');
    expect(fromAna()).not.toContain('GroupSummary');
    // Then Chloe tells Ana, who starts the merge with Ben's group.
    await world.pass(2000);
    expect(toAna()).toContain('GroupSeen');
    expect(fromAna()).toContain('GroupSummary');
    // Every message passes again: the two groups merge into one.
    carryAgain(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
    carryAgain(world, ['Ben', 'Dan'], ['Chloe']);
    await world.pass(15_000);
    const [leader] = devices.filter((member) => follows(member, member));
    if (leader === undefined) throw new Error('expected a leader');
    for (const member of devices) {
      expect(follows(member, leader)).toBe(true);
      expect(epochOf(member)).toBe(3);
    }
  });

  it('SC-28: a pair whose forwarded handshake ended relayed before the split links once the groups are linked again', async () => {
    const world = new FakeWorld();
    const devices = NAMES.slice(0, 4).map((name, at) => device(world, name, at + 1));
    const [ana, ben, chloe, dan] = four(devices);
    ana.logic.createSession('test-app');
    ana.logic.setDisplayName('Ana');
    await world.settle();
    await joinThrough(ana, ben, 'Ben');
    // Ben's forwarded handshake with Chloe never opens its link: it ends relayed (SC-09).
    world.network.holdInChecks('Ben');
    await joinThrough(ana, chloe, 'Chloe');
    await world.pass(LINK_OPEN_TIMEOUT);
    world.network.stopHolding('Ben');
    await joinThrough(ana, dan, 'Dan');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(15_000);
    const [leader] = devices.filter((member) => follows(member, member));
    if (leader === undefined) throw new Error('expected a leader');
    for (const member of devices) expect(follows(member, leader)).toBe(true);
    expect(world.network.openLinks('Ben')).toHaveLength(3);
    expect(world.network.openLinks('Chloe')).toHaveLength(3);
  });

  it("SC-28, SC-12: an app of maximum 3, a session of two split, each group admitting a newcomer: once the groups are linked again, the other group's newcomer is refused, shows `fullAfterMerge` and has left, the three others follow one leader and show the kept branch's app state", async () => {
    const world = new FakeWorld();
    const [ana, ben] = await testAppSession(world, 2, 1, 3);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    split(world, ['Ana'], ['Ben']);
    await world.pass(10_000);
    const chloe = device(world, 'Chloe', 3, 1, 3);
    const dan = device(world, 'Dan', 4, 1, 3);
    await joinThrough(ana, chloe, 'Chloe');
    await joinThrough(ben, dan, 'Dan');
    await world.pass(HEARTBEAT_INTERVAL);
    expect([chloe, dan].every((member) => member.logic.replica !== undefined)).toBe(true);

    world.network.carryAgain('Ana', 'Ben');
    await world.pass(10_000);
    const devices = [ana, ben, chloe, dan];
    const [refused, ...others] = devices.toSorted(
      (a, b) => Number(b.logic.replica === undefined) - Number(a.logic.replica === undefined),
    );
    if (refused === undefined) throw new Error('expected a device');
    expect([chloe, dan]).toContain(refused);
    expect(refused.logic.replica).toBeUndefined();
    expect(refused.shown()).toMatchObject({
      screen: 'explained',
      handshake: { failure: 'fullAfterMerge', max: 3 },
    });
    const [kept] = others.filter((member) => follows(member, member));
    if (kept === undefined) throw new Error('expected a leader');
    for (const member of others) {
      expect(follows(member, kept)).toBe(true);
      expect(member.shown().appState).toEqual(kept.shown().appState);
      expect(member.shown().participants).toHaveLength(3);
    }
  });

  it('SC-28: three groups of one, and three groups of which two have two members, meet at once over links that stayed open: they merge pair by pair, every merge decided on a pair and started only by a leader smaller than every live leader that it hears, so that no summary meets a merge under way and none goes again, and the session ends with one leader that every device follows (P-PAIR-11)', async () => {
    const splits = [
      [['Ana'], ['Ben'], ['Chloe']],
      [['Ana', 'Ben'], ['Chloe', 'Dan'], ['Eve']],
    ];
    const resent: number[] = [];
    for (const groups of splits) {
      const world = new FakeWorld();
      const devices = await testAppSession(world, groups.flat().length);
      const pairs = groups.flatMap((one, at) => groups.slice(at + 1).map((other) => [one, other]));
      for (const [one = [], other = []] of pairs) split(world, one, other);
      await world.pass(10_000);
      expect(devices.filter((member) => follows(member, member))).toHaveLength(3);

      const summaries = ownSummaries(world, devices);
      for (const [one = [], other = []] of pairs) carryAgain(world, one, other);
      await world.pass(30_000);
      // Every summary names its partner: each merge pairs two leaders.
      expect(summaries().every(({ to }) => typeof to === 'string')).toBe(true);
      // Only the smallest live leader starts: no summary goes again SILENCE_TIMEOUT later.
      resent.push(
        summaries().filter(({ at, leader }) =>
          summaries().some((one) => one.leader === leader && at - one.at >= SILENCE_TIMEOUT),
        ).length,
      );
      const leaders = devices.filter((member) => follows(member, member));
      expect(leaders).toHaveLength(1);
      const [leader] = leaders;
      if (leader === undefined) throw new Error('expected a leader');
      for (const member of devices) {
        expect(follows(member, leader)).toBe(true);
        expect(listed(member).every(([, connected]) => connected)).toBe(true);
      }
    }
    expect(resent).toEqual([0, 0]);
  });

  it("SC-28: a merge whose kept leader, a new leader still catching up, has a follower with a longer log: it catches up from that follower first, and the merge `Snapshot` that the other group gets holds the follower's entries; and, the kept leader silenced (`silence`) while it catches up, the other group abandons the merge `SILENCE_TIMEOUT` after its last message, keeps its own log and leads an epoch of its own above the merge's, the kept group's new leader catches up from its own branch only, and the groups merge by D-15, the follower's entries kept", async () => {
    /**
     * Dan split from the others; Ana's action reaches Chloe, not Ben, and Ana
     * goes silent: Ben leads, Chloe's EpochAck lost, and while he still
     * catches up the split ends for his group, which meets Dan's.
     */
    async function keptWhileCatchingUp(world: FakeWorld, chloesEntries: boolean) {
      const [ana, ben, chloe, dan] = four(await testAppSession(world, 4));
      split(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
      await world.pass(10_000);
      world.network.drop('Ana', 'Ben', ['Entry']);
      ana.logic.proposeAction({ by: 'Ana' });
      await world.settle();
      world.network.silence('Ana');
      world.network.drop('Chloe', 'Ben', ['EpochAck']);
      while (!follows(ben, ben)) await world.pass(100);
      world.network.carryAgain('Chloe', 'Ben');
      if (!chloesEntries) world.network.drop('Chloe', 'Ben', ['Entries']);
      const before = kinds(ben).length;
      const danLast = dan.logic.replica?.session.last;
      if (danLast === undefined) throw new Error('expected a replica');
      expect(appliedActions(ben)).toEqual([]);
      expect(appliedActions(chloe)).toEqual([{ by: 'Ana' }]);
      world.network.carryAgain('Ben', 'Dan');
      world.network.carryAgain('Chloe', 'Dan');
      return { ben, chloe, dan, before, danLast };
    }

    const world = new FakeWorld();
    const { ben, chloe, dan, before } = await keptWhileCatchingUp(world, true);
    await world.pass(10_000);
    // Ben fetched Chloe's entries before he numbered Dan rejoined: Dan shows Ana's action.
    expect(kinds(ben).slice(before, before + 2)).toEqual(['action', 'participantRejoined']);
    for (const member of [ben, chloe, dan]) {
      expect(follows(member, ben)).toBe(true);
      expect(epochOf(member)).toBe(3);
      expect(appliedActions(member)).toEqual([{ by: 'Ana' }]);
    }

    // Ben goes silent while he waits for Chloe's entries: Dan abandons the merge and leads.
    const other = new FakeWorld();
    const kept = await keptWhileCatchingUp(other, false);
    while (epochOf(kept.ben) !== 3) await other.pass(100);
    expect(kinds(kept.ben).slice(kept.before)).toEqual([]);
    const fromDan = envelopesSentBy(kept.dan);
    other.network.silence('Ben');
    const own = (t: string) => fromDan().filter((one) => one.t === t && one.from === one.self);
    // Dan abandons the merge SILENCE_TIMEOUT after Ben's last message, and leads an epoch of his own.
    await other.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL);
    expect(own('EpochStarted')).toEqual([]);
    await other.pass(2 * HEARTBEAT_INTERVAL);
    const [started] = own('EpochStarted');
    expect(started?.e).toBeGreaterThan(3);
    expect(started?.body['members']).toEqual([started?.from]);
    // His summary, as the leader of his own group, has his own log.
    const [summary] = own('GroupSummary');
    expect(summary?.body['lastSequence']).toBe(kept.danLast.n);
    expect(summary?.body['history']).toContainEqual(
      expect.objectContaining({
        epoch: kept.danLast.entryEpoch.epoch.number,
        leader: summary?.from,
      }),
    );
    // Chloe leads the kept group from her own branch; the two groups merge by D-15, Ana's action kept.
    await other.pass(15_000);
    const [leader] = [kept.chloe, kept.dan].filter((member) => follows(member, member));
    if (leader === undefined) throw new Error('expected a leader');
    for (const member of [kept.chloe, kept.dan]) {
      expect(follows(member, leader)).toBe(true);
      expect(appliedActions(member)).toEqual([{ by: 'Ana' }]);
    }
  });
  for (const [how, vanish] of [
    ['falls silent', (world: FakeWorld, _ana: Device) => world.network.silence('Ana')],
    ['hides its page (`Away`)', (_world: FakeWorld, ana: Device) => ana.visibility.hide()],
    ['leaves (`Leave`)', (_world: FakeWorld, ana: Device) => ana.logic.leave()],
  ] as const) {
    it(`SC-28: a follower whose part of a merge kept its own leader's branch, its leader's merge \`EpochStarted\` lost, ends its part when that leader ${how} and it no longer follows it: its \`Heartbeat\`s name no partner in \`merging\`, and the three others end with one leader (P-KEPTFOLLOWER-02)`, async () => {
      const world = new FakeWorld();
      const { ana, ben, chloe, dan } = await keptForBenWithoutEpochStarted(world);
      vanish(world, ana);
      await world.pass(SILENCE_TIMEOUT * 4);
      const sent = envelopesSentBy(ben);
      await world.pass(SILENCE_TIMEOUT * 10);
      const beats = sent().filter(({ t, from, self }) => t === 'Heartbeat' && from === self);
      expect(beats.length).toBeGreaterThan(0);
      expect(beats.every(({ body }) => body['merging'] === undefined)).toBe(true);
      expect(oneLeader([ben, chloe, dan])).toBe(true);
    });
  }

  it("SC-28: a follower whose part of a merge kept its own leader's branch, cut off from every other device at once, is told neither that it is connected again nor that it could not link again (P-KEPTFOLLOWER-02)", async () => {
    const world = new FakeWorld();
    const { ben } = await keptForBenWithoutEpochStarted(world);
    world.network.silence('Ana');
    split(world, ['Ben'], ['Chloe', 'Dan']);
    await world.pass(SILENCE_TIMEOUT * 4);
    expect(codes(ben)).not.toContain('connectedAgain');
    expect(codes(ben)).not.toContain('notLinkedAgain');
  });

  it.each([
    ['Ana and Ben', true],
    ['Chloe and Dan', false],
  ])(
    "SC-28: two groups of two meet, the merge keeping %s's branch, its `EpochStarted` lost on its way to the kept group's follower: that follower asks its leader for it again with `ResyncRequest`, and within `HEARTBEAT_INTERVAL` of the decision every device follows the kept leader in the merge's epoch with the same log (P-KEPTFOLLOWER-01)",
    async (_kept, keptIsAnas) => {
      const world = new FakeWorld();
      const { devices, kept, follower, followerName } = await keptFollowerWithoutEpochStarted(
        world,
        keptIsAnas,
      );
      for (const from of NAMES.slice(0, 4)) world.network.carryAgain(from, followerName);
      const fromFollower = typesReceived(kept, follower);
      await world.pass(HEARTBEAT_INTERVAL);
      expect(fromFollower()).toContain('ResyncRequest');
      for (const member of devices) {
        expect(follows(member, kept)).toBe(true);
        expect(epochOf(member)).toBe(3);
        expect(lastOf(member)).toEqual(lastOf(kept));
        expect(appliedActions(member)).toEqual([{ by: keptIsAnas ? 'Ben' : 'Dan' }]);
      }
    },
  );

  it("SC-28: the kept group's follower whose merge `EpochStarted` and every resend of it are lost does not elect within `JOIN_RETRY` of the kept leader's `Heartbeat` that ended its part; after it, the rule of a leader that resumed applies, it elects, and the groups merge again into one session (P-KEPTFOLLOWER-03, P-RESUME-04)", async () => {
    const world = new FakeWorld();
    const { devices, kept, follower } = await keptFollowerWithoutEpochStarted(world, true);
    // The kept leader's first Heartbeat in the merge's epoch ends the follower's part.
    await world.pass(HEARTBEAT_INTERVAL);
    await world.pass(JOIN_RETRY - HEARTBEAT_INTERVAL);
    expect(follows(follower, kept)).toBe(true);
    expect(epochOf(follower)).toBe(1);
    await world.pass(HEARTBEAT_INTERVAL * 3);
    expect(follows(follower, follower)).toBe(true);
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(oneLeader(devices)).toBe(true);
    for (const member of devices) {
      expect(epochOf(member)).toBe(epochOf(kept));
      expect(lastOf(member)).toEqual(lastOf(kept));
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
    }
  });

  it.each(
    [7, 8, 9, 10].flatMap((count) => [
      [count, 'Ana', 'discarded'],
      [count, 'Ben', 'kept'],
    ]),
  )(
    "SC-28: two devices split with their link open, %i members admitted then gone on %s's side during the split, its log then holding that many `participant-left` entries, its branch %s, Ben's being kept: once the link carries again, one session that Ben leads within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s, listing only Ana and Ben, both connected (P-LOG-07)",
    async (count, host) => {
      const world = new FakeWorld();
      const [ana, ben] = await testAppSession(world, 2);
      if (ana === undefined || ben === undefined) throw new Error('expected two devices');
      split(world, ['Ana'], ['Ben']);
      await world.pass(10_000);
      expect([follows(ana, ana), follows(ben, ben)]).toEqual([true, true]);
      const admitting = host === 'Ana' ? ana : ben;
      await admitThenGone(world, admitting, count);
      expect(kinds(admitting).filter((kind) => kind === 'participantLeft')).toHaveLength(count);
      carryAgain(world, ['Ana'], ['Ben']);
      await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
      expectOneSession([ana, ben], ben);
      for (const member of [ana, ben]) {
        expect(listed(member).toSorted(([a], [b]) => String(a).localeCompare(String(b)))).toEqual([
          ['Ana', true],
          ['Ben', true],
        ]);
      }
    },
  );

  it.each([6, 7, 8, 9])(
    "SC-26, SC-28: Ana, Ben and Chloe split, Ben alone, his branch kept by his action; on Ana's side %i members admitted then gone, then Chloe, a member before the split, leaves: once the link carries again, Ben applies her departure from the summary's `left`, and Ana and Ben alone are listed, both connected, within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s (P-LOG-07)",
    async (count) => {
      const { world, ana, ben } = await chloeLeavesAnasSide(count, 'last');
      carryAgain(world, ['Ana', 'Chloe'], ['Ben']);
      await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
      expectOneSession([ana, ben], ben);
      for (const member of [ana, ben]) {
        expect(listed(member)).toEqual([
          ['Ben', true],
          ['Ana', true],
        ]);
      }
    },
  );

  it("SC-26, SC-28: as above, but Chloe leaves first and eight members admitted then gone follow her: her departure is not among the summary's latest eight in `left`, so Ben keeps her listed, disconnected, in the one session (P-LOG-07, the summary's bound)", async () => {
    const { world, ana, ben } = await chloeLeavesAnasSide(8, 'first');
    carryAgain(world, ['Ana', 'Chloe'], ['Ben']);
    await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
    expectOneSession([ana, ben], ben);
    for (const member of [ana, ben]) {
      expect(listed(member)).toEqual([
        ['Ben', true],
        ['Chloe', false],
        ['Ana', true],
      ]);
    }
  });

  it('SC-28: two leaders meet, the summary of the leader whose branch is discarded lost on its way to the other: its group, which has both summaries, abandons the merge `JOIN_RETRY` + `HEARTBEAT_INTERVAL` after its decision, told `notLinkedAgain`, and the groups merge again: one session within `JOIN_RETRY` + `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s of the links carrying again (P-VANISH-11)', async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben, chloe, dan] = four(devices);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    world.network.drop('Chloe', 'Ana', ['GroupSummary']);
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.carryAgain('Chloe', 'Ana');
    // The decision comes within HEARTBEAT_INTERVAL of the links carrying again.
    await world.pass(JOIN_RETRY);
    for (const member of [chloe, dan]) expect(codes(member)).not.toContain('notLinkedAgain');
    await world.pass(HEARTBEAT_INTERVAL);
    for (const member of [chloe, dan]) {
      expect(codes(member)).toContain('notLinkedAgain');
      expect(follows(member, chloe)).toBe(true);
    }
    expect(follows(ana, ana)).toBe(true);
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
    expectOneSessionWith(devices, ana, [{ by: 'Ben' }]);
  });

  it("SC-24, SC-28: the kept leader a returner that leads its group, Ben leading Chloe and Dan reads Ana's code, and Ana's summary lost on its way to him: Ben's second `JoinRequest`, `JOIN_RETRY` after the first, brings it again and the merge decides, Ana following Ben with Dan's action and told no `notLinkedAgain` (P-VANISH-11)", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben, , dan] = four(devices);
    await cutOff(world, ana);
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(follows(ben, ben)).toBe(true);
    dan.logic.proposeAction({ by: 'Dan' });
    await world.settle();
    world.network.restore('Ana');
    world.network.drop('Ana', 'Ben', ['GroupSummary']);
    const fromBen = typesReceived(ana, ben);
    await comeBack(world, ben, ana);
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.carryAgain('Ana', 'Ben');
    await world.pass(JOIN_RETRY + HEARTBEAT_INTERVAL);
    expect(fromBen().filter((type) => type === 'JoinRequest')).toHaveLength(2);
    expect(codes(ana)).not.toContain('notLinkedAgain');
    expectOneSessionWith(devices, ben, [{ by: 'Dan' }]);
  });

  it("SC-19, SC-28: two groups meet and Ana, the kept leader, hides her page while she catches up, her EpochAck from Ben lost: Ben's `EpochStarted` names her and she follows it, so Chloe and Dan, decided against their branch, abandon the merge at her `Heartbeat` naming Ben, told `notLinkedAgain`, and within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s after that the groups merge again into one session that Ben leads, with Ben's action (P-KEPTLEADER-07, P-VANISH-10)", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben, chloe, dan] = four(devices);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    const summaries = epochOf(ana) ?? 0;
    world.network.drop('Ben', 'Ana', ['EpochAck']);
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    for (let waited = 0; (epochOf(ana) ?? 0) <= summaries; waited += 50) {
      expect(waited).toBeLessThan(SILENCE_TIMEOUT);
      await world.pass(50);
    }
    for (const member of [chloe, dan]) expect(follows(member, ana)).toBe(true);
    ana.visibility.hide();
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(ana, ben)).toBe(true);
    for (const member of [chloe, dan]) {
      expect(follows(member, ana)).toBe(false);
      expect(codes(member)).toContain('notLinkedAgain');
    }
    await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
    expectOneSessionWith(devices, ben, [{ by: 'Ben' }]);
  });

  it("SC-28: Ana leads Ben and Chloe, Dan alone; the links carry again with Dan's summary lost on its way to Ana, so Ben and Chloe decide for her branch while she waits, and Dan falls silent: her merge ends undecided, and at her next `Heartbeat`, which names no partner, Ben and Chloe end their part, so a link between them that closes opens again within 3 × `HEARTBEAT_INTERVAL` (P-KEPTFOLLOWER-04)", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = four(await testAppSession(world, 4));
    split(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    carryAgain(world, ['Ana', 'Ben', 'Chloe'], ['Dan']);
    world.network.drop('Dan', 'Ana', ['GroupSummary']);
    await world.pass(HEARTBEAT_INTERVAL);
    world.network.silence('Dan');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    for (const member of [ana, ben, chloe]) expect(follows(member, ana)).toBe(true);
    const link = world.network.linkBetween('Ben', 'Chloe') ?? fail('expected a link');
    ben.transport.close(link);
    await world.pass(3 * HEARTBEAT_INTERVAL);
    expect(world.network.linkBetween('Ben', 'Chloe')).toBeDefined();
  });

  it("SC-28: two merges in a row, three groups: Chloe alone merges into Ana and Ben's group, Ana's merge `Snapshot` to her lost, then Dan, Eve and Fay, whose branch holds Fay's action, merge with them before Chloe has it, their `EpochStarted` and `Snapshot` to her lost too: Chloe abandons the first merge at Ana's `Heartbeat` naming Dan, told `notLinkedAgain`, and one session comes within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 2 × 4 s + `SILENCE_TIMEOUT` of the second meeting (P-VANISH-10)", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 6);
    const [ana, , chloe, dan, , fay] = six(devices);
    const first = ['Ana', 'Ben'];
    const second = ['Dan', 'Eve', 'Fay'];
    split(world, first, ['Chloe']);
    split(world, first, second);
    split(world, ['Chloe'], second);
    await world.pass(10_000);
    fay.logic.proposeAction({ by: 'Fay' });
    await world.settle();
    carryAgain(world, first, ['Chloe']);
    world.network.drop('Ana', 'Chloe', ['Snapshot']);
    await stepUntil(world, () => follows(chloe, ana), SILENCE_TIMEOUT);
    carryAgain(world, [...first, 'Chloe'], second);
    // carryAgain between these sides leaves Ana's drop to Chloe in place.
    for (const from of second) world.network.drop(from, 'Chloe', ['EpochStarted', 'Snapshot']);
    const waited = await stepUntil(world, () => follows(ana, dan), SILENCE_TIMEOUT);
    expect(follows(chloe, ana)).toBe(true);
    expect(codes(chloe)).not.toContain('notLinkedAgain');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(follows(chloe, ana)).toBe(false);
    expect(codes(chloe)).toContain('notLinkedAgain');
    for (const from of [...second, 'Ana']) world.network.carryAgain(from, 'Chloe');
    await world.pass(
      HEARTBEAT_INTERVAL +
        SILENCE_TIMEOUT +
        2 * 4000 +
        SILENCE_TIMEOUT -
        waited -
        HEARTBEAT_INTERVAL,
    );
    expectOneSessionWith(devices, dan, [{ by: 'Fay' }]);
  });

  it("SC-28: two groups of two meet, the merge keeping Ana's branch, and Ana's summary and merge `EpochStarted` both lost on their way to Ben: Ben, who sees Ana's `Heartbeat` above his epoch with no merge under way, sends her one `ResyncRequest`, follows the merge's epoch from her answer within `HEARTBEAT_INTERVAL`, never leads, is told no loss, keeps his place in the list and his action (L6, P-RESUME-04)", async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben] = four(devices);
    split(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    await world.pass(10_000);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan']);
    world.network.drop('Ana', 'Ben', ['GroupSummary', 'EpochStarted']);
    const fromBen = typesReceived(ana, ben);
    let led = false;
    await stepUntil(
      world,
      () => {
        led ||= follows(ben, ben);
        return (epochOf(ana) ?? 0) >= 3;
      },
      SILENCE_TIMEOUT,
    );
    world.network.carryAgain('Ana', 'Ben');
    for (let waited = 0; waited < HEARTBEAT_INTERVAL; waited += 50) {
      await world.pass(50);
      led ||= follows(ben, ben);
    }
    expect(led).toBe(false);
    for (const lost of ['actionsLost', 'actionsDiscarded', 'notLinkedAgain'])
      expect(codes(ben)).not.toContain(lost);
    expect(fromBen().filter((type) => type === 'ResyncRequest')).toHaveLength(1);
    expect(follows(ben, ana)).toBe(true);
    expect(epochOf(ben)).toBe(epochOf(ana));
    await world.pass(SILENCE_TIMEOUT);
    expect(oneLeader(devices)).toBe(true);
    for (const member of devices) {
      expect(lastOf(member)).toEqual(lastOf(ana));
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', true],
        ['Chloe', true],
        ['Dan', true],
      ]);
    }
  });

  it.each([
    ['above', 3, 1],
    ['below', 8, -1],
  ])(
    "SC-27, SC-28: Ana and Dan split from Ben with their links open; Ben admits Chloe, whose identifier is %s Ana's, then hides his page, so Chloe leads Ben and herself; Dan, then Chloe, numbers an action; once the links carry again, the leader with the smaller identifier starts the merge, so with Chloe's below, Ana takes the summary of Chloe, whom she does not know, as that of the leader that Ben's `Heartbeat` names (L1, P-PAIR-12), and within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s one session that Chloe leads keeps her branch, Dan told `actionsDiscarded`, not `actionsLost` (P-MEET-07)",
    async (_order, seed, order) => {
      const world = new FakeWorld();
      const ana = device(world, 'Ana', 1);
      const ben = device(world, 'Ben', 2);
      const dan = device(world, 'Dan', 4);
      ana.logic.createSession('test-app');
      ana.logic.setDisplayName('Ana');
      await world.settle();
      await joinThrough(ana, ben, 'Ben');
      await joinThrough(ana, dan, 'Dan');
      await world.pass(HEARTBEAT_INTERVAL);
      split(world, ['Ana', 'Dan'], ['Ben']);
      await world.pass(10_000);
      const chloe = device(world, 'Chloe', seed);
      await joinThrough(ben, chloe, 'Chloe');
      expect(idOf(chloe).compare(idOf(ana))).toBe(order);
      expect(listed(ana).map(([name]) => name)).not.toContain('Chloe');
      expect(world.network.linkBetween('Ana', 'Chloe')).toBeUndefined();
      await world.pass(HEARTBEAT_INTERVAL);
      ben.visibility.hide();
      await world.pass(SILENCE_TIMEOUT + 3 * HEARTBEAT_INTERVAL);
      expect([follows(ben, chloe), follows(chloe, chloe)]).toEqual([true, true]);
      dan.logic.proposeAction({ by: 'Dan' });
      await world.settle();
      await world.pass(HEARTBEAT_INTERVAL);
      chloe.logic.proposeAction({ by: 'Chloe' });
      await world.settle();
      carryAgain(world, ['Ana', 'Dan'], ['Ben', 'Chloe']);
      await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
      expectOneSessionWith([ana, ben, chloe, dan], chloe, [{ by: 'Chloe' }]);
      expect(codes(dan)).toContain('actionsDiscarded');
      expect(codes(dan)).not.toContain('actionsLost');
    },
  );

  it.each([
    ['kept', MAX_LOG + 6, 1, ['Eve']],
    ['discarded', 1, MAX_LOG + 6, ['Dan', 'Eve']],
  ])(
    "SC-28, DR-15: Ana, Ben and Chloe split from Dan and Eve, minimum 2, after an action of Dan's; the %s branch numbers more than `MAX_LOG` entries, Ben numbering %i actions and Eve %i: once the links carry again, within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s one session that Ana leads keeps her group's branch (D-15), and only %j are told `actionsDiscarded`: Eve for her own actions, Dan, whose action before the fork is kept, only when the action kept with his base comes after the fork (L2, P-DISCARD-05)",
    async (_branch, bens, eves, told) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 5, 2);
      const [ana, ben, , , eve] = devices;
      if (ana === undefined || ben === undefined || eve === undefined)
        fail('expected five devices');
      devices[3]?.logic.proposeAction('before');
      await world.settle();
      split(world, ['Ana', 'Ben', 'Chloe'], ['Dan', 'Eve']);
      await world.pass(10_000);
      for (let k = 0; k < bens; k += 1) ben.logic.proposeAction(`Ben ${k}`);
      for (let k = 0; k < eves; k += 1) eve.logic.proposeAction(`Eve ${k}`);
      await world.settle();
      await world.pass(HEARTBEAT_INTERVAL);
      const longest = Math.max(
        ...devices.map((member) => member.logic.replica?.session.log.length ?? 0),
      );
      expect(longest).toBe(MAX_LOG);
      carryAgain(world, ['Ana', 'Ben', 'Chloe'], ['Dan', 'Eve']);
      await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
      const kept = ['before', ...Array.from({ length: bens }, (_, k) => `Ben ${k}`)];
      expectOneSessionWith(devices, ana, kept);
      for (const member of devices) {
        const name = member.transport.name;
        expect([name, codes(member).includes('actionsDiscarded')]).toEqual([
          name,
          told.includes(name),
        ]);
        expect(codes(member)).not.toContain('actionsLost');
      }
    },
  );

  it("SC-28, DR-15: three phones, Chloe's split from Ana and Ben (the fork) after an action of her own; Ben reloads his page, Ana numbers one, and Ben comes back through her code, adopting her merge `Snapshot`, so his history goes through it; Ana is split from both and Ben leads; Chloe comes back through Ben's code: one session that Ben leads keeps his branch with Chloe's action from before the fork, and Chloe is not told `actionsDiscarded`, the fork point being the exact fork (L2, P-FORK-04)", async () => {
    const world = new FakeWorld();
    const [ana, first, chloe] = await testAppSession(world, 3);
    if (ana === undefined || first === undefined || chloe === undefined)
      fail('expected three devices');
    chloe.logic.proposeAction('Chloe before');
    ana.logic.proposeAction('Ana before');
    await world.settle();
    await world.pass(HEARTBEAT_INTERVAL);
    split(world, ['Chloe'], ['Ana', 'Ben']);
    await world.pass(3 * SILENCE_TIMEOUT);
    expect(follows(chloe, chloe)).toBe(true);
    const ben = reload(world, first, 'Ben', 101);
    await ben.logic.resumeAfterReload();
    // Ana numbers after Ben's reload, so that her branch is kept and Ben adopts her merge `Snapshot`.
    ana.logic.proposeAction('Ana after');
    await world.settle();
    const fromAna = typesReceived(ben, ana);
    await comeBackLinked(world, ben, ana);
    expect(fromAna()).toContain('Snapshot');
    await world.pass(2 * HEARTBEAT_INTERVAL);
    split(world, ['Ana'], ['Ben', 'Chloe']);
    await world.pass(3 * SILENCE_TIMEOUT);
    expect(follows(ben, ben)).toBe(true);
    carryAgain(world, ['Chloe'], ['Ben']);
    await comeBackLinked(world, chloe, ben);
    expectOneSession([ben, chloe], ben);
    for (const member of [ben, chloe]) {
      expect(appliedActions(member)).toEqual(['Ana before', 'Chloe before', 'Ana after']);
    }
    expect(codes(chloe)).not.toContain('actionsDiscarded');
  });

  it.each([2500, 3500, 6000])(
    "SC-28: Ana leads Ben, and the leader of Chloe, Dan and Eve is heard by Ben only, one way; %i ms later that leader's group stops hearing it and elects another, then hears it again, and it follows the new leader; once every link carries again, Ana sends that former leader no summary, and within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 s one leader is left (F5, P-MEET-02)",
    async (shift) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 5);
      const [ana, ben, ...rest] = devices;
      if (ana === undefined || ben === undefined) fail('expected five devices');
      split(world, ['Ana', 'Ben'], ['Chloe', 'Dan', 'Eve']);
      await world.pass(10_000);
      const former = rest.find((member) => follows(member, member)) ?? fail('expected a leader');
      const name = former.transport.name;
      const summaries = ownSummaries(world, devices);
      // Ben hears the former leader while it leads; nothing of Ben's reaches it.
      world.network.carryAgain('Ben', name);
      world.network.drop('Ben', name);
      await world.pass(HEARTBEAT_INTERVAL + shift);
      const others = rest
        .filter((member) => member !== former)
        .map(({ transport }) => transport.name);
      for (const other of others) world.network.drop(name, other);
      await world.pass(SILENCE_TIMEOUT + 3 * HEARTBEAT_INTERVAL + shift);
      for (const other of others) world.network.carryAgain(name, other);
      await world.pass(shift);
      const next = rest.find((member) => member !== former && follows(member, member));
      expect(next !== undefined && follows(former, next)).toBe(true);
      const at = world.clock.now();
      carryAgain(world, ['Ana', 'Ben'], ['Chloe', 'Dan', 'Eve']);
      await world.pass(HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4000);
      const toFormer = summaries().filter(
        (sent) => sent.leader === shownIdOf(ana) && sent.to === shownIdOf(former) && sent.at >= at,
      );
      expect(toFormer).toEqual([]);
      expect(oneLeader(devices)).toBe(true);
    },
  );

  it.each([4, 5, 6, 8])(
    'SC-27, SC-28: %i devices, every link carrying nothing for 6, 10 and 30 s while it stays open, each device a group of one, at heartbeat phases 0, 130, 370, 610 and 850 ms, then every link carrying again: within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + (N − 1) × 4 s every device follows one leader in one epoch and lists every member connected, and that epoch is at most the highest when the links carry again plus N − 1 (F2, P-PAIR-11, P-SUMMARY-17)',
    async (count) => {
      const bound = HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + (count - 1) * 4000;
      for (const outage of [6000, 10_000, 30_000]) {
        for (const phase of [0, 130, 370, 610, 850]) {
          const world = new FakeWorld();
          const devices = await testAppSession(world, count);
          const names = NAMES.slice(0, count);
          await world.pass(HEARTBEAT_INTERVAL + phase);
          split(world, names, names);
          await world.pass(outage);
          expect(devices.every((member) => follows(member, member))).toBe(true);
          const highest = Math.max(...devices.map((member) => epochOf(member) ?? 0));
          carryAgain(world, names, names);
          const leader = () => devices.find((member) => follows(member, member));
          const one = () => {
            const first = leader();
            return (
              first !== undefined &&
              devices.every(
                (member) =>
                  follows(member, first) &&
                  epochOf(member) === epochOf(first) &&
                  listed(member).length === count &&
                  listed(member).every(([, connected]) => connected),
              )
            );
          };
          await stepUntil(world, one, bound);
          const final = epochOf(leader() ?? fail('expected a leader'));
          expect(final, `outage ${outage} ms, phase ${phase} ms`).toBeLessThanOrEqual(
            highest + count - 1,
          );
        }
      }
    },
    30_000,
  );

  it.each([
    ['Ana', 'Chloe', 'Ben', 'Dan', 'Eve'],
    ['Ana', 'Chloe', 'Eve', 'Dan', 'Ben'],
    ['Ben', 'Dan', 'Eve', 'Chloe', 'Ana'],
    ['Eve', 'Dan', 'Ben', 'Chloe', 'Ana'],
    ['Ana', 'Ben', 'Chloe', 'Dan', 'Eve'],
  ])(
    'SC-28: five groups of one in a chain %s, %s, %s, %s, %s, each leader hearing only its neighbours, the others through relays, at heartbeat phases 0 and 610 ms: within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 × 4 s + 2 × `JOIN_RETRY` every device follows one leader in one epoch and lists every member connected; in the first and fourth orders, a device decided on an older summary of a leader that then led another merge abandons at the `JOIN_RETRY` after its first `ResyncRequest`, without which they never are one session; the second and third were the slowest orders before P-SUMMARY-17, and the fifth is a chain in identifier order (F2, P-PAIR-10, P-PAIR-11, P-VANISH-12)',
    async (...order) => {
      for (const phase of [0, 610]) {
        const world = new FakeWorld();
        const devices = await testAppSession(world, 5);
        const names = NAMES.slice(0, 5);
        await world.pass(HEARTBEAT_INTERVAL + phase);
        split(world, names, names);
        await world.pass(10_000);
        expect(devices.every((member) => follows(member, member))).toBe(true);
        for (const [at, name] of order.entries()) {
          const next = order[at + 1];
          if (next !== undefined) world.network.carryAgain(name, next);
        }
        const bound = HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4 * 4000 + 2 * JOIN_RETRY;
        await stepUntil(world, () => oneSession(devices), bound);
      }
    },
    30_000,
  );

  it.each([
    ['Ana', 'Eve', 'Fay', 'Dan', 'Ben', 'Chloe'],
    ['Chloe', 'Ben', 'Dan', 'Fay', 'Eve', 'Ana'],
  ])(
    "SC-28: six groups of one in a chain %s, %s, %s, %s, %s, %s, each leader hearing only its neighbours, at heartbeat phases 0 and 610 ms: two leaders that each kept their own branch of one merge, decided on summaries of one epoch listing different members, do not merge again on the other's summary of that epoch, and within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 5 × 4 s + 2 × `JOIN_RETRY` every device follows one leader in one epoch and lists every member connected; without P-PAIR-13 they merge again and again without end, and without P-VANISH-12 a device decided on an older summary waits for good (F2, P-PAIR-13, P-VANISH-12)",
    async (...order) => {
      for (const phase of [0, 610]) {
        const world = new FakeWorld();
        const devices = await testAppSession(world, 6);
        const names = NAMES.slice(0, 6);
        await world.pass(HEARTBEAT_INTERVAL + phase);
        split(world, names, names);
        await world.pass(10_000);
        expect(devices.every((member) => follows(member, member))).toBe(true);
        capSends(devices, 20_000);
        for (const [at, name] of order.entries()) {
          const next = order[at + 1];
          if (next !== undefined) world.network.carryAgain(name, next);
        }
        const bound = HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 5 * 4000 + 2 * JOIN_RETRY;
        await stepUntil(world, () => oneSession(devices), bound);
      }
    },
    30_000,
  );

  it('SC-28: five groups in a chain Ana, Chloe, Ben, Dan, Eve, Eve with a follower, Fay, each leader hearing only its neighbours, at heartbeat phases 0 and 610 ms: Eve, decided on an older summary of a leader that then led another merge, abandons at the `JOIN_RETRY` after its first `ResyncRequest` and leads an epoch of its own, Fay following it, and within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 4 × 4 s + 2 × `JOIN_RETRY` every device follows one leader in one epoch and lists all six connected (F2, P-VANISH-02, P-VANISH-12)', async () => {
    for (const phase of [0, 610]) {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 6);
      const groups = [['Ana'], ['Ben'], ['Chloe'], ['Dan'], ['Eve', 'Fay']];
      await world.pass(HEARTBEAT_INTERVAL + phase);
      for (const one of groups)
        for (const other of groups) if (one !== other) split(world, one, other);
      await world.pass(10_000);
      expect(devices.filter((member) => follows(member, member))).toHaveLength(5);
      const order = ['Ana', 'Chloe', 'Ben', 'Dan', 'Eve'];
      for (const [at, name] of order.entries()) {
        const next = order[at + 1];
        if (next !== undefined) world.network.carryAgain(name, next);
      }
      const bound = HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 4 * 4000 + 2 * JOIN_RETRY;
      await stepUntil(world, () => oneSession(devices), bound);
    }
  }, 30_000);

  it.each([
    [[1, 2, 3], 'falls silent'],
    [[1, 2, 3], 'reloads its page'],
    [[2, 2, 4], 'falls silent'],
    [[2, 2, 4], 'reloads its page'],
  ])(
    "SC-28: groups of %j meet at once over open links, at heartbeat phases 0, 370 and 850 ms, and 0, 1 and 3 s later the last device still leading %s, the largest group's leader before the merges or between two of them, the whole session's after the last: the others are one session within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 2 × 4 s + `SILENCE_TIMEOUT` + 4 s, and a device that reloaded comes back through a code (F2, P-SUMMARY-17)",
    async (sizes, event) => {
      const count = sizes.reduce((sum, size) => sum + size, 0);
      const bound = HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 2 * 4000 + SILENCE_TIMEOUT + 4000;
      for (const phase of [0, 370, 850]) {
        for (const after of [0, 1000, 3000]) {
          const world = new FakeWorld();
          const devices = await testAppSession(world, count);
          const names = NAMES.slice(0, count);
          const groups = sizes.map((size, at) => {
            const start = sizes.slice(0, at).reduce((sum, one) => sum + one, 0);
            return names.slice(start, start + size);
          });
          await world.pass(HEARTBEAT_INTERVAL + phase);
          for (const one of groups)
            for (const other of groups) if (one !== other) split(world, one, other);
          await world.pass(10_000);
          expect(devices.filter((member) => follows(member, member))).toHaveLength(3);
          for (const one of groups)
            for (const other of groups) if (one !== other) carryAgain(world, one, other);
          await world.pass(after);
          const leading = devices.filter((member) => follows(member, member));
          const hit = leading.at(-1) ?? fail('expected a leader');
          const rest = devices.filter((member) => member !== hit);
          let back: Device | undefined;
          if (event === 'falls silent') world.network.silence(hit.transport.name);
          else {
            back = reload(world, hit, hit.transport.name, 300 + phase + after);
            await back.logic.resumeAfterReload();
          }
          await stepUntil(world, () => oneSession(rest, false), bound);
          if (back !== undefined) {
            const leader =
              rest.find((member) => follows(member, member)) ?? fail('expected a leader');
            await comeBackLinked(world, back, leader);
            await world.pass(2 * HEARTBEAT_INTERVAL);
          }
          // Everyone, the device that reloaded back through a code, is one session.
          expect(oneSession(back === undefined ? rest : [...rest, back], back !== undefined)).toBe(
            true,
          );
        }
      }
    },
    30_000,
  );

  it('SC-28: two groups of two, Ana hearing nothing of her follower, merge while what the kept leader sends the other is lost, then all it sends for 10 s; the other leader, still leading its epoch, readmits its follower and names it in a summary of that epoch: the kept leader, having heard that leader still leading the epoch of the summary that it merged, takes that summary, and within `HEARTBEAT_INTERVAL` + 4 s every device follows one leader in one epoch (P-PAIR-13)', async () => {
    const world = new FakeWorld();
    const devices = await testAppSession(world, 4);
    const [ana, ben, chloe, dan] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
      throw new Error('expected four devices');
    }
    await world.pass(HEARTBEAT_INTERVAL);
    split(world, ['Ana', 'Chloe'], ['Ben', 'Dan']);
    await world.pass(12_000);
    expect([follows(chloe, ana), follows(dan, ben)]).toEqual([true, true]);
    world.network.drop('Chloe', 'Ana');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    world.network.carryAgain('Ben', 'Ana');
    world.network.drop('Ben', 'Ana', ['GroupSummary', 'EpochStarted', 'Snapshot', 'Entry']);
    await world.pass(HEARTBEAT_INTERVAL);
    // Ben kept his branch; Ana decided nothing and still leads her epoch.
    expect([follows(ben, ben), follows(ana, ana), epochOf(ana)]).toEqual([true, true, 1]);
    world.network.drop('Ben', 'Ana');
    await world.pass(10_000);
    world.network.carryAgain('Chloe', 'Ana');
    await world.pass(6000);
    world.network.carryAgain('Ben', 'Ana');
    const waited = await stepUntil(
      world,
      () => oneSession(devices, false),
      HEARTBEAT_INTERVAL + 4000,
    );
    expect(waited).toBeLessThanOrEqual(HEARTBEAT_INTERVAL);
  });

  it.each([0, 370, 850])(
    'SC-28: three groups, Ana alone, Chloe leading Dan, Ben alone, at heartbeat phase %i ms: only the links between Chloe and Ben and between Dan and Ana carry again, so that Chloe hears of Ana only through Dan, his `GroupSeen` and what he relays: within `HEARTBEAT_INTERVAL` + `SILENCE_TIMEOUT` + 2 × 4 s the four are one session (F2, P-PAIR-10, P-PAIR-11)',
    async (phase) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 4);
      const [, ben, chloe, dan] = four(devices);
      await world.pass(HEARTBEAT_INTERVAL + phase);
      split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
      split(world, ['Ben'], ['Chloe', 'Dan']);
      await world.pass(10_000);
      expect([follows(ben, ben), follows(chloe, chloe), follows(dan, chloe)]).toEqual([
        true,
        true,
        true,
      ]);
      const fromDan = typesReceived(chloe, dan);
      world.network.carryAgain('Chloe', 'Ben');
      world.network.carryAgain('Dan', 'Ana');
      await stepUntil(
        world,
        () => oneSession(devices),
        HEARTBEAT_INTERVAL + SILENCE_TIMEOUT + 2 * 4000,
      );
      expect(fromDan()).toContain('GroupSeen');
    },
  );

  it.each([0, 370, 850])(
    'SC-28: as above, but the link between Dan and Ana carries only from Ana, so that she hears none of the others, at heartbeat phase %i ms: Chloe and Ben, Ana the smallest leader that each hears, wait for her as long as that link carries, 30 s here, and once it closes, as the transport closes a link that carries one way, they are one session within `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` + 4 s, Ana leading alone (F2, P-PAIR-11, P-PAIR-14)',
    async (phase) => {
      const world = new FakeWorld();
      const devices = await testAppSession(world, 4);
      const [ana, ben, chloe, dan] = four(devices);
      await world.pass(HEARTBEAT_INTERVAL + phase);
      split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
      split(world, ['Ben'], ['Chloe', 'Dan']);
      await world.pass(10_000);
      world.network.carryAgain('Dan', 'Ana');
      world.network.drop('Dan', 'Ana');
      await world.pass(SILENCE_TIMEOUT);
      world.network.carryAgain('Chloe', 'Ben');
      await world.pass(30_000);
      expect([follows(ben, ben), follows(chloe, chloe), follows(dan, chloe)]).toEqual([
        true,
        true,
        true,
      ]);
      dan.transport.close(world.network.linkBetween('Dan', 'Ana') ?? fail('expected a link'));
      await stepUntil(
        world,
        () => oneSession([ben, chloe, dan], false),
        SILENCE_TIMEOUT + HEARTBEAT_INTERVAL + 4000,
      );
      expect(follows(ana, ana)).toBe(true);
    },
  );

  it.each([0, 370, 850])(
    'SC-28: two groups, Ana alone, Chloe leading Dan, at heartbeat phase %i ms: the link between Dan and Ana carries again both ways and the one between Chloe and Ana only toward Ana, so that Ana, the smaller, sends her summary to Chloe over that link and it is lost: they stay two groups as long as that link carries, 30 s here, and once it closes they are one session within `SILENCE_TIMEOUT` + `HEARTBEAT_INTERVAL` + 4 s (F2, P-PAIR-11, P-PAIR-14)',
    async (phase) => {
      const world = new FakeWorld();
      const [ana, , chloe, dan] = four(await testAppSession(world, 4));
      await world.pass(HEARTBEAT_INTERVAL + phase);
      split(world, ['Ana'], ['Ben', 'Chloe', 'Dan']);
      split(world, ['Ben'], ['Chloe', 'Dan']);
      await world.pass(10_000);
      world.network.carryAgain('Dan', 'Ana');
      world.network.carryAgain('Chloe', 'Ana');
      world.network.drop('Ana', 'Chloe');
      await world.pass(30_000);
      expect([follows(ana, ana), follows(chloe, chloe), follows(dan, chloe)]).toEqual([
        true,
        true,
        true,
      ]);
      ana.transport.close(world.network.linkBetween('Ana', 'Chloe') ?? fail('expected a link'));
      await stepUntil(
        world,
        () => oneSession([ana, chloe, dan], false),
        SILENCE_TIMEOUT + HEARTBEAT_INTERVAL + 4000,
      );
    },
  );
});
