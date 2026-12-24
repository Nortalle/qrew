import { JOIN_RETRY, LINK_OPEN_TIMEOUT, type Screen } from '@qrew/core';
import { FakeWorld } from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { code, type Device, device, fragment, join, read, typesReceived } from './devices.ts';

async function anasSession(world: FakeWorld, min = 1, max = 8) {
  const ana = device(world, 'Ana', 1, min, max);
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

  it('SC-09: A participant relays messages when a link cannot be opened', async () => {
    const world = new FakeWorld();
    // The test app starts at three participants: the app state comes with Chloe.
    const ana = await anasSession(world, 3);
    const ben = device(world, 'Ben', 2, 3);
    const chloe = device(world, 'Chloe', 3, 3);

    // Given Ana and Ben are participants of the session
    await join(world, ana, ben, 'Ben');
    expect(names(ben.shown())).toEqual(['Ana', 'Ben']);
    // And the network does not let Ben's and Chloe's devices reach each other:
    // Ben's links that complete from now on stay in their checks, and his
    // forwarded link with Chloe is the only one that completes.
    world.network.holdInChecks('Ben');
    const fromBen = typesReceived(chloe, ben);
    const fromChloe = typesReceived(ben, chloe);

    // When Chloe joins the session through a QR handshake with Ana
    await join(world, ana, chloe, 'Chloe');
    await world.pass(LINK_OPEN_TIMEOUT);

    // Then Chloe is a participant of the session
    expect(chloe.shown().screen).toBe('session');
    for (const participant of [ana, ben, chloe]) {
      expect(names(participant.shown())).toEqual(['Ana', 'Ben', 'Chloe']);
    }
    // And Ana relays the messages between Ben and Chloe: neither has a link
    // with the other, and each one's only link, with Ana, brings the other's
    // links once their forwarded handshake has ended relayed.
    expect(['Ana', 'Ben', 'Chloe'].map((name) => world.network.openLinks(name).length)).toEqual([
      2, 1, 1,
    ]);
    expect(fromBen()).toContain('LinkState');
    expect(fromChloe()).toContain('LinkState');
    // And Ana, Ben and Chloe show the same app state
    const [anas, ...others] = [ana, ben, chloe].map((participant) => participant.shown().appState);
    expect(anas).toEqual({ actions: [] });
    for (const appState of others) expect(appState).toEqual(anas);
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

  it('DR-02: neither publishes one, the link fails, a relay carries their messages, and neither offers again', async () => {
    const world = new FakeWorld();
    const ana = await anasSession(world);
    const ben = device(world, 'Ben', 2);
    const chloe = device(world, 'Chloe', 3);
    const dan = device(world, 'Dan', 4);
    await join(world, ana, ben, 'Ben');
    // Ana's links that complete from now on stay in their checks: the others join through Ben.
    world.network.holdInChecks('Ana');
    const anaOffers = vi.spyOn(ana.transport, 'createOffer');
    const chloeOffers = vi.spyOn(chloe.transport, 'createOffer');

    await join(world, ben, chloe, 'Chloe');
    await world.pass(2 * LINK_OPEN_TIMEOUT);
    // The smaller identifier offered once: not again after the link failed,
    // nor when the other's links came through Ben.
    const anaSmaller = isSmaller(ana, chloe);
    expect([anaOffers, chloeOffers].map(callsSince)).toEqual([
      oneIf(anaSmaller),
      oneIf(!anaSmaller),
    ]);

    // Dan joins through Ben too: Ana's entry for him reaches Chloe through Ben.
    const fromAna = typesReceived(chloe, ana);
    await join(world, ben, dan, 'Dan');
    await world.pass(2 * LINK_OPEN_TIMEOUT);
    for (const participant of [ana, ben, chloe, dan]) {
      expect(names(participant.shown())).toEqual(['Ana', 'Ben', 'Chloe', 'Dan']);
    }
    expect(
      ['Ana', 'Ben', 'Chloe', 'Dan'].map((name) => world.network.openLinks(name).length),
    ).toEqual([1, 3, 2, 2]);
    expect(fromAna()).toContain('Entry');
    // Ana and Chloe each offered to Dan at most, never to each other again.
    expect([anaOffers, chloeOffers].map(callsSince)).toEqual([
      oneIf(isSmaller(ana, dan)),
      oneIf(isSmaller(chloe, dan)),
    ]);
  });
  it.each([
    ['Ana, the leader', 2, 'Ana'],
    ['Ben, who forwards the request to the leader', 2, 'Ben'],
    ['Ana, the leader', 8, 'Ana'],
  ])(
    'SC-12: A newcomer is refused when the session is full, joining through %s, at most %i participants',
    async (_, limit, through) => {
      const world = new FakeWorld();
      // Given the session's app accepts at most <limit> participants
      const ana = await anasSession(world, 1, limit);
      // And the session has <limit> participants
      const members = [ana];
      for (let seed = 2; members.length < limit; seed += 1) {
        const member = device(world, `Member ${seed}`, seed, 1, limit);
        await join(world, ana, member, `Member ${seed}`);
        members.push(member);
      }
      const participant = through === 'Ana' ? ana : members[1];
      if (participant === undefined) throw new Error('expected a second member');
      // When Eva tries to join the session through a QR handshake with that participant
      const eva = device(world, 'Eva', 20, 1, limit);
      const sent = vi.spyOn(eva.transport, 'send');
      await join(world, participant, eva, 'Eva');

      // Then Eva's device tells her that the session is full
      expect(eva.shown().screen).toBe('explained');
      expect(eva.shown().handshake).toMatchObject({
        side: 'newcomer',
        failure: 'sessionFull',
        max: limit,
      });
      // And the participant's device, which leads or routes the refusal, says why
      expect(participant.shown().screen).toBe('session');
      expect(participant.shown().messages.at(-1)).toMatchObject({
        code: 'newcomerRefusedFull',
        values: { max: String(limit) },
      });
      // And Eva is not a participant of the session: her link is closed, and she asks no more
      expect(world.network.openLinks('Eva')).toHaveLength(0);
      for (const member of members) expect(member.shown().participants).toHaveLength(limit);
      const requests = sent.mock.calls.length;
      await world.pass(JOIN_RETRY);
      expect(sent.mock.calls.length).toBe(requests);
      // Back to the home screen
      eva.logic.cancelHandshake();
      expect(eva.shown().screen).toBe('shell');
    },
  );
});

const oneIf = (condition: boolean) => (condition ? 1 : 0);

/** How many times a spy was called since the last time this was asked. */
function callsSince(spy: { mock: { calls: unknown[] }; mockClear: () => void }): number {
  const count = spy.mock.calls.length;
  spy.mockClear();
  return count;
}

/** Whether the first device is the leader that the others follow. */
function isLeader(leader: Device, ...followers: Device[]): boolean {
  const self = leader.logic.replica?.self;
  return (
    self !== undefined &&
    [leader, ...followers].every(
      (member) => member.logic.replica?.session.leader.equals(self) === true,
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
