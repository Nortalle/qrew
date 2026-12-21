import { LEAVE_GRACE } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { type Device, device, join } from './devices.ts';

const NAMES = ['Ana', 'Ben', 'Chloe'];

/** Ana creates a session of the test app, and Ben then Chloe join it through her. */
async function participants(world: FakeWorld): Promise<Device[]> {
  const devices = NAMES.map((name, at) => device(world, name, at + 1));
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

const namesOf = (member: Device) =>
  member.shown().participants.map(({ displayName }) => displayName);

/** The actions of the app state that the device shows. */
function appliedActions(member: Device): unknown {
  const state = member.shown().appState;
  return typeof state === 'object' && state !== null
    ? Object.entries(state).find(([key]) => key === 'actions')?.[1]
    : undefined;
}

describe('Leaving', () => {
  it('SC-29: A participant leaves and the others go on', async () => {
    const world = new FakeWorld();
    // Given Ana, Ben and Chloe are participants of a session
    const [ana, ben, chloe] = await participants(world);
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    for (const member of [ana, ben, chloe]) expect(namesOf(member)).toEqual(NAMES);

    // When Ben leaves the session
    ben.logic.leave();
    await world.settle();

    // Then Ana's and Chloe's devices show that Ben left
    for (const member of [ana, chloe]) {
      expect(member.shown().messages.at(-1)).toMatchObject({
        code: 'participantLeft',
        values: { name: 'Ben' },
      });
    }
    // And Ben is not a participant of the session
    for (const member of [ana, chloe]) {
      expect(namesOf(member)).toEqual(['Ana', 'Chloe']);
      expect(member.logic.replica?.session.log.at(-1)).toMatchObject({ kind: 'participantLeft' });
    }
    expect(ben.shown()).toMatchObject({ screen: 'shell', participants: [] });
    expect(ben.logic.replica).toBeUndefined();
    expect(await ben.ports.storage.load()).toEqual({ feedback: true });
    await world.pass(LEAVE_GRACE);
    expect(world.network.openLinks('Ben')).toEqual([]);
    expect([world.network.openLinks('Ana'), world.network.openLinks('Chloe')]).toEqual([
      [expect.anything()],
      [expect.anything()],
    ]);

    // And Ana and Chloe go on with the app
    ana.logic.proposeAction({ by: 'Ana' });
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();
    for (const member of [ana, chloe]) {
      expect(appliedActions(member)).toEqual([{ by: 'Ana' }, { by: 'Chloe' }]);
      expect(member.shown().screen).toBe('session');
    }
    expect(appliedActions(ben)).toBeUndefined();
  });
});
