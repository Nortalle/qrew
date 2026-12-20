import type { AppContract, Json } from '@qrew/sdk';
import type { Storage } from '../ports/storage.ts';
import { SessionLogic } from '../session/session-logic.ts';
import type { ViewState } from '../session/view-state.ts';
import { MemoryStorage } from './memory-storage.ts';
import { SeededRandom } from './seeded-random.ts';

// A minimal app, defined here: no file under packages/ imports an app (ADR-0029).
export const listApp: AppContract<Json> = {
  id: 'list',
  name: 'name',
  minParticipants: 1,
  maxParticipants: 8,
  messages: { en: { name: 'List' }, fr: { name: 'Liste' } },
  initialState: (participants) => ({ names: participants.map((p) => p.displayName) }),
};

/** One device's session logic on fakes, with the last state it showed: for the session logic's unit tests only (not exported). */
export function testDevice(
  storage: Storage = new MemoryStorage(),
  seed = 7,
): { logic: SessionLogic; shown: () => ViewState | undefined } {
  const logic = new SessionLogic({ random: new SeededRandom(seed), storage }, [listApp]);
  let shown: ViewState | undefined;
  logic.subscribe({ changed: (state) => (shown = state) });
  return { logic, shown: () => shown };
}
