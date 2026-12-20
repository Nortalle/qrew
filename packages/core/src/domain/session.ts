import type { AppJson } from './app-json.ts';
import type { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import type { Applied } from './applied.ts';
import type { Participant } from './participant.ts';
import type { ParticipantId } from './participant-id.ts';
import type { SessionId } from './session-id.ts';

/** The session aggregate. Every command returns a new Session; nothing changes in place. */
export class Session {
  private constructor(
    readonly id: SessionId,
    readonly appId: string,
    readonly limits: AppLimits,
    readonly leader: ParticipantId,
    readonly members: readonly Participant[],
    readonly appState: AppJson | undefined,
  ) {}

  get started(): boolean {
    return this.appState !== undefined;
  }

  /**
   * Creating a session counts as joining it: its creator is its first member and leader (SC-01, I-03).
   * The app starts only once its minimum is reached: at once for a minimum of 1 (SC-01, SC-02).
   */
  static create(
    id: SessionId,
    appId: string,
    limits: AppLimits,
    creator: Participant,
    app: AppStep,
  ): Applied {
    const members = [creator];
    const appState = members.length >= limits.min ? app.initialState(members) : undefined;
    return { session: new Session(id, appId, limits, creator.id, members, appState), events: [] };
  }
}
