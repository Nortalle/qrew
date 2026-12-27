import {
  ELECTION_WAIT,
  ENTRIES_WAIT,
  HEARTBEAT_INTERVAL,
  LEAVE_GRACE,
  LINK_OPEN_TIMEOUT,
  SILENCE_TIMEOUT,
} from '@qrew/core';
import {
  appliedActions,
  carryAgain,
  comeBackLinked,
  cutOff,
  epochOf,
  FakeWorld,
  joinThrough,
  NAMES,
  split,
} from '@qrew/core/testing';
import type { Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import { type Device, device, shownIdOf, testAppSession, typesReceived } from './devices.ts';

/**
 * The test app's session of the first count names (testAppSession), which
 * every member lists in that order.
 */
async function joinedInThatOrder(
  world: FakeWorld,
  count: number,
  refused: readonly Json[] = [],
): Promise<Device[]> {
  const devices = await testAppSession(world, count, 1, 8, refused);
  for (const member of devices) {
    expect(member.shown().participants.map(({ displayName }) => displayName)).toEqual(
      NAMES.slice(0, count),
    );
  }
  return devices;
}

/** Whether every device follows the first one as its leader. */
function leads(leader: Device, devices: readonly Device[]): boolean {
  const self = leader.logic.replica?.self;
  return (
    self !== undefined &&
    devices.every((member) => member.logic.replica?.session.leader.equals(self) === true)
  );
}

/** The actions that the device's leader numbered, as the device's log holds them, in order. */
function numberedActions(member: Device): { readonly n: number; readonly payload: Json }[] {
  return (member.logic.replica?.session.log ?? []).flatMap((entry) =>
    entry.kind === 'action' ? [{ n: entry.n, payload: entry.action.payload }] : [],
  );
}

/**
 * The type of each message that arrives at the device, by any route, from
 * now on; before it is handled, the hook may act on it.
 */
function onArrival(
  member: Device,
  hook: (t: string, envelope: { readonly from: string; readonly body: unknown }) => void,
): void {
  const message = member.logic.message.bind(member.logic);
  vi.spyOn(member.logic, 'message').mockImplementation((link, bytes) => {
    const envelope = JSON.parse(String.fromCharCode(...bytes));
    hook(envelope.t, envelope);
    message(link, bytes);
  });
}

/** The open links of each named device, and whether any of them shows a code or runs its camera. */
function handshakes(world: FakeWorld, devices: readonly Device[]) {
  return devices.map((member, at) => ({
    links: world.network.openLinks(NAMES[at] ?? '').length,
    code: member.shown().code,
    camera: member.camera.isRunning,
    screen: member.shown().screen,
  }));
}

/** The entries of the old leader's next action reach only these devices: the others lose them. */
function entriesReachOnly(world: FakeWorld, devices: number, reached: readonly string[]): void {
  for (const name of NAMES.slice(1, devices)) {
    if (!reached.includes(name)) world.network.drop(NAMES[0] ?? '', name, ['Entry']);
  }
}

describe("The leader's order", () => {
  it("SC-17: Every participant applies the actions in the leader's order", async () => {
    const world = new FakeWorld();
    // Given Ana, Ben and Chloe joined a session in that order
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // And Ana is the leader
    expect(leads(ana, devices)).toBe(true);
    const validations = devices.map((member) => vi.spyOn(member.app, 'validate'));

    // When Ben and Chloe each propose an action at the same time
    ben.logic.proposeAction({ by: 'Ben' });
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();

    // Then Ana validates both actions against the app's rules and numbers them
    expect(validations.map((validate) => validate.mock.calls.length)).toEqual([2, 0, 0]);
    const numbered = numberedActions(ana);
    expect(numbered.map(({ payload }) => payload)).toEqual(
      expect.arrayContaining([{ by: 'Ben' }, { by: 'Chloe' }]),
    );
    const [first, second] = numbered;
    expect(numbered).toHaveLength(2);
    expect(second?.n).toBe((first?.n ?? 0) + 1);
    // And every participant applies both actions in the order Ana numbered them
    for (const member of devices) {
      expect(numberedActions(member).slice(-2)).toEqual(numbered);
      expect(appliedActions(member)).toEqual(numbered.map(({ payload }) => payload));
    }
    // And Ana, Ben and Chloe show the same app state
    for (const member of devices) expect(member.shown().appState).toEqual(ana.shown().appState);
  });

  it("SC-17, K3: Every participant applies the actions in the leader's order, with 8 participants", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 8);
    const [ana] = devices;
    if (ana === undefined) throw new Error('expected eight devices');
    expect(leads(ana, devices)).toBe(true);
    // Every device has a link with each of the seven others.
    for (const name of NAMES) expect(world.network.openLinks(name)).toHaveLength(7);

    // Each of the eight proposes an action at the same time, the leader included.
    for (const [at, member] of devices.entries())
      member.logic.proposeAction({ by: NAMES[at] ?? '' });
    await world.settle();

    const numbered = numberedActions(ana);
    expect(numbered.map(({ payload }) => payload)).toEqual(
      expect.arrayContaining(NAMES.map((by) => ({ by }))),
    );
    expect(numbered).toHaveLength(8);
    for (const member of devices) {
      expect(appliedActions(member)).toEqual(numbered.map(({ payload }) => payload));
      expect(member.shown().appState).toEqual(ana.shown().appState);
    }
  });

  it('SC-17, DR-03: actions proposed in a row by a participant are all applied, in their order', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben] = devices;
    if (ana === undefined || ben === undefined) throw new Error('expected three devices');

    // Ben, a follower, and Ana, the leader, each propose three actions in a row, before any is numbered.
    for (const at of [1, 2, 3]) {
      ben.logic.proposeAction({ by: 'Ben', at });
      ana.logic.proposeAction({ by: 'Ana', at });
    }
    await world.settle();

    const numbered = numberedActions(ana).map(({ payload }) => payload);
    expect(numbered).toHaveLength(6);
    for (const by of ['Ana', 'Ben']) {
      // Each participant's actions are applied once each, in the order it proposed them.
      expect(numbered.filter((payload) => JSON.stringify(payload).includes(by))).toEqual(
        [1, 2, 3].map((at) => ({ by, at })),
      );
    }
    for (const member of devices) {
      expect(appliedActions(member)).toEqual(numbered);
      expect(member.logic.replica?.proposals).toEqual([]);
    }
  });

  it("SC-18, DR-03: An action that the app's rules refuse is applied by no participant, and the next one in a row by every participant", async () => {
    const world = new FakeWorld();
    const refused = { by: 'Ben', refused: true };
    const next = { by: 'Ben', at: 2 };
    // Given Ana, Ben and Chloe joined a session in that order, with an app that refuses one action
    const devices = await joinedInThatOrder(world, 3, [refused]);
    const [ana, ben] = devices;
    if (ana === undefined || ben === undefined) throw new Error('expected three devices');
    // And Ana is the leader
    expect(leads(ana, devices)).toBe(true);
    const messages = ben.shown().messages;

    // When Ben proposes an action that the app's rules refuse, and another one in a row
    ben.logic.proposeAction(refused);
    ben.logic.proposeAction(next);
    await world.settle();

    // Then no participant applies that action; every participant applies the next one
    for (const member of devices) {
      expect(numberedActions(member).map(({ payload }) => payload)).toEqual([next]);
      expect(appliedActions(member)).toEqual([next]);
    }
    // Ben's device forgot both proposals, and shows nothing of the refusal.
    expect(ben.logic.replica?.proposals).toEqual([]);
    expect(ben.shown().messages).toEqual(messages);
    // And Ana, Ben and Chloe show the same app state
    for (const member of devices) expect(member.shown().appState).toEqual(ana.shown().appState);
  });

  it('DR-03: a pending proposal lost on a link that closes is resent by another route and applied once', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben] = devices;
    if (ana === undefined || ben === undefined) throw new Error('expected three devices');
    // Ana's first link is with Ben, who joined through a QR handshake with her.
    const [anaToBen] = world.network.openLinks('Ana');
    if (anaToBen === undefined) throw new Error('expected a link');

    // The link closes while Ben's proposal is on it: the proposal is lost.
    ana.transport.close(anaToBen);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();

    // Ben resent it by another route, with the same counter: every participant applied it once.
    expect(numberedActions(ana).map(({ payload }) => payload)).toEqual([{ by: 'Ben' }]);
    for (const member of devices) expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });

  it('DR-03: a `ProposeAction` that found no route to the leader is sent once a route through a relay appears', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // Dan joins through Chloe; his forwarded handshakes with Ana and Ben stay in their checks.
    world.network.holdInChecks('Ana');
    world.network.holdInChecks('Ben');
    const dan = device(world, 'Dan', 4);
    await joinThrough(chloe, dan, 'Dan');
    expect(world.network.openLinks('Dan')).toHaveLength(1);
    // Chloe's first link, with Ana, closes: Dan's only route to Ana went through it,
    // and Ben has told Dan no links yet.
    const [chloeToAna] = world.network.openLinks('Chloe');
    if (chloeToAna === undefined) throw new Error('expected a link');
    chloe.transport.close(chloeToAna);
    await world.settle();

    // Dan's proposal finds no route to Ana: it stays pending.
    dan.logic.proposeAction({ by: 'Dan' });
    await world.settle();
    expect(numberedActions(ana)).toEqual([]);
    expect(dan.logic.replica?.pending?.counter).toBe(1);

    // Ben's forwarded handshake with Dan ends relayed: Ben tells his links, which reach Dan
    // through Chloe and give him a route to Ana through Chloe and Ben.
    const fromBen = typesReceived(dan, ben);
    await world.pass(LINK_OPEN_TIMEOUT);
    expect(fromBen()).toContain('LinkState');
    expect(numberedActions(ana).map(({ payload }) => payload)).toEqual([{ by: 'Dan' }]);
    for (const member of [...devices, dan]) {
      expect(appliedActions(member)).toEqual([{ by: 'Dan' }]);
    }
    expect(dan.logic.replica?.proposals).toEqual([]);
  });

  it('DR-03: a resend of a refused proposal gets the same `ActionRefused`', async () => {
    const world = new FakeWorld();
    const refused = { by: 'Ben', refused: true };
    const devices = await joinedInThatOrder(world, 3, [refused]);
    const [ana, ben] = devices;
    if (ana === undefined || ben === undefined) throw new Error('expected three devices');
    const [anaToBen] = world.network.openLinks('Ana');
    if (anaToBen === undefined) throw new Error('expected a link');
    // Ana's link with Ben closes as Ben's proposal reaches her: her refusal is lost on it.
    let closing = true;
    onArrival(ana, (t) => {
      if (t !== 'ProposeAction' || !closing) return;
      closing = false;
      ana.transport.close(anaToBen);
    });
    const validate = vi.spyOn(ana.app, 'validate');
    const refusals = typesReceived(ben, ana);

    ben.logic.proposeAction(refused);
    ben.logic.proposeAction({ by: 'Ben', at: 2 });
    await world.settle();

    // Ben resent it through Chloe: Ana answered with the same refusal, without asking the rules again.
    expect(validate.mock.calls.map(([, action]) => action)).toEqual([
      refused,
      { by: 'Ben', at: 2 },
    ]);
    expect(refusals().filter((t) => t === 'ActionRefused')).toHaveLength(1);
    for (const member of devices) expect(appliedActions(member)).toEqual([{ by: 'Ben', at: 2 }]);
    expect(ben.logic.replica?.proposals).toEqual([]);
  });
});

