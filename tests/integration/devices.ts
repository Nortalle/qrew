import { SessionLogic, type ViewState } from '@qrew/core';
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

/**
 * The types of the messages that the receiver gets from the sender, by any
 * route, from now on; the sender is named by its participant identifier,
 * which the envelope's `from` carries.
 */
export function typesReceived(receiver: Device, sender: Device): () => readonly string[] {
  const received: { readonly t: string; readonly from: string }[] = [];
  const message = receiver.logic.message.bind(receiver.logic);
  vi.spyOn(receiver.logic, 'message').mockImplementation((link, bytes) => {
    received.push(JSON.parse(String.fromCharCode(...bytes)));
    message(link, bytes);
  });
  return () => {
    const self = sender.shown().participants.find(({ isLocal }) => isLocal)?.id;
    return received.flatMap(({ t, from }) => (from === self ? [t] : []));
  };
}
