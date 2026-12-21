import type { AppContract, AppParticipant, Json } from '@qrew/sdk';
import en from '../messages/en.json';
import fr from '../messages/fr.json';

export interface TestAppState {
  readonly actions: readonly Json[];
  readonly [key: string]: Json;
}

/**
 * The test app: an app behind the app contract, with the limits and the
 * refused actions that each test sets (ADR-0029). Its actions append to a
 * list; its rules refuse the actions it was given (SC-18).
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
}
