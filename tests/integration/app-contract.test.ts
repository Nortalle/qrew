import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '@qrew/core';
import { cutOff, FakeWorld, joinThrough } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { type Device, device, shownIdOf, testAppSession } from './devices.ts';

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
    const [ana, ben] = await testAppSession(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    // When Chloe joins
    const chloe = device(world, 'Chloe', 3);
    await joinThrough(ana, chloe, 'Chloe');
    // Then the app on every other participant's device is told that Chloe joins
    for (const member of [ana, ben]) {
      expect(eventsOf(member)).toEqual([
        { kind: 'joined', participant: shownIdOf(ben) },
        { kind: 'joined', participant: shownIdOf(chloe) },
      ]);
    }
  });

  it('SC-35: The app is told when a participant leaves', async () => {
    const world = new FakeWorld();
    // Given Ana and Ben are participants of a session
    const [ana, ben] = await testAppSession(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    const left = shownIdOf(ben);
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
    const [ana, ben] = await testAppSession(world, 2);
    if (ana === undefined || ben === undefined) throw new Error('expected two devices');
    const [anaId, benId] = [shownIdOf(ana), shownIdOf(ben)];
    // When Ben is disconnected
    await cutOff(world, ben);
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
