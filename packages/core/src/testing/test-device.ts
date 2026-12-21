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

/** One device alone, in a world of its own. */
export function testDevice(storage: Storage = new MemoryStorage(), seed = 7): TestDevice {
  return deviceIn(new FakeWorld(), 'Ana', seed, [listApp], storage);
}
