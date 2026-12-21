import { HEARTBEAT_INTERVAL, JOIN_RETRY, LINK_OPEN_TIMEOUT, SILENCE_TIMEOUT } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { code, type Device, device, join, read } from './devices.ts';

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

/** Every link of the device closes: nothing passes between it and the others any more. */
async function disconnect(world: FakeWorld, member: Device, name: string): Promise<void> {
  for (const link of world.network.openLinks(name)) member.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}

/**
 * The returner comes back through a QR handshake with the participant: the
 * participant shows its code through "Invite someone", the returner reads it
 * with "Read a code", and the participant reads the returner's answer.
 */
async function comeBack(world: FakeWorld, returner: Device, participant: Device): Promise<void> {
  participant.logic.inviteSomeone();
  await world.settle();
  returner.logic.readACode();
  await world.settle();
  await read(world, returner, code(participant));
  participant.logic.readACode();
  await read(world, participant, code(returner));
  // The forwarded handshakes that the return opens.
  await world.pass(HEARTBEAT_INTERVAL);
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
  return self !== undefined && member.logic.replica?.session.leader.compare(self) === 0;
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
