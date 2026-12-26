import { describe, expect, it } from 'vitest';
import { LINK_OPEN_TIMEOUT } from '../protocol/constants.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { codeOf, deviceIn, fragmentOf, read } from '../testing/test-device.ts';

async function twoDevices() {
  const world = new FakeWorld();
  const ana = deviceIn(world, 'Ana', 1);
  ana.logic.createSession('list');
  ana.logic.setDisplayName('Ana');
  await world.settle();
  return { world, ana, ben: deviceIn(world, 'Ben', 2) };
}

describe('DR-06: SessionLogic, the screen kept on', () => {
  it('holds the screen on while a code is shown or read, and releases it after', async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    expect(ana.wakeLock.held).toBe(false);
    await world.settle();
    expect(ana.wakeLock.held).toBe(true);
    ben.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    ben.logic.setDisplayName('Ben');
    await world.settle();
    expect(ben.wakeLock.held).toBe(true);
    ana.logic.readACode();
    expect(ana.wakeLock.held).toBe(true);
    await read(world, ana, codeOf(ben));
    expect([ana.wakeLock.held, ben.wakeLock.held]).toEqual([false, false]);
  });

  it('DR-04: keeps the screen on while the answer stays beside the offer to swap roles', async () => {
    const { world, ana, ben } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ben.logic.joinFromOffer(fragmentOf(codeOf(ana)));
    ben.logic.setDisplayName('Ben');
    await world.settle();
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(ben.shown()?.screen).toBe('answerSwapOffered');
    expect(ben.wakeLock.held).toBe(true);
  });

  it('takes the screen again when the page becomes visible, while a code is shown', async () => {
    const { world, ana } = await twoDevices();
    ana.logic.inviteSomeone();
    await world.settle();
    ana.visibility.hide();
    ana.visibility.show();
    expect(ana.wakeLock.requests).toBe(2);
    ana.logic.cancelHandshake();
    ana.visibility.show();
    expect(ana.wakeLock.requests).toBe(2);
  });
});
