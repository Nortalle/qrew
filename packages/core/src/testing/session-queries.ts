import type { ParticipantId } from '../domain/participant-id.ts';
import { Epoch } from '../domain/epoch.ts';
import type { SessionLogic } from '../session/session-logic.ts';
import type { ViewState } from '../session/view-state.ts';

/** What a query reads of a device under test: its session logic and the last state it showed. */
export interface Queried {
  readonly logic: SessionLogic;
  readonly shown: () => ViewState | undefined;
}

/** Fails the test with this message. */
export function fail(message: string): never {
  throw new Error(message);
}

/** The last state that the device showed; the test fails if it showed none. */
export const shownBy = (device: Queried): ViewState =>
  device.shown() ?? fail('expected the device to show a state');

/** The device's participant identifier; the test fails if it is in no session. */
export const idOf = (device: Pick<Queried, 'logic'>): ParticipantId =>
  device.logic.replica?.self ?? fail('expected a member');

/** Whether the first device's participant identifier is the smaller one; the test fails if either is in no session. */
export const isSmaller = (first: Pick<Queried, 'logic'>, other: Pick<Queried, 'logic'>): boolean =>
  idOf(first).compare(idOf(other)) < 0;

/** The epoch of that number; the test fails if the number is not one. */
export const epoch = (number: number): Epoch => Epoch.of(number) ?? fail('expected an epoch');

/** The number of the epoch that the device's replica is in. */
export const epochOf = (device: Pick<Queried, 'logic'>): number | undefined =>
  device.logic.replica?.session.epoch.number;

/** Whether the device follows the other device as its leader; the test fails if the other is in no session. */
export const follows = (device: Pick<Queried, 'logic'>, leader: Pick<Queried, 'logic'>): boolean =>
  device.logic.replica?.session.leader.equals(idOf(leader)) === true;

/** The entries that the device numbered or applied after this number: an action's payload, or the entry's kind. */
export const entriesAfter = (device: Pick<Queried, 'logic'>, n: number): unknown[] =>
  (device.logic.replica?.session.log ?? [])
    .filter((entry) => entry.n > n)
    .map((entry) => (entry.kind === 'action' ? entry.action.payload : entry.kind));

/** The codes of the messages that the device shows. */
export const codes = (device: Queried): ViewState['messages'][number]['code'][] =>
  shownBy(device).messages.map(({ code }) => code);

/** The display names as the device lists them, each with whether it shows it connected. */
export const listed = (device: Queried): (string | boolean)[][] =>
  shownBy(device).participants.map(({ displayName, connected }) => [displayName, connected]);

/** The actions of the app state that the device shows. */
export function appliedActions(device: Queried): unknown {
  const state = shownBy(device).appState;
  return typeof state === 'object' && state !== null
    ? Object.entries(state).find(([key]) => key === 'actions')?.[1]
    : undefined;
}
