import type { AppContract, AppParticipant, Json, ParticipantsChanged } from '@qrew/sdk';
import en from '../messages/en.json';
import fr from '../messages/fr.json';

export interface TestAppState {
  readonly actions: readonly Json[];
  readonly [key: string]: Json;
}

/**
 * The test app: an app behind the app contract, with the limits and the
 * refused actions that each test sets (ADR-0029). Its actions append to a
 * list; its rules refuse the actions it was given (SC-18); it records the
 * participant events it is told, each kind with its participant's
 * identifier, in its state's events (SC-35).
 */
export class TestAppLogic implements AppContract<TestAppState> {
  readonly id = 'test-app';
  readonly name = 'name';
  readonly messages = { en, fr };

  constructor(
    readonly minParticipants: number,
    readonly maxParticipants: number,
    private readonly refused: readonly Json[] = [],
  ) {}

  initialState(): TestAppState {
    return { actions: [] };
  }

  validate(_state: TestAppState, action: Json, _proposer: AppParticipant): boolean {
    const text = JSON.stringify(action);
    return !this.refused.some((refused) => JSON.stringify(refused) === text);
  }

  apply(state: TestAppState, action: Json): TestAppState {
    return { ...state, actions: [...state.actions, action] };
  }

  participantsChanged(
    state: TestAppState,
    { kind, participant }: ParticipantsChanged,
  ): TestAppState {
    const events = Array.isArray(state['events']) ? state['events'] : [];
    return { ...state, events: [...events, { kind, participant: participant.id }] };
  }
}

/** A field of an action that is an object, if the action has it. */
function fieldOf(action: Json, key: string): Json | undefined {
  if (typeof action !== 'object' || action === null || Array.isArray(action)) return undefined;
  return Object.entries(action).find(([name]) => name === key)?.[1];
}

/**
 * The display name of an action's proposer: the participant's current one,
 * or else the one that the action carries, taken when it was proposed, for
 * a proposer who left (SC-17, SC-29). An app's apply never sees the
 * proposer, so the view puts both in the action.
 */
export function proposerName(
  action: Json,
  participants: readonly AppParticipant[],
): string | undefined {
  const by = fieldOf(action, 'by');
  const current = participants.find(({ id }) => id === by)?.displayName;
  if (current !== undefined) return current;
  const carried = fieldOf(action, 'name');
  return typeof carried === 'string' ? carried : undefined;
}
