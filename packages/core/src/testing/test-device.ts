import type { AppContract, Json } from '@qrew/sdk';
import type { Storage } from '../ports/storage.ts';
import { SessionLogic } from '../session/session-logic.ts';
import type { ViewState } from '../session/view-state.ts';
import { type FakeDevice, FakeWorld, TEST_OFFER_PREFIX } from './fake-world.ts';
import { MemoryStorage } from './memory-storage.ts';

// A minimal app, defined here: no file under packages/ imports an app (ADR-0029).
export const listApp: AppContract<Json> = {
  id: 'list',
  name: 'name',
  minParticipants: 1,
  maxParticipants: 8,
  messages: { en: { name: 'List' }, fr: { name: 'Liste' } },
  initialState: (participants) => ({ names: participants.map((p) => p.displayName) }),
  validate: () => true,
  apply: (state, action) => ({ before: state, action }),
  participantsChanged: (state) => state,
};

/** One device's session logic on a world's fakes, with the last state it showed. */
export interface TestDevice extends FakeDevice {
  readonly logic: SessionLogic;
  readonly shown: () => ViewState | undefined;
  /** Settles the device's world. */
  readonly settle: () => Promise<void>;
}

/**
 * A device of this world: for the session logic's unit tests only (not
 * exported). publishesRealAddress: whether its offers carry a local address (DR-02).
 */
export function deviceIn(
  world: FakeWorld,
  name: string,
  seed: number,
  apps: readonly AppContract<Json>[] = [listApp],
  storage: Storage = new MemoryStorage(),
  publishesRealAddress = false,
): TestDevice {
  const fakes = world.device(name, seed, storage, publishesRealAddress);
  const logic = new SessionLogic(fakes.ports, apps, TEST_OFFER_PREFIX);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return { ...fakes, logic, shown: () => shown, settle: () => world.settle() };
}

/** The device's page reloads: a new session logic on new fakes, the same storage, a Random port of this seed (K5, SC-25). */
export function reloadIn(
  world: FakeWorld,
  device: TestDevice,
  seed: number,
  apps: readonly AppContract<Json>[] = [listApp],
): TestDevice {
  const fakes = world.reload(device, seed);
  const logic = new SessionLogic(fakes.ports, apps, TEST_OFFER_PREFIX);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return { ...fakes, logic, shown: () => shown, settle: () => world.settle() };
}

/** One device alone, in a world of its own. */
export function testDevice(storage: Storage = new MemoryStorage(), seed = 7): TestDevice {
  return deviceIn(new FakeWorld(), 'Ana', seed, [listApp], storage);
}

/** The code that a device shows. */
export function codeOf(device: TestDevice): string {
  const code = device.shown()?.code;
  if (code === undefined) throw new Error(`expected a code, on ${String(device.shown()?.screen)}`);
  return code;
}

/** The creator's session of the list app, under this display name. */
export async function sessionOf(creator: TestDevice, name: string): Promise<TestDevice> {
  creator.logic.createSession(listApp.id);
  creator.logic.setDisplayName(name);
  await creator.settle();
  return creator;
}

/** The newcomer joins through one QR handshake with the participant, with the phone's camera app. */
export async function joinThrough(
  participant: TestDevice,
  newcomer: TestDevice,
  name: string,
): Promise<void> {
  participant.logic.inviteSomeone();
  await participant.settle();
  const offer = codeOf(participant);
  newcomer.logic.joinFromOffer(offer.slice(offer.indexOf('#') + 1));
  newcomer.logic.setDisplayName(name);
  await newcomer.settle();
  participant.logic.readACode();
  participant.camera.play([{ kind: 'codeRead', text: codeOf(newcomer) }]);
  await participant.settle();
}
