import { HEARTBEAT_INTERVAL, JOIN_RETRY, LINK_OPEN_TIMEOUT, SILENCE_TIMEOUT } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  code,
  comeBack,
  type Device,
  device,
  disconnect,
  fragment,
  join,
  read,
  reload,
} from './devices.ts';

const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan'];

/**
 * The first of the names creates a session of the test app with these
 * limits, and the others join it in that order, each through a QR handshake
 * with the first.
 */
async function sessionOf(world: FakeWorld, count: number, min = 1, max = 8): Promise<Device[]> {
  const devices = NAMES.slice(0, count).map((name, at) => device(world, name, at + 1, min, max));
  const [leader, ...newcomers] = devices;
  if (leader === undefined) throw new Error('expected a device');
  leader.logic.createSession('test-app');
  leader.logic.setDisplayName(NAMES[0] ?? '');
  await world.settle();
  for (const [at, newcomer] of newcomers.entries()) {
    await join(world, leader, newcomer, NAMES[at + 1] ?? '');
  }
  // The forwarded handshakes link every pair.
  await world.pass(HEARTBEAT_INTERVAL);
  return devices;
}

/** The display names as the device lists them, each with whether it shows it connected. */
const listed = (member: Device) =>
  member.shown().participants.map(({ displayName, connected }) => [displayName, connected]);

/** The actions of the app state that the device shows. */
function appliedActions(member: Device): unknown {
  const state = member.shown().appState;
  return typeof state === 'object' && state !== null
    ? Object.entries(state).find(([key]) => key === 'actions')?.[1]
    : undefined;
}

/** Whether the device follows that participant as its leader. */
function follows(member: Device, leader: Device): boolean {
  const self = leader.logic.replica?.self;
  return self !== undefined && member.logic.replica?.session.leader.equals(self) === true;
}

const codes = (member: Device) => member.shown().messages.map((message) => message.code);

