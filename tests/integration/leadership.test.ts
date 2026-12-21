import { FakeWorld } from '@qrew/core/testing';
import type { Json } from '@qrew/sdk';
import { describe, expect, it, vi } from 'vitest';
import { type Device, device, join } from './devices.ts';

const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan', 'Eve', 'Fay', 'Gus', 'Hugo'];

/**
 * The first of the names creates a session of the test app, and the others
 * join it in that order, each through a QR handshake with the first.
 */
async function joinedInThatOrder(
  world: FakeWorld,
  count: number,
  refused: readonly Json[] = [],
): Promise<Device[]> {
  const devices = NAMES.slice(0, count).map((name, at) =>
    device(world, name, at + 1, 1, 8, false, refused),
  );
  const [leader, ...newcomers] = devices;
  if (leader === undefined) throw new Error('expected a device');
  leader.logic.createSession('test-app');
  leader.logic.setDisplayName(NAMES[0] ?? '');
  await world.settle();
  for (const [at, newcomer] of newcomers.entries()) {
    await join(world, leader, newcomer, NAMES[at + 1] ?? '');
  }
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
    devices.every((member) => member.logic.replica?.session.leader.compare(self) === 0)
  );
}

/** The actions that the device's leader numbered, as the device's log holds them, in order. */
function numberedActions(member: Device): { readonly n: number; readonly payload: Json }[] {
  return (member.logic.replica?.session.log ?? []).flatMap((entry) =>
    entry.kind === 'action' ? [{ n: entry.n, payload: entry.action.payload }] : [],
  );
}

/** The actions of the app state that the device shows. */
function appliedActions(member: Device): unknown {
  const state = member.shown().appState;
  return typeof state === 'object' && state !== null
    ? Object.entries(state).find(([key]) => key === 'actions')?.[1]
    : undefined;
}

describe('Order actions and replace a silent leader', () => {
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
});
