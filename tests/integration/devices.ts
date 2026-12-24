import { HEARTBEAT_INTERVAL, type ViewState } from '@qrew/core';
import {
  deviceIn,
  type FakeWorld,
  fail,
  joinThrough,
  MemoryStorage,
  NAMES,
  reloadIn,
  type TestDevice,
} from '@qrew/core/testing';
import type { Json } from '@qrew/sdk';
import { TestAppLogic } from '@qrew/test-app';
import { vi } from 'vitest';

/** One device of an integration test: the session logic on the world's fakes, with what it shows. */
export interface Device extends Omit<TestDevice, 'shown'> {
  /** The test app of the device's registry, whose rules a test can watch. */
  readonly app: TestAppLogic;
  /** The last state that the device showed; the test fails if it showed none. */
  readonly shown: () => ViewState;
}

/** The device with the test app, whose shown state fails the test when it showed none. */
function withApp(name: string, base: TestDevice, app: TestAppLogic): Device {
  return { ...base, app, shown: () => base.shown() ?? fail(`${name} shows nothing`) };
}

/**
 * A device whose registry holds the test app with these limits and refused
 * actions (SC-18); publishesRealAddress: whether its offers carry a local
 * address (DR-02).
 */
export function device(
  world: FakeWorld,
  name: string,
  seed: number,
  min = 1,
  max = 8,
  publishesRealAddress = false,
  refused: readonly Json[] = [],
): Device {
  const app = new TestAppLogic(min, max, refused);
  return withApp(
    name,
    deviceIn(world, name, seed, [app], new MemoryStorage(), publishesRealAddress),
    app,
  );
}

/**
 * The device's page reloads (K5, SC-25): its links close, its old page stops,
 * and a new session logic starts on new fakes with the same storage and the
 * same app, a Random port of this seed standing for a new page's draw. The
 * test calls resumeAfterReload, as the shell does at each page load.
 */
export function reload(world: FakeWorld, member: Device, name: string, seed: number): Device {
  const app = new TestAppLogic(member.app.minParticipants, member.app.maxParticipants);
  return withApp(name, reloadIn(world, member, seed, [app]), app);
}

/**
 * The first of the names creates a session of the test app with these
 * limits and refused actions, and the next count − 1 join it in that order,
 * each through a QR handshake with the first; the forwarded handshakes then
 * link every pair. The test fails if a device does not list every name right
 * after the joins, before one heartbeat interval passes.
 */
export async function testAppSession(
  world: FakeWorld,
  count: number,
  min = 1,
  max = 8,
  refused: readonly Json[] = [],
): Promise<Device[]> {
  const devices = NAMES.slice(0, count).map((name, at) =>
    device(world, name, at + 1, min, max, false, refused),
  );
  const [leader, ...newcomers] = devices;
  if (leader === undefined) fail('expected a device');
  leader.logic.createSession('test-app');
  leader.logic.setDisplayName(NAMES[0]);
  await world.settle();
  for (const [at, newcomer] of newcomers.entries()) {
    await joinThrough(leader, newcomer, NAMES[at + 1] ?? '');
  }
  // Each device lists every name before a heartbeat could repair a missed entry.
  const names = NAMES.slice(0, count).toSorted().join();
  for (const member of devices) {
    const listed = member.shown().participants.map(({ displayName }) => displayName);
    if (listed.toSorted().join() !== names)
      fail(`expected ${member.transport.name} to list ${names}`);
  }
  await world.pass(HEARTBEAT_INTERVAL);
  return devices;
}

/** The participant's identifier as the view shows it, and as the app and the envelopes' `from` carry it (the toolkit's `encodedId`). */
export const shownIdOf = (member: Device): string =>
  member.shown().participants.find(({ isLocal }) => isLocal)?.id ?? '';

/** The messages that each spied receiver got, in order, since its first spy. */
const receivedBy = new WeakMap<Device, { readonly t: string; readonly from: string }[]>();

/**
 * The types of the messages that the receiver gets from the sender, by any
 * route, from now on; the sender is named by its participant identifier,
 * which the envelope's `from` carries. A receiver may be spied for several
 * senders.
 */
export function typesReceived(receiver: Device, sender: Device): () => readonly string[] {
  let received = receivedBy.get(receiver);
  if (received === undefined) {
    const log: { readonly t: string; readonly from: string }[] = [];
    const message = receiver.logic.message.bind(receiver.logic);
    vi.spyOn(receiver.logic, 'message').mockImplementation((link, bytes) => {
      log.push(JSON.parse(String.fromCharCode(...bytes)));
      message(link, bytes);
    });
    receivedBy.set(receiver, log);
    received = log;
  }
  const since = received.length;
  const all = received;
  return () => {
    const self = shownIdOf(sender);
    return all.slice(since).flatMap(({ t, from }) => (from === self ? [t] : []));
  };
}