describe('Disconnection and return', () => {
  it('SC-22: the other participants are told that a participant is disconnected', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await disconnect(world, ben, 'Ben');
    for (const member of [ana, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', false],
        ['Chloe', true],
      ]);
      expect(member.shown().messages.at(-1)).toMatchObject({
        code: 'participantDisconnected',
        values: { name: 'Ben' },
      });
    }
  });

  it('SC-24: a disconnected participant resumes through a QR handshake with any participant: a link with every other member, the current app state, and the same display name everywhere', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await disconnect(world, ben, 'Ben');
    ana.logic.proposeAction('one');
    chloe.logic.proposeAction('two');
    await world.settle();
    await comeBack(world, ben, chloe);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(follows(ben, ana)).toBe(true);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(false);
    expect(appliedActions(ben)).toEqual(['one', 'two']);
    expect(codes(ben)).toContain('connectedAgain');
    expect(codes(ben)).not.toContain('actionsDiscarded');
    for (const member of [ana, ben, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
    for (const member of [ana, chloe]) {
      expect(member.shown().messages.at(-1)).toMatchObject({
        code: 'participantBack',
        values: { name: 'Ben' },
      });
    }
    expect(chloe.shown().screen).toBe('session');
  });

  it('DR-03, SC-23: a participant cut off long enough to number `participant-disconnected` alone, as the leader of its group of one, keeps its pending proposal and has it applied once after its return, with no "actions discarded"', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3, 2);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    world.network.drop('Ben', 'Ana', ['ProposeAction']);
    world.network.drop('Ben', 'Chloe', ['ProposeAction']);
    ben.logic.proposeAction('kept');
    await world.settle();
    await disconnect(world, ben, 'Ben');
    world.network.restore('Ben');
    // Alone below the app's minimum, its group of one numbered no action.
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.session.log.map(({ kind }) => kind)).toContain(
      'participantDisconnected',
    );
    expect(ben.logic.replica?.pending?.payload).toBe('kept');
    await comeBack(world, ben, ana);
    for (const member of [ana, ben, chloe]) expect(appliedActions(member)).toEqual(['kept']);
    expect(codes(ben)).not.toContain('actionsDiscarded');
    expect(ben.logic.replica?.pending).toBeUndefined();
  });

  it('SC-23, SC-24: in a session of two, both devices disconnected from each other, one shows its code through "Invite someone" in a full session and the other reads it: the reader comes back, keeps its place, both show the current app state, and the state ends on both devices', async () => {
    const world = new FakeWorld();
    const [ana, ben] = await sessionOf(world, 2, 1, 2);
    if (ana === undefined || ben === undefined) throw new Error('devices');
    ana.logic.proposeAction('before');
    await world.settle();
    await disconnect(world, ben, 'Ben');
    for (const member of [ana, ben]) expect(member.shown().disconnected).toBe(true);
    await comeBack(world, ben, ana);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, ben]) {
      expect(member.shown().disconnected).toBe(false);
      expect(member.shown().screen).toBe('session');
      expect(codes(member)).toContain('connectedAgain');
      expect(appliedActions(member)).toEqual(['before']);
      expect(member.shown().participants.map(({ connected }) => connected)).toEqual([true, true]);
      expect(member.logic.replica?.session.members).toHaveLength(2);
    }
    expect(follows(ana, ben) || follows(ben, ana)).toBe(true);
    expect(follows(ana, ben) && follows(ben, ben)).toBe(follows(ana, ben));
  });

  it('SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader, the same list on every device, the returner last (three devices)', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    for (const action of ['one', 'two']) {
      await disconnect(world, ben, 'Ben');
      ana.logic.proposeAction(action);
      await world.settle();
      await comeBack(world, ben, ana);
      await world.pass(JOIN_RETRY);
    }
    for (const member of [ana, ben, chloe]) {
      expect(member.shown().screen).toBe('session');
      expect(member.shown().disconnected).toBe(false);
      expect(follows(member, ana)).toBe(true);
      expect(appliedActions(member)).toEqual(['one', 'two']);
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
  });

  for (const [first, second] of [
    ['Ben', 'Ben'],
    ['Ben', 'Ana'],
    ['Ana', 'Ben'],
    ['Ana', 'Ana'],
  ] as const) {
    it(`SC-24: a participant that comes back a second time, after a new disconnection, through the same kept leader: a new merge starts, and the session ends with one leader and the same list on every device (two devices, ${first} then ${second} reading the code)`, async () => {
      const world = new FakeWorld();
      const [ana, ben] = await sessionOf(world, 2, 1, 2);
      if (ana === undefined || ben === undefined) throw new Error('devices');
      const byName = { Ana: [ana, ben], Ben: [ben, ana] } as const;
      for (const [at, reader] of [first, second].entries()) {
        // An action before each disconnection, which every merge keeps.
        ana.logic.proposeAction(`action ${at}`);
        await world.settle();
        await disconnect(world, ben, 'Ben');
        const [returner, shower] = byName[reader];
        await comeBack(world, returner, shower);
        await world.pass(JOIN_RETRY);
      }
      const leaders = [ana, ben].filter((member) => follows(member, member));
      expect(leaders).toHaveLength(1);
      for (const member of [ana, ben]) {
        expect(member.shown().screen).toBe('session');
        expect(member.shown().disconnected).toBe(false);
        expect(member.shown().participants.map(({ connected }) => connected)).toEqual([true, true]);
        expect(appliedActions(member)).toEqual(['action 0', 'action 1']);
      }
    });
  }

  it("SC-23, SC-24: with three devices, a returner whose kept leader's link closes before its `EpochStarted` and `Snapshot` arrive abandons the merge, then comes back through the third device's code", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await disconnect(world, ben, 'Ben');
    world.network.drop('Ana', 'Ben', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBack(world, ben, ana);
    for (const link of world.network.openLinks('Ben')) ben.transport.close(link);
    world.network.restore('Ana');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(true);
    expect(codes(ben).at(-1)).toBe('notLinkedAgain');
    await world.pass(SILENCE_TIMEOUT);
    await comeBack(world, ben, chloe);
    await world.pass(JOIN_RETRY);
    for (const member of [ana, ben, chloe]) {
      expect(member.shown().disconnected).toBe(false);
      expect(follows(member, ana)).toBe(true);
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Chloe', true],
        ['Ben', true],
      ]);
    }
    expect(codes(ben)).toContain('connectedAgain');
  });

  it("SC-23, SC-24: a returner that receives the kept leader's `EpochStarted` but not its `Snapshot`, the kept leader then gone, abandons the merge at the kept leader's silence, before its election, starts an epoch of its own above the merge's and stays on `sc-23-disconnected`", async () => {
    const world = new FakeWorld();
    const [ana, ben] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined) throw new Error('devices');
    await disconnect(world, ben, 'Ben');
    world.network.drop('Ana', 'Ben', ['Snapshot']);
    await comeBack(world, ben, ana);
    const merge = ana.logic.replica?.session.epoch.number ?? 0;
    expect(follows(ben, ana)).toBe(true);
    world.network.silence('Ana');
    // Chloe too, whom Ben would otherwise meet as another group once he leads his own (SC-28).
    world.network.silence('Chloe');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ben.shown().screen).toBe('session');
    expect(ben.shown().disconnected).toBe(true);
    expect(codes(ben).at(-1)).toBe('notLinkedAgain');
    expect(codes(ben)).not.toContain('connectedAgain');
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.session.epoch.number).toBeGreaterThan(merge);
  });

  it("SC-23, SC-24: Ben and Chloe each alone, Chloe reads Ben's code, nothing of the merge reaches Ben and Chloe's link closes: Ben reads Ana's code at once, which abandons the decided merge, and Ana and Ben end with one leader, both connected and the same list", async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = await sessionOf(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    await disconnect(world, ben, 'Ben');
    await disconnect(world, chloe, 'Chloe');
    // Chloe's action alone keeps its branch against Ben's (D-15).
    chloe.logic.proposeAction('alone');
    await world.settle();
    world.network.drop('Chloe', 'Ben', ['EpochStarted', 'Snapshot', 'Entry']);
    await comeBack(world, chloe, ben);
    expect(follows(ben, ben)).toBe(true);
    for (const link of world.network.openLinks('Chloe')) chloe.transport.close(link);
    world.network.restore('Chloe');
    await comeBack(world, ben, ana);
    await world.pass(SILENCE_TIMEOUT + JOIN_RETRY + HEARTBEAT_INTERVAL);
    const leader = ana.logic.replica?.session.leader;
    expect(leader).toBeDefined();
    expect(ben.logic.replica?.session.leader.compare(leader ?? ben.logic.replica.self)).toBe(0);
    for (const member of [ana, ben]) {
      expect(member.shown().disconnected).toBe(false);
      expect(listed(member)).toEqual(listed(ana));
      expect(
        listed(member)
          .filter(([name]) => name !== 'Chloe')
          .map(([, connected]) => connected),
      ).toEqual([true, true]);
    }
    expect(codes(ben)).not.toContain('notLinkedAgain');
  });

  for (const way of ['Read a code', 'the camera app'] as const) {
    it(`SC-23, SC-24: a disconnected member of one session that reads the code of another session's participant (${way}) is refused with \`otherSession\`: it shows that failure, then \`sc-23-disconnected\` in its own session, its replica unchanged; the other session numbers nothing, and its participant's flow ends with \`newcomerLinkClosed\``, async () => {
      const world = new FakeWorld();
      const [, ben] = await sessionOf(world, 2);
      const dan = device(world, 'Dan', 4);
      if (ben === undefined) throw new Error('devices');
      dan.logic.createSession('test-app');
      dan.logic.setDisplayName('Dan');
      await world.settle();
      await disconnect(world, ben, 'Ben');
      const bens = ben.logic.replica;
      const dans = dan.logic.replica?.session.last;
      dan.logic.inviteSomeone();
      await world.settle();
      if (way === 'Read a code') {
        ben.logic.readACode();
        await world.settle();
        await read(world, ben, code(dan));
      } else {
        ben.logic.joinFromOffer(fragment(code(dan)));
        await world.settle();
      }
      dan.logic.readACode();
      await read(world, dan, code(ben));
      expect(ben.shown().screen).toBe('explained');
      expect(ben.shown().handshake?.failure).toBe('otherSession');
      expect(world.network.openLinks('Ben')).toHaveLength(0);
      expect(ben.logic.replica).toBe(bens);
      expect(dan.logic.replica?.session.last).toEqual(dans);
      expect(dan.logic.replica?.session.members).toHaveLength(1);
      expect(dan.shown().screen).toBe('session');
      expect(codes(dan).at(-1)).toBe('newcomerLinkClosed');
      ben.logic.cancelHandshake();
      await world.pass(JOIN_RETRY);
      expect(ben.shown().screen).toBe('session');
      expect(ben.shown().disconnected).toBe(true);
      expect(ben.logic.replica?.session.id).toEqual(bens?.session.id);
    });
  }

  it('SC-24: after the comeback the returner has a link with every other member, a pair whose forwarded handshake ended relayed before included', async () => {
    const world = new FakeWorld();
    const [ana, ben, chloe] = NAMES.slice(0, 3).map((name, at) => device(world, name, at + 1));
    if (ana === undefined || ben === undefined || chloe === undefined) throw new Error('devices');
    ana.logic.createSession('test-app');
    ana.logic.setDisplayName('Ana');
    await world.settle();
    await join(world, ana, ben, 'Ben');
    // Ben's forwarded handshake with Chloe never opens its link: it ends relayed (SC-09).
    world.network.holdInChecks('Ben');
    await join(world, ana, chloe, 'Chloe');
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    world.network.stopHolding('Ben');
    await disconnect(world, ben, 'Ben');
    await comeBack(world, ben, ana);
    expect(world.network.openLinks('Ben')).toHaveLength(2);
    expect(world.network.openLinks('Chloe')).toHaveLength(2);
  });
});

