import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import type { DomainEvent } from './applied.ts';
import type { Participant } from './participant.ts';

/** What the session asks of its app, in the domain's own types. */
export interface AppStep {
  initialState(members: readonly Participant[]): AppJson;
  /** Whether the app's rules accept the action of one of the members (SC-18). */
  validate(state: AppJson, action: Action, members: readonly Participant[]): boolean;
  apply(state: AppJson, action: Action): AppJson;
  /**
   * Once the app has started, at each membership entry: its domain event, the
   * subject as it was before the entry (a newcomer as admitted), and the
   * members after it (SC-35).
   */
  participantsChanged(
    state: AppJson,
    event: DomainEvent,
    subject: Participant,
    members: readonly Participant[],
  ): AppJson;
}
