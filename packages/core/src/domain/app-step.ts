import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import type { Participant } from './participant.ts';

/** What the session asks of its app, in the domain's own types. */
export interface AppStep {
  initialState(members: readonly Participant[]): AppJson;
  /** Whether the app's rules accept the action of one of the members (SC-18). */
  validate(state: AppJson, action: Action, members: readonly Participant[]): boolean;
  apply(state: AppJson, action: Action): AppJson;
}