describe('Page reload', () => {
  it.each([
    ['at most 256', 0],
    ['more than 256', 257],
  ])(
    'SC-25: the messages a participant sends after its page reload reach the others, having sent %s before',
    async (_, beats) => {
      const world = new FakeWorld();
      const [ana, before, chloe] = await sessionOf(world, 3);
      if (ana === undefined || before === undefined || chloe === undefined)
        throw new Error('devices');
      // Ben's heartbeats: one each HEARTBEAT_INTERVAL.
      await world.pass(beats * HEARTBEAT_INTERVAL);
      const ben = reload(world, before, 'Ben', 21);
      await ben.logic.resumeAfterReload();
      expect(ben.shown().disconnected).toBe(true);
      await comeBack(world, ben, ana);
      ben.logic.proposeAction('after');
      await world.settle();
      await world.pass(2 * SILENCE_TIMEOUT);
      for (const member of [ana, ben, chloe]) {
        expect(appliedActions(member)).toEqual(['after']);
        expect(listed(member)).toEqual([
          ['Ana', true],
          ['Chloe', true],
          ['Ben', true],
        ]);
      }
      expect(ben.logic.replica?.self).toEqual(before.logic.replica?.self);
      expect(follows(ben, ana)).toBe(true);
    },
  );

  it('DR-03, SC-25: a participant whose page reloads with a pending proposal keeps it and has it applied once after its return, with no "actions discarded"', async () => {
    const world = new FakeWorld();
    const [ana, before, chloe] = await sessionOf(world, 3, 2);
    if (ana === undefined || before === undefined || chloe === undefined)
      throw new Error('devices');
    world.network.drop('Ben', 'Ana', ['ProposeAction']);
    world.network.drop('Ben', 'Chloe', ['ProposeAction']);
    before.logic.proposeAction('kept');
    await world.settle();
    const ben = reload(world, before, 'Ben', 21);
    world.network.restore('Ben');
    await ben.logic.resumeAfterReload();
    // Alone below the app's minimum, its group of one numbers no action.
    expect(follows(ben, ben)).toBe(true);
    expect(ben.logic.replica?.pending?.payload).toBe('kept');
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    await comeBack(world, ben, ana);
    await world.pass(HEARTBEAT_INTERVAL);
    for (const member of [ana, ben, chloe]) expect(appliedActions(member)).toEqual(['kept']);
    expect(codes(ben)).not.toContain('actionsDiscarded');
    expect(ben.logic.replica?.pending).toBeUndefined();
  });

  it('DR-10: a record that cannot be loaded after a reload counts as no saved session: the device joins as a newcomer, and the others keep its participant disconnected', async () => {
    const world = new FakeWorld();
    const [ana, before, chloe] = await sessionOf(world, 3);
    if (ana === undefined || before === undefined || chloe === undefined)
      throw new Error('devices');
    const ben = reload(world, before, 'Ben', 21);
    vi.spyOn(ben.ports.storage, 'load').mockRejectedValue(new Error('blocked'));
    await ben.logic.resumeAfterReload();
    expect(ben.shown().screen).toBe('shell');
    expect(ben.logic.replica).toBeUndefined();
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    for (const member of [ana, chloe]) {
      expect(listed(member)).toEqual([
        ['Ana', true],
        ['Ben', false],
        ['Chloe', true],
      ]);
    }
    await join(world, chloe, ben, 'Ben');
    expect(ben.logic.replica?.self).not.toEqual(before.logic.replica?.self);
    // A new participant: the one before the reload keeps its place, disconnected.
    expect(listed(ana)).toHaveLength(4);
    expect(listed(ana)[1]).toEqual(['Ben', false]);
  });
});
