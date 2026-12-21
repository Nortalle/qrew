import type { Screen } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { code, type Device, device, fragment, join, read } from './devices.ts';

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

  it('SC-08: A newcomer joins through any participant with a single QR handshake', async () => {
    const world = new FakeWorld();
    const ana = await anasSession(world);
    const ben = device(world, 'Ben', 2);
    const chloe = device(world, 'Chloe', 3);
    const dan = device(world, 'Dan', 4);
    const devices = { Ana: ana, Ben: ben, Chloe: chloe, Dan: dan };
    const openLinks = () =>
      Object.fromEntries(
        Object.keys(devices).map((name) => [name, world.network.openLinks(name).length]),
      );

    // Given Ana, Ben and Chloe are participants of the session
    await join(world, ana, ben, 'Ben');
    await join(world, ana, chloe, 'Chloe');
    for (const participant of [ana, ben, chloe]) {
      expect(names(participant.shown())).toEqual(['Ana', 'Ben', 'Chloe']);
    }
    expect(openLinks()).toEqual({ Ana: 2, Ben: 2, Chloe: 2, Dan: 0 });
    // And Ana is the leader
    expect(isLeader(ana, ben, chloe)).toBe(true);

    // When Dan joins the session through a QR handshake with Chloe
    const screens = Object.fromEntries(
      Object.entries(devices).map(([name, shower]) => [name, screensOf(shower)]),
    );
    const cameraStarts = [ana, ben, dan].map((other) => vi.spyOn(other.camera, 'start'));
    await join(world, chloe, dan, 'Dan');

    // Then Dan has a link with Ana, with Ben and with Chloe: each of them has one
    // more link, and Dan has three, so each of Dan's links has one of them at its other end.
    expect(openLinks()).toEqual({ Ana: 3, Ben: 3, Chloe: 3, Dan: 3 });
    expect(names(dan.shown())).toEqual(['Ana', 'Ben', 'Chloe', 'Dan']);
    // And Dan took part in no other QR handshake
    expect(screens.Dan?.()).toEqual(['shell', 'displayName', 'answerShown', 'linking', 'session']);
    expect(screens.Ana?.()).toEqual(['session']);
    expect(screens.Ben?.()).toEqual(['session']);
    for (const start of cameraStarts) expect(start).not.toHaveBeenCalled();
  });

  it('DR-02: in a forwarded handshake, the device that publishes a real address offers, else the smaller identifier', async () => {
    const world = new FakeWorld();
    const ana = await anasSession(world);
    const ben = device(world, 'Ben', 2, 1, 8, true);
    const chloe = device(world, 'Chloe', 3, 1, 8, true);
    const dan = device(world, 'Dan', 4, 1, 8, false);
    const eve = device(world, 'Eve', 5, 1, 8, false);
    const spies = [ben, chloe, dan, eve].map((member) => vi.spyOn(member.transport, 'createOffer'));
    /** How many offers Ben, Chloe, Dan and Eve created since the last call. */
    const offers = () =>
      spies.map((spy) => {
        const count = spy.mock.calls.length;
        spy.mockClear();
        return count;
      });

    // Each newcomer joins through Ana, the leader, which offers in each QR handshake.
    await join(world, ana, ben, 'Ben');
    expect(offers()).toEqual([0, 0, 0, 0]);
    // Ben and Chloe both publish one: the smaller identifier offers.
    await join(world, ana, chloe, 'Chloe');
    const benSmaller = isSmaller(ben, chloe);
    expect(offers()).toEqual([oneIf(benSmaller), oneIf(!benSmaller), 0, 0]);
    // Ben and Chloe publish one, Dan does not: they offer.
    await join(world, ana, dan, 'Dan');
    expect(offers()).toEqual([1, 1, 0, 0]);
    // Neither Dan nor Eve publishes one: the smaller identifier offers.
    await join(world, ana, eve, 'Eve');
    const danSmaller = isSmaller(dan, eve);
    expect(offers()).toEqual([1, 1, oneIf(danSmaller), oneIf(!danSmaller)]);

    for (const name of ['Ana', 'Ben', 'Chloe', 'Dan', 'Eve']) {
      expect(world.network.openLinks(name)).toHaveLength(4);
    }
  });
});

const oneIf = (condition: boolean) => (condition ? 1 : 0);

/** Whether the first device is the leader that the others follow. */
function isLeader(leader: Device, ...followers: Device[]): boolean {
  const self = leader.logic.replica?.self;
  return (
    self !== undefined &&
    [leader, ...followers].every(
      (member) => member.logic.replica?.session.leader.compare(self) === 0,
    )
  );
}

/** Whether the first device's participant identifier is the smaller one. */
function isSmaller(first: Device, other: Device): boolean {
  const [self, peer] = [first, other].map((member) => member.logic.replica?.self);
  if (self === undefined || peer === undefined) throw new Error('expected two participants');
  return self.compare(peer) < 0;
}

/** The screens that a device shows from now on, each change once. */
function screensOf(shower: Device): () => readonly Screen[] {
  const shown: Screen[] = [];
  shower.logic.subscribe({
    changed: ({ screen }) => {
      if (shown.at(-1) !== screen) shown.push(screen);
    },
  });
  return () => shown;
}
