import { describe, expect, it } from 'vitest';
import { LINK_OPEN_TIMEOUT } from '../protocol/constants.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { deviceIn, type TestDevice } from '../testing/test-device.ts';

function codeOf(device: TestDevice): string {
  const code = device.shown()?.code;
  if (code === undefined) throw new Error(`expected a code, on ${String(device.shown()?.screen)}`);
  return code;
}

const fragmentOf = (url: string) => url.slice(url.indexOf('#') + 1);

async function twoDevices() {
  const world = new FakeWorld();
  const ana = deviceIn(world, 'Ana', 1);
  ana.logic.createSession('list');
  ana.logic.setDisplayName('Ana');
  await world.settle();
  return { world, ana, ben: deviceIn(world, 'Ben', 2) };
}

async function read(world: FakeWorld, reader: TestDevice, code: string): Promise<void> {
  reader.camera.play([{ kind: 'codeRead', text: code }]);
  await world.settle();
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

  it('keeps the screen on while the answer stays beside the offer to swap roles (DR-04)', async () => {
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
