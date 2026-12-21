import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { code, device, fragment, read } from './devices.ts';

async function anasSession(world: FakeWorld) {
  const ana = device(world, 'Ana', 1);
  ana.logic.createSession('test-app');
  ana.logic.setDisplayName('Ana');
  await world.settle();
  return ana;
}

const names = (shown: { participants: readonly { displayName: string }[] }) =>
  shown.participants.map((participant) => participant.displayName);

describe('Join a session', () => {
  it("SC-07: A newcomer joins through a QR handshake, with his phone's camera app", async () => {
    const world = new FakeWorld();
    const ana = await anasSession(world);
    const ben = device(world, 'Ben', 2);

    // Given Ana's device shows the offer with Ana's camera running
    ana.logic.inviteSomeone();
    await world.settle();
    expect(ana.shown().screen).toBe('offerShown');
    expect(ana.camera.isRunning).toBe(true);
    // And Ben has read the offer with his phone's camera app
    ben.logic.joinFromOffer(fragment(code(ana)));
    ben.logic.setDisplayName('Ben');
    await world.settle();
    // When Ana's camera reads the answer shown by Ben's device
    ana.logic.readACode();
    await read(world, ana, code(ben));

    // Then Ana and Ben have a link
    expect(world.network.openLinks('Ana')).toHaveLength(1);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    // And Ben is a participant of the session
    expect(names(ana.shown())).toEqual(['Ana', 'Ben']);
    expect(names(ben.shown())).toEqual(['Ana', 'Ben']);
    expect(ben.shown().screen).toBe('session');
  });

  it("SC-07: A newcomer joins through a QR handshake, with Qrew's in-page scanner", async () => {
    const world = new FakeWorld();
    const ana = await anasSession(world);
    const ben = device(world, 'Ben', 2);

    // Given Ana's device shows the offer with Ana's camera running
    ana.logic.inviteSomeone();
    await world.settle();
    // And Ben has read the offer with Qrew's in-page scanner
    ben.logic.readACode();
    await world.settle();
    await read(world, ben, code(ana));
    ben.logic.setDisplayName('Ben');
    await world.settle();
    // When Ana's camera reads the answer shown by Ben's device
    ana.logic.readACode();
    await read(world, ana, code(ben));

    // Then Ana and Ben have a link
    expect(world.network.openLinks('Ana')).toHaveLength(1);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    // And Ben is a participant of the session
    expect(names(ana.shown())).toEqual(['Ana', 'Ben']);
    expect(names(ben.shown())).toEqual(['Ana', 'Ben']);
  });
});
