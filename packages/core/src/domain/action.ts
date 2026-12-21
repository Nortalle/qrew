import type { AppJson } from './app-json.ts';
import type { ParticipantId } from './participant-id.ts';

/** An app's action, with its proposer and that proposer's proposal counter (DR-03). */
export interface Action {
  readonly proposer: ParticipantId;
  readonly counter: number;
  readonly payload: AppJson;
}
