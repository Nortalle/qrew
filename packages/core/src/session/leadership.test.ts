import { describe, expect, it, vi } from 'vitest';
import type { ParticipantId } from '../domain/participant-id.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { HEARTBEAT_INTERVAL } from '../protocol/constants.ts';
import { decodeUtf8 } from '../protocol/utf8.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import {
  deviceIn,
  joinThrough,
  listApp,
  sessionOf,
  type TestDevice,
} from '../testing/test-device.ts';

const NAMES = ['Ana', 'Ben', 'Chloe', 'Dan'] as const;

/**
 * Ana's session of the list app, which the next count − 1 devices join in
 * that order through her; the others stay out of any session.
 */
async function sessionWith(count: number) {
  const world = new FakeWorld();
  const [ana, ben, chloe, dan] = NAMES.map((name, at) =>
    deviceIn(world, name, at + 1, [listApp], new MemoryStorage()),
  );
  if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
    throw new Error('expected four devices');
  }
  const devices = [ana, ben, chloe, dan].slice(0, count);
  await sessionOf(ana, 'Ana');
  for (const [at, other] of devices.slice(1).entries()) {
    await joinThrough(ana, other, NAMES[at + 1] ?? '');
  }
  return { world, ana, ben, chloe, dan, devices };
}

function fail(message: string): never {
  throw new Error(message);
}

interface Sent {
  readonly t: string;
  readonly body: Record<string, unknown>;
}

/** The envelopes that the device's transport sends from now on, as JSON. */
function sentBy(device: TestDevice): () => Sent[] {
  const sent = vi.spyOn(device.transport, 'send');
  const from = sent.mock.calls.length;
  return () =>
    sent.mock.calls.slice(from).map(([, bytes]): Sent => JSON.parse(decodeUtf8(bytes) ?? ''));
}

const idOf = (device: TestDevice): ParticipantId =>
  device.logic.replica?.self ?? fail('expected a member');

/** The device's participant identifier, as the envelopes carry it. */
const encodedId = (device: TestDevice) => toBase64Url(idOf(device).bytes);

describe('SessionLogic, heartbeats', () => {
  it('DR-07: a member sends a `Heartbeat` every `HEARTBEAT_INTERVAL`, with the leader it follows and its last entry, and a device in no session sends none', async () => {
    const { world, ana, ben } = await sessionWith(2);
    const sent = sentBy(ben);
    await world.pass(HEARTBEAT_INTERVAL * 3);
    const beats = sent().filter(({ t }) => t === 'Heartbeat');
    expect(beats).toHaveLength(3);
    const last = ben.logic.replica?.session.last;
    expect(beats[0]?.body).toEqual({
      leader: encodedId(ana),
      lastSequence: last?.n,
      lastEntryEpoch: last?.epoch.number,
    });

    const alone = deviceIn(world, 'Eve', 5, [listApp], new MemoryStorage());
    const none = sentBy(alone);
    await world.pass(HEARTBEAT_INTERVAL * 3);
    expect(none()).toEqual([]);
  });
});
