import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { type Device, device, disconnect, join } from './devices.ts';

const NAMES = ['Ana', 'Ben', 'Chloe'];

/** Ana creates a session of the test app, and these newcomers join it through her. */
async function sessionOf(world: FakeWorld, count: number): Promise<Device[]> {
  const devices = NAMES.slice(0, count).map((name, at) => device(world, name, at + 1));
  const [ana, ...newcomers] = devices;
  if (ana === undefined) throw new Error('expected a device');
  ana.logic.createSession('test-app');
  ana.logic.setDisplayName('Ana');
  await world.settle();
  for (const [at, newcomer] of newcomers.entries()) {
    await join(world, ana, newcomer, NAMES[at + 1] ?? '');
  }
  return devices;
}

/** The participant's identifier, as the app sees it. */
const idOf = (member: Device) =>
  member.shown().participants.find(({ isLocal }) => isLocal)?.id ?? '';

/** The participant events that the test app recorded in the state that the device shows. */
function eventsOf(member: Device): unknown {
  const state = member.shown().appState;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? Object.entries(state).find(([key]) => key === 'events')?.[1]
    : undefined;
}

describe('App contract', () => {
  it('SC-35: The app is told when a participant joins', async () => {
    const world = new FakeWorld();
    // Given Ana and Ben are participants of a session
    const [ana, ben] = await sessionOf(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    // When Chloe joins
    const chloe = device(world, 'Chloe', 3);
    await join(world, ana, chloe, 'Chloe');
    // Then the app on every other participant's device is told that Chloe joins
    for (const member of [ana, ben]) {
      expect(eventsOf(member)).toEqual([
        { kind: 'joined', participant: idOf(ben) },
        { kind: 'joined', participant: idOf(chloe) },
      ]);
    }
  });

  it('SC-35: The app is told when a participant leaves', async () => {
    const world = new FakeWorld();
    // Given Ana and Ben are participants of a session
    const [ana, ben] = await sessionOf(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    const left = idOf(ben);
    // When Ben leaves
    ben.logic.leave();
    await world.settle();
    // Then the app on every other participant's device is told that Ben leaves
    expect(eventsOf(ana)).toEqual([
      { kind: 'joined', participant: left },
      { kind: 'left', participant: left },
    ]);
  });

  it("SC-35: The app is told when a participant is disconnected, and a disconnected device's group of one tells its own app of the others' disconnection, which its app view shows through the replica's app state", async () => {
    const world = new FakeWorld();
    // Given Ana and Ben are participants of a session
    const [ana, ben] = await sessionOf(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    const [anaId, benId] = [idOf(ana), idOf(ben)];
    // When Ben is disconnected
    await disconnect(world, ben, 'Ben');
    await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
    // Then the app on every other participant's device is told that Ben is disconnected
    expect(eventsOf(ana)).toEqual([
      { kind: 'joined', participant: benId },
      { kind: 'disconnected', participant: benId },
    ]);
    // Ben's group of one numbers Ana's disconnection: its app is told, and Ben's app view shows it.
    expect(ben.shown().disconnected).toBe(true);
    expect(eventsOf(ben)).toEqual([
      { kind: 'joined', participant: benId },
      { kind: 'disconnected', participant: anaId },
    ]);
    expect(ben.shown().participants.find(({ id }) => id === anaId)?.connected).toBe(false);
  });
});
