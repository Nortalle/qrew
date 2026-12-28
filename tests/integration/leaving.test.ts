import { LEAVE_GRACE } from '@qrew/core';
import { appliedActions, FakeWorld, NAMES } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { type Device, testAppSession } from './devices.ts';

const namesOf = (member: Device) =>
  member.shown().participants.map(({ displayName }) => displayName);

describe('Leaving', () => {
  it('SC-29: A participant leaves and the others go on', async () => {
    const world = new FakeWorld();
    // Given Ana, Ben and Chloe are participants of a session
    const [ana, ben, chloe] = await testAppSession(world, 3);
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    for (const member of [ana, ben, chloe]) expect(namesOf(member)).toEqual(NAMES.slice(0, 3));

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
