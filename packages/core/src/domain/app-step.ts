import type { AppJson } from './app-json.ts';
import type { Participant } from './participant.ts';

/** What the session asks of its app, in the domain's own types. */
export interface AppStep {
  initialState(members: readonly Participant[]): AppJson;
}