describe('Failover', () => {
  it('SC-19: The participant with the highest seniority replaces a leader who goes silent', async () => {
    const world = new FakeWorld();
    // Given Ana, Ben and Chloe joined a session in that order
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // And Ana is the leader
    expect(leads(ana, devices)).toBe(true);
    const before = handshakes(world, [ben, chloe]);

    // When Ana goes silent
    world.network.silence('Ana');
    // Then within 10 seconds Ben is the leader of a new epoch
    await world.pass(10_000);
    expect(leads(ben, [ben, chloe])).toBe(true);
    expect([epochOf(ben), epochOf(chloe)]).toEqual([2, 2]);

    // And Ben and Chloe go on with the app without any QR handshake
    ben.logic.proposeAction({ by: 'Ben' });
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();
    const numbered = numberedActions(ben).map(({ payload }) => payload);
    expect(numbered).toEqual(expect.arrayContaining([{ by: 'Ben' }, { by: 'Chloe' }]));
    expect(numbered).toHaveLength(2);
    for (const member of [ben, chloe]) expect(appliedActions(member)).toEqual(numbered);
    expect(chloe.shown().appState).toEqual(ben.shown().appState);
    expect(handshakes(world, [ben, chloe])).toEqual(before);
    expect(before.map(({ screen, camera, code }) => [screen, camera, code])).toEqual([
      ['session', false, undefined],
      ['session', false, undefined],
    ]);
  });

  it('SC-21: A reconnection counts as joining again for seniority', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // Given Ben was disconnected and then came back through a reconnection
    await cutOff(world, ben);
    await comeBackLinked(world, ben, chloe);
    expect(leads(ana, devices)).toBe(true);
    expect(ben.shown().participants.map(({ displayName }) => displayName)).toEqual([
      'Ana',
      'Chloe',
      'Ben',
    ]);
    const before = epochOf(chloe) ?? 0;
    // When Ana goes silent
    world.network.silence('Ana');
    // Then within 10 seconds Chloe is the leader of a new epoch
    await world.pass(10_000);
    expect(leads(chloe, [ben, chloe])).toBe(true);
    expect(epochOf(chloe)).toBeGreaterThan(before);
    expect(epochOf(ben)).toBe(epochOf(chloe));
  });

  it('SC-19: The participant with the highest seniority replaces a leader who leaves', async () => {
    const world = new FakeWorld();
    // Given Ana, Ben and Chloe joined a session in that order
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // And Ana is the leader
    expect(leads(ana, devices)).toBe(true);
    const left = ana.logic.replica?.self;
    const named: unknown[] = [];
    onArrival(chloe, (t, { body }) => {
      if (t === 'EpochStarted')
        named.push(Object.entries(body ?? {}).find(([k]) => k === 'members')?.[1]);
    });

    // When Ana leaves
    ana.logic.leave();
    await world.settle();
    // Then within 10 seconds Ben is the leader of a new epoch: at once, Ana neither ranked nor named
    expect(leads(ben, [ben, chloe])).toBe(true);
    expect([epochOf(ben), epochOf(chloe)]).toEqual([2, 2]);
    expect(named).toEqual([[shownIdOf(ben), shownIdOf(chloe)]]);
    // Ben's first entry of epoch 2 removes Ana, on both replicas
    for (const member of [ben, chloe]) {
      const firstOfEpoch2 = member.logic.replica?.session.log.find(
        ({ entryEpoch }) => entryEpoch.epoch.number === 2,
      );
      expect(firstOfEpoch2).toMatchObject({ kind: 'participantLeft', subject: left });
      expect(member.shown().participants.map(({ displayName }) => displayName)).toEqual([
        'Ben',
        'Chloe',
      ]);
    }
    await world.pass(LEAVE_GRACE);

    // And Ben and Chloe go on with the app without any QR handshake
    ben.logic.proposeAction({ by: 'Ben' });
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();
    for (const member of [ben, chloe]) {
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }, { by: 'Chloe' }]);
    }
    // Their own link stays, Ana's are closed, and neither shows a code nor runs its camera.
    expect(handshakes(world, [ana, ben, chloe])).toEqual([
      { links: 0, code: undefined, camera: false, screen: 'shell' },
      { links: 1, code: undefined, camera: false, screen: 'session' },
      { links: 1, code: undefined, camera: false, screen: 'session' },
    ]);
  });

  it("SC-19: a participant that still hears the leader keeps the new leader's `EpochStarted` aside, with the entries that its sender numbers meanwhile, and follows it when its own election starts, without a merge", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    const fromChloe = typesReceived(ben, chloe);

    // Ana's messages to Ben are lost: Ben leads epoch 2, while Chloe still hears Ana.
    world.network.drop('Ana', 'Ben');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    expect(leads(ben, [ben])).toBe(true);
    expect(leads(ana, [ana, chloe])).toBe(true);
    expect(devices.map(epochOf)).toEqual([1, 2, 1]);
    // Ben numbers an action in epoch 2: Chloe keeps its entry with his EpochStarted.
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    expect(appliedActions(chloe)).toEqual([]);

    // Ana goes silent: Chloe's election starts, and she follows Ben, his entry applied.
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT);
    expect(leads(ben, [ben, chloe])).toBe(true);
    expect(epochOf(chloe)).toBe(2);
    expect(appliedActions(chloe)).toEqual([{ by: 'Ben' }]);
    expect(chloe.logic.replica?.session.last).toEqual(ben.logic.replica?.session.last);
    // Besides heartbeats, her LinkState once her link with Ana is quiet (Relays).
    expect(fromChloe().filter((t) => t !== 'Heartbeat' && t !== 'LinkState')).toEqual(['EpochAck']);
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();
    for (const member of [ben, chloe]) {
      expect(appliedActions(member)).toEqual([{ by: 'Ben' }, { by: 'Chloe' }]);
    }
  });

  it("K4: a new leader within 10 s of the leader going silent, and not before `SILENCE_TIMEOUT` after the leader's last message", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [ana, ben, ...others] = devices;
    if (ana === undefined || ben === undefined) throw new Error('expected four devices');
    let heard = world.clock.now();
    onArrival(ben, (_, { from }) => {
      if (from === shownIdOf(ana)) heard = world.clock.now();
    });
    await world.pass(1500);

    const silent = world.clock.now();
    world.network.silence('Ana');
    await world.pass(heard + SILENCE_TIMEOUT - 1 - world.clock.now());
    expect(leads(ana, devices)).toBe(true);
    await world.pass(1);
    expect(epochOf(ben)).toBe(2);
    await world.pass(silent + 10_000 - world.clock.now());
    expect(leads(ben, [ben, ...others])).toBe(true);
    expect(devices.slice(1).map(epochOf)).toEqual([2, 2, 2]);
  });

  it('K4: a candidate that does not start its epoch is skipped after `ELECTION_WAIT`, and the new leader comes within 10 s', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [, ben, chloe, dan] = devices;
    if (ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');

    // Ana goes silent, and Ben half a heartbeat interval before her silence is noticed:
    // Chloe and Dan still heard Ben within SILENCE_TIMEOUT, and rank him first.
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT - 1500);
    world.network.silence('Ben');
    await world.pass(1500);
    expect([epochOf(chloe), epochOf(dan)]).toEqual([1, 1]);
    await world.pass(ELECTION_WAIT - 1);
    expect([epochOf(chloe), epochOf(dan)]).toEqual([1, 1]);
    await world.pass(1);
    // Ben's epoch never came: Chloe ranks first without him, within 10 seconds of Ana's silence.
    expect(leads(chloe, [chloe, dan])).toBe(true);
    expect(SILENCE_TIMEOUT + ELECTION_WAIT).toBeLessThanOrEqual(10_000);
  });

  it("SC-19, SC-28, K4: two candidates that start one epoch number at the `ELECTION_WAIT` boundary: one merge, whichever candidate it keeps; every participant follows one leader within 10 s of the old leader's last message; the other's participants are numbered `participant-rejoined` and moved last, and no action is lost", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [, ben, chloe, dan] = devices;
    if (ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');
    dan.logic.proposeAction({ by: 'Dan', at: 'before' });
    await world.settle();

    // As above, Ben goes unheard by Chloe just after Ana goes silent, Dan with him: Ben starts epoch 2
    // with Dan when Ana's silence is noticed, and Chloe starts epoch 2 too once ELECTION_WAIT has
    // passed without his EpochStarted.
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT - 1500);
    const across = [
      ['Ben', 'Chloe'],
      ['Dan', 'Chloe'],
    ] as const;
    for (const [one, other] of across) {
      world.network.drop(one, other);
      world.network.drop(other, one);
    }
    await world.pass(1500 + ELECTION_WAIT);
    expect(leads(ben, [ben, dan])).toBe(true);
    expect(leads(chloe, [chloe])).toBe(true);
    expect([epochOf(ben), epochOf(chloe)]).toEqual([2, 2]);
    // Their messages pass again at that boundary: the two leaders of epoch 2 meet.
    for (const [one, other] of across) world.network.carryAgain(one, other);
    await world.pass(10_000 - (SILENCE_TIMEOUT + ELECTION_WAIT));

    const group = [ben, chloe, dan];
    const leaders = group.filter((member) => leads(member, group));
    expect(leaders).toHaveLength(1);
    const [kept] = leaders;
    if (kept === undefined) throw new Error('expected a leader');
    const other = kept === chloe ? ben : chloe;
    const otherId = other.logic.replica?.self;
    if (otherId === undefined) throw new Error('expected a member');
    // The other candidate adopts the merge Snapshot, whose base holds the entry.
    for (const member of group.filter((one) => one !== other)) {
      const rejoined = (member.logic.replica?.session.log ?? []).filter(
        (entry) => entry.kind === 'participantRejoined' && entry.subject.equals(otherId),
      );
      expect(rejoined).toHaveLength(1);
    }
    for (const member of group) {
      const session = member.logic.replica?.session;
      expect(session?.members.at(-1)?.id.compare(otherId)).toBe(0);
      expect(session?.members.every(({ status }, at) => at === 0 || status === 'connected')).toBe(
        true,
      );
    }
    dan.logic.proposeAction({ by: 'Dan', at: 'after' });
    await world.pass(HEARTBEAT_INTERVAL);
    for (const member of group) {
      expect(appliedActions(member)).toEqual(appliedActions(kept));
      expect(JSON.stringify(appliedActions(member))).toMatch(/before.*after/u);
    }
  });

  it('K4: a new leader whose `EntriesRequest` gets no answer within `ENTRIES_WAIT`, its source silent, goes on with its own log, numbers the next action within 10 s, and the participants still heard apply it', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [ana, ben, chloe, dan] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');
    // Ana numbers her own action; her entry reaches Chloe only.
    entriesReachOnly(world, 4, ['Chloe']);
    ana.logic.proposeAction({ by: 'Ana' });
    await world.settle();
    expect(devices.map((member) => numberedActions(member).length)).toEqual([1, 0, 1, 0]);
    // Chloe goes silent as her EpochAck, the longest log, reaches Ben.
    const sent = vi.spyOn(ben.transport, 'send');
    const sentToChloe = () =>
      sent.mock.calls.flatMap(([, bytes]) => {
        const { t, to } = JSON.parse(String.fromCharCode(...bytes));
        return to === shownIdOf(chloe) ? [t] : [];
      });
    onArrival(ben, (t, { from }) => {
      if (t === 'EpochAck' && from === shownIdOf(chloe)) world.network.silence('Chloe');
    });

    const silent = world.clock.now();
    world.network.silence('Ana');
    dan.logic.proposeAction({ by: 'Dan' });
    await world.pass(SILENCE_TIMEOUT + ENTRIES_WAIT - 1);
    expect(sentToChloe()).toEqual(['EntriesRequest']);
    expect(numberedActions(ben)).toEqual([]);
    await world.pass(silent + 10_000 - world.clock.now());
    // Ben gave Chloe up and went on with his own log: Dan's action is numbered and applied.
    expect(leads(ben, [ben, dan])).toBe(true);
    expect(numberedActions(ben).map(({ payload }) => payload)).toEqual([{ by: 'Dan' }]);
    for (const member of [ben, dan]) expect(appliedActions(member)).toEqual([{ by: 'Dan' }]);
  });

  it('K4: a skipped candidate and an unanswered `EntriesRequest`: the new leader numbers within 10 s', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 5);
    const [ana, ben, chloe, dan, eve] = devices;
    if (!ana || !ben || !chloe || !dan || !eve) throw new Error('expected five devices');
    // Ana numbers her own action; her entry reaches Dan only, whose answers to Chloe are lost.
    entriesReachOnly(world, 5, ['Dan']);
    ana.logic.proposeAction({ by: 'Ana' });
    await world.settle();
    world.network.drop('Dan', 'Chloe', ['Entries']);
    // Eve's EpochAck never reaches Chloe: Chloe waits ELECTION_WAIT for it.
    world.network.drop('Eve', 'Chloe', ['EpochAck']);

    // Ben goes silent just before Ana's silence is noticed: Chloe, Dan and Eve rank him first.
    const silent = world.clock.now();
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT - 500);
    world.network.silence('Ben');
    eve.logic.proposeAction({ by: 'Eve' });
    const worstCase = SILENCE_TIMEOUT + ELECTION_WAIT + ELECTION_WAIT + ENTRIES_WAIT;
    await world.pass(silent + worstCase - 1500 - world.clock.now());
    expect(numberedActions(chloe)).toEqual([]);
    await world.pass(silent + 10_000 - world.clock.now());
    // The design's worst case, 9 s: Chloe numbers Eve's action on her own log.
    expect(worstCase).toBe(9000);
    expect(leads(chloe, [chloe, dan, eve])).toBe(true);
    expect(numberedActions(chloe).map(({ payload }) => payload)).toEqual([{ by: 'Eve' }]);
    for (const member of [chloe, eve]) expect(appliedActions(member)).toEqual([{ by: 'Eve' }]);
  });

  it('K4: a new leader that catches up more than 16 entries, page after page, then numbers', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [, ben, chloe] = devices;
    if (ben === undefined || chloe === undefined) throw new Error('expected three devices');
    // Ana numbers 20 actions of Chloe's, whose entries all miss Ben.
    entriesReachOnly(world, 3, ['Chloe']);
    const actions = Array.from({ length: 20 }, (_, at) => ({ by: 'Chloe', at }));
    for (const action of actions) chloe.logic.proposeAction(action);
    await world.settle();
    expect(appliedActions(chloe)).toEqual(actions);
    expect(appliedActions(ben)).toEqual([]);
    const fromChloe = typesReceived(ben, chloe);

    world.network.silence('Ana');
    await world.pass(10_000);
    // Ben fetched Chloe's log in two pages, then numbered his own action after it.
    expect(fromChloe().filter((t) => t === 'Entries')).toHaveLength(2);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    for (const member of [ben, chloe]) {
      expect(appliedActions(member)).toEqual([...actions, { by: 'Ben' }]);
    }
  });

  it('SC-20: Messages from an older epoch are refused', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // Given Ben became the leader of a new epoch while Ana was silent
    world.network.silence('Ana');
    await world.pass(10_000);
    expect(leads(ben, [ben, chloe])).toBe(true);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    const shown = ben.shown().appState;
    const fromAna = typesReceived(chloe, ana);

    // When Ana, back from silence, numbers an action as leader of the older epoch
    world.network.restore('Ana');
    // The merge that her return starts (SC-28) is held back: its summaries are lost.
    for (const [from, to] of [
      ['Ana', 'Ben'],
      ['Ana', 'Chloe'],
      ['Ben', 'Ana'],
      ['Chloe', 'Ana'],
    ] as const) {
      world.network.drop(from, to, ['GroupSummary']);
    }
    // Ana hears the others again, which ends her disconnection: she started no epoch of her own (SC-23).
    await world.pass(HEARTBEAT_INTERVAL);
    ana.logic.proposeAction({ by: 'Ana' });
    await world.settle();
    expect(leads(ana, [ana])).toBe(true);
    expect(epochOf(ana)).toBe(1);
    expect(numberedActions(ana).map(({ payload }) => payload)).toEqual([{ by: 'Ana' }]);
    expect(fromAna()).toContain('Entry');

    // Then neither Ben nor Chloe applies that action
    for (const member of [ben, chloe]) expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
    // And Ben and Chloe show the same app state
    expect(ben.shown().appState).toEqual(shown);
    expect(chloe.shown().appState).toEqual(shown);
  });

  it('DR-07: a hidden leader sends `Away`, the others replace it at once, and it follows the new leader', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    const fromAna = typesReceived(ben, ana);

    ana.visibility.hide();
    await world.settle();

    // No time passed: Ben leads a new epoch as soon as Ana's away notice
    // arrives; it names Ana, who follows him, since she is away in her own eyes.
    expect(fromAna()).toEqual(['Away', 'EpochAck']);
    expect(leads(ben, devices)).toBe(true);
    expect(devices.map(epochOf)).toEqual([2, 2, 2]);
    ben.logic.proposeAction({ by: 'Ben' });
    await world.settle();
    for (const member of devices) expect(appliedActions(member)).toEqual([{ by: 'Ben' }]);
  });

  it("DR-07: a hidden follower stays a participant, is not ranked, is named in the new leader's `EpochStarted` and follows it", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [ana, ben, chloe, dan] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');

    // Ben hides Qrew, then shows it again: he stays a participant, and his replica is unchanged.
    const replica = ben.logic.replica;
    ben.visibility.hide();
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(ben.logic.replica).toBe(replica);
    for (const member of devices) {
      expect(member.shown().participants.map(({ displayName }) => displayName)).toEqual(
        NAMES.slice(0, 4),
      );
    }

    // Ana goes silent while Ben is away: Chloe leads, and names Ben, who follows her.
    const started: unknown[] = [];
    onArrival(dan, (t, { body }) => {
      if (t === 'EpochStarted') started.push(body);
    });
    world.network.silence('Ana');
    await world.pass(10_000);
    expect(leads(chloe, [ben, chloe, dan])).toBe(true);
    expect(started).toEqual([
      expect.objectContaining({ members: [shownIdOf(ben), shownIdOf(chloe), shownIdOf(dan)] }),
    ]);
    expect([ben, chloe, dan].map(epochOf)).toEqual([2, 2, 2]);

    // Ben comes back: he goes on following Chloe.
    ben.visibility.show();
    await world.pass(SILENCE_TIMEOUT);
    expect(leads(chloe, [ben, chloe, dan])).toBe(true);
    chloe.logic.proposeAction({ by: 'Chloe' });
    await world.settle();
    for (const member of [ben, chloe, dan]) {
      expect(appliedActions(member)).toEqual([{ by: 'Chloe' }]);
    }
  });

  it('DR-07: a follower whose `Back` is lost is present again at its next `Heartbeat`, and ranked when the leader goes silent (P-ELECT-08)', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [, ben, chloe] = devices;
    if (ben === undefined || chloe === undefined) throw new Error('expected three devices');
    ben.visibility.hide();
    await world.pass(HEARTBEAT_INTERVAL);
    for (const other of ['Ana', 'Chloe']) world.network.drop('Ben', other, ['Back']);
    ben.visibility.show();
    await world.pass(HEARTBEAT_INTERVAL);

    // Ana goes silent: Ben, first in rank and present in Chloe's eyes, leads, with no second epoch.
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    expect(leads(ben, [ben, chloe])).toBe(true);
    expect([ben, chloe].map(epochOf)).toEqual([2, 2]);
  });

  it("DR-07: two leaders apart, one of which missed the other's `Back`, merge once they hear each other again (P-ELECT-08)", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [ana, ben, chloe] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined)
      throw new Error('expected three devices');
    // Ben hides, which Ana and Chloe hear; then nothing passes between him and them.
    ben.visibility.hide();
    await world.pass(HEARTBEAT_INTERVAL);
    split(world, ['Ana', 'Chloe'], ['Ben']);
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    // Ben shows Qrew again, his Back lost: he leads a group of one.
    ben.visibility.show();
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    expect(leads(ben, [ben])).toBe(true);
    expect(leads(ana, [ana, chloe])).toBe(true);

    // They hear each other again: one session, every member connected, within one merge.
    carryAgain(world, ['Ana', 'Chloe'], ['Ben']);
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    const leader = devices.find((member) => leads(member, devices));
    expect(leader).toBeDefined();
    expect(new Set(devices.map(epochOf)).size).toBe(1);
    for (const member of devices) {
      expect(member.shown().participants.every(({ connected }) => connected)).toBe(true);
    }
  });

  it("DR-03: a follower's kept proposals, the first not numbered when the leader goes silent, resent to the new leader after `EpochStarted` in their order, each applied once, and the new leader's own kept proposals numbered once it has caught up", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 3);
    const [, ben, chloe] = devices;
    if (ben === undefined || chloe === undefined) throw new Error('expected three devices');
    const toBen = typesReceived(ben, chloe);

    // Ana goes silent; Ben and Chloe each propose two actions in a row, the first lost on its way to her.
    world.network.silence('Ana');
    for (const at of [1, 2]) {
      ben.logic.proposeAction({ by: 'Ben', at });
      chloe.logic.proposeAction({ by: 'Chloe', at });
    }
    await world.settle();
    expect([ben, chloe].map((member) => member.logic.replica?.proposals.length)).toEqual([2, 2]);

    await world.pass(10_000);
    expect(leads(ben, [ben, chloe])).toBe(true);
    // Chloe acknowledged Ben's epoch, then resent her first proposal, then her second once it was numbered.
    // Before, Ana's link gone quiet, Chloe may have resent her first one towards Ana through Ben (Relays).
    const types = toBen().filter((t) => t !== 'Heartbeat' && t !== 'LinkState');
    expect(types.slice(types.indexOf('EpochAck'))).toEqual([
      'EpochAck',
      'ProposeAction',
      'ProposeAction',
    ]);
    const numbered = numberedActions(ben).map(({ payload }) => payload);
    expect(numbered).toEqual([
      { by: 'Ben', at: 1 },
      { by: 'Ben', at: 2 },
      { by: 'Chloe', at: 1 },
      { by: 'Chloe', at: 2 },
    ]);
    for (const member of [ben, chloe]) {
      expect(appliedActions(member)).toEqual(numbered);
      expect(member.logic.replica?.proposals).toEqual([]);
    }
  });

  it('DR-03: with four devices, an action that the old leader numbered and that reached only a third device (`drop`) is applied once, its resend reaching the new leader before it has caught up', async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [ana, ben, chloe, dan] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');
    // Ana numbers Dan's action; her entry reaches Chloe only, and Ana goes silent.
    const atBen: string[] = [];
    onArrival(ben, (t) => atBen.push(t));
    entriesReachOnly(world, 4, ['Chloe']);
    dan.logic.proposeAction({ by: 'Dan' });
    await world.settle();
    world.network.silence('Ana');
    expect(appliedActions(chloe)).toEqual([{ by: 'Dan' }]);
    expect([ben, dan].map(appliedActions)).toEqual([[], []]);
    expect(dan.logic.replica?.pending?.counter).toBe(1);
    const validate = vi.spyOn(ben.app, 'validate');

    await world.pass(10_000);
    expect(leads(ben, [ben, chloe, dan])).toBe(true);
    // Dan resent his action after acknowledging Ben's epoch; Ben fetched the entry from Chloe after it.
    const afterEpoch = atBen.slice(atBen.indexOf('EpochAck'));
    expect(afterEpoch.indexOf('ProposeAction')).toBeLessThan(afterEpoch.indexOf('Entries'));
    // Ben found it numbered: applied once by every participant, never validated again.
    expect(validate).not.toHaveBeenCalled();
    for (const member of [ben, chloe, dan]) {
      expect(appliedActions(member)).toEqual([{ by: 'Dan' }]);
    }
    expect(dan.logic.replica?.proposals).toEqual([]);
  });

  it("DR-03: after a failover whose new leader got no answer to its `EntriesRequest`, the source of the longer log, heard again, resyncs from the leader's `Snapshot` once the leader numbers its next action: its own action in the entries replaced shows `actionsLost`, its kept proposals that the `Snapshot` shows numbered are dropped, and the next one is numbered once", async () => {
    const world = new FakeWorld();
    const devices = await joinedInThatOrder(world, 4);
    const [ana, ben, chloe, dan] = devices;
    if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined)
      throw new Error('expected four devices');
    // Ana numbers Chloe's first action; its entry reaches Chloe only. Her second one is lost.
    entriesReachOnly(world, 4, ['Chloe']);
    chloe.logic.proposeAction({ by: 'Chloe', k: 1 });
    await world.settle();
    world.network.drop('Chloe', 'Ana', ['ProposeAction']);
    chloe.logic.proposeAction({ by: 'Chloe', k: 2 });
    await world.settle();
    expect(devices.map((member) => numberedActions(member).length)).toEqual([1, 0, 1, 0]);
    // Chloe goes silent as her EpochAck, the longest log, reaches Ben; her resend is lost.
    onArrival(ben, (t, { from }) => {
      if (t === 'EpochAck' && from === shownIdOf(chloe)) world.network.silence('Chloe');
    });
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ENTRIES_WAIT - 1);
    expect(numberedActions(ben)).toEqual([]);
    // Heard again just before Ben gives her up: his next entry, numbered on his own log,
    // shows Chloe that her log went another way, and she resyncs from his Snapshot.
    world.network.restore('Chloe');
    await world.pass(1);
    expect(leads(ben, [ben, chloe, dan])).toBe(true);
    dan.logic.proposeAction({ by: 'Dan' });
    await world.pass(1_000);
    expect(chloe.shown().messages.some(({ code }) => code === 'actionsLost')).toBe(true);
    for (const member of [ben, chloe, dan]) {
      expect(appliedActions(member)).toEqual([{ by: 'Chloe', k: 2 }, { by: 'Dan' }]);
    }
    expect(chloe.logic.replica?.proposals).toEqual([]);
    expect(dan.shown().messages.some(({ code }) => code === 'actionsLost')).toBe(false);
  });
});
