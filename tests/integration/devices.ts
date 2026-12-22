import { HEARTBEAT_INTERVAL, SILENCE_TIMEOUT, SessionLogic, type ViewState } from '@qrew/core';
import {
  type FakeDevice,
  type FakeWorld,
  MemoryStorage,
  TEST_OFFER_PREFIX,
} from '@qrew/core/testing';
import type { Json } from '@qrew/sdk';
import { TestAppLogic } from '@qrew/test-app';
import { vi } from 'vitest';

/** One device of an integration test: the session logic on the world's fakes, with what it shows. */
export interface Device extends FakeDevice {
  readonly logic: SessionLogic;
  /** The test app of the device's registry, whose rules a test can watch. */
  readonly app: TestAppLogic;
  readonly shown: () => ViewState;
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
  const fakes = world.device(name, seed, new MemoryStorage(), publishesRealAddress);
  const app = new TestAppLogic(min, max, refused);
  const logic = new SessionLogic(fakes.ports, [app], TEST_OFFER_PREFIX);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return {
    ...fakes,
    logic,
    app,
    shown: () => {
      if (shown === undefined) throw new Error(`${name} shows nothing`);
      return shown;
    },
  };
}

/**
 * The device's page reloads (K5, SC-25): its links close, its old page stops,
 * and a new session logic starts on new fakes with the same storage and the
 * same app, a Random port of this seed standing for a new page's draw. The
 * test calls resumeAfterReload, as the shell does at each page load.
 */
export function reload(world: FakeWorld, member: Device, name: string, seed: number): Device {
  const fakes = world.reload(member, seed);
  const app = new TestAppLogic(member.app.minParticipants, member.app.maxParticipants);
  const logic = new SessionLogic(fakes.ports, [app], TEST_OFFER_PREFIX);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return {
    ...fakes,
    logic,
    app,
    shown: () => {
      if (shown === undefined) throw new Error(`${name} shows nothing`);
      return shown;
    },
  };
}

/** The code that a device shows. */
export function code(shower: Device): string {
  const shown = shower.shown().code;
  if (shown === undefined) throw new Error(`no code on ${shower.shown().screen}`);
  return shown;
}

/** The reader's camera reads a code. */
export async function read(world: FakeWorld, reader: Device, text: string): Promise<void> {
  reader.camera.play([{ kind: 'codeRead', text }]);
  await world.settle();
}

/** The fragment of an offer's URL, as the phone's camera app opens it. */
export const fragment = (url: string): string => url.slice(url.indexOf('#') + 1);

/** The newcomer joins the participant's session through one QR handshake, with the phone's camera app. */
export async function join(
  world: FakeWorld,
  participant: Device,
  newcomer: Device,
  name: string,
): Promise<void> {
  participant.logic.inviteSomeone();
  await world.settle();
  newcomer.logic.joinFromOffer(fragment(code(participant)));
  newcomer.logic.setDisplayName(name);
  await world.settle();
  participant.logic.readACode();
  await read(world, participant, code(newcomer));
}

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
    const self = sender.shown().participants.find(({ isLocal }) => isLocal)?.id;
    return all.slice(since).flatMap(({ t, from }) => (from === self ? [t] : []));
  };
}

/** Every link of the device closes: nothing passes between it and the others any more. */
export async function disconnect(world: FakeWorld, member: Device, name: string): Promise<void> {
  for (const link of world.network.openLinks(name)) member.transport.close(link);
  await world.pass(SILENCE_TIMEOUT + 2 * HEARTBEAT_INTERVAL);
}

/**
 * The returner comes back through a QR handshake with the participant: the
 * participant shows its code through "Invite someone", the returner reads it
 * with "Read a code", and the participant reads the returner's answer.
 */
export async function comeBack(
  world: FakeWorld,
  returner: Device,
  participant: Device,
): Promise<void> {
  participant.logic.inviteSomeone();
  await world.settle();
  returner.logic.readACode();
  await world.settle();
  await read(world, returner, code(participant));
  participant.logic.readACode();
  await read(world, participant, code(returner));
  // The forwarded handshakes that the return opens.
  await world.pass(HEARTBEAT_INTERVAL);
}
