import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../protocol/constants.ts';
import { FakeWorld } from './fake-world.ts';
import { MemoryStorage } from './memory-storage.ts';
import { fail } from './session-queries.ts';
import {
  codeOf,
  deviceIn,
  joinThrough,
  listApp,
  read,
  sessionOf,
  type TestDevice,
} from './test-device.ts';

/** The display names of the devices that the scenarios make, in that order. */
export const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan', 'Eve', 'Fay', 'Gus', 'Hugo'] as const;

/**
 * Ana's session of the list app, which the next
 * count − 1 of Ben, Chloe and Dan join in that order through her; the others
 * stay out of any session.
 */
export async function sessionWith(count: number): Promise<{
  world: FakeWorld;
  ana: TestDevice;
  ben: TestDevice;
  chloe: TestDevice;
  dan: TestDevice;
  devices: TestDevice[];
}> {
  const world = new FakeWorld();
  const [ana, ben, chloe, dan] = NAMES.slice(0, 4).map((name, at) =>
    deviceIn(world, name, at + 1, [listApp], new MemoryStorage()),
  );
  if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
    fail('expected four devices');
  }
  const devices = [ana, ben, chloe, dan].slice(0, count);
  await sessionOf(ana, 'Ana');
  for (const [at, other] of devices.slice(1).entries()) {
    await joinThrough(ana, other, NAMES[at + 1] ?? '');
  }
  return { world, ana, ben, chloe, dan, devices };
}

/** Nothing passes between the two groups any more, either way; their links stay open (spike H-06). */
export function split(world: FakeWorld, one: readonly string[], other: readonly string[]): void {
  for (const a of one) {
    for (const b of other) {
      world.network.drop(a, b);
      world.network.drop(b, a);
    }
  }
}

/** Every link between the two groups carries messages again. */
export function carryAgain(
  world: FakeWorld,
  one: readonly string[],
  other: readonly string[],
): void {
  for (const a of one) for (const b of other) world.network.carryAgain(a, b);
}

/** Every link of the device closes, and the others find it silent: it leads a group of one. */
export async function cutOff(
  world: FakeWorld,
  device: Pick<TestDevice, 'transport'>,
): Promise<void> {
  for (const link of world.network.openLinks(device.transport.name)) device.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}

/** The returner comes back through a QR handshake with the participant, reading its code with "Read a code". */
export async function comeBack(
  world: FakeWorld,
  returner: TestDevice,
  participant: TestDevice,
): Promise<void> {
  participant.logic.inviteSomeone();
  await world.settle();
  returner.logic.readACode();
  await world.settle();
  await read(world, returner, codeOf(participant));
  participant.logic.readACode();
  await read(world, participant, codeOf(returner));
}

/** The returner comes back as comeBack says, and the forwarded handshakes that the return opens link it to the others. */
export async function comeBackLinked(
  world: FakeWorld,
  returner: TestDevice,
  participant: TestDevice,
): Promise<void> {
  await comeBack(world, returner, participant);
  await world.pass(HEARTBEAT_INTERVAL);
}

/**
 * Dan's devices goes silent, numbered disconnected by Ana, so that the
 * messages of Dan's that a test makes arrive show another leader alone.
 */
export async function danSilent(world: FakeWorld): Promise<void> {
  world.network.silence('Dan');
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}
