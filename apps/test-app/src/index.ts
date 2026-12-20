import type { AppContract, Json } from '@qrew/sdk';
import en from '../messages/en.json';
import fr from '../messages/fr.json';

export interface TestAppState {
  readonly actions: readonly Json[];
  readonly [key: string]: Json;
}

/** The test app: an app behind the app contract, with the limits each test sets (ADR-0029). */
export class TestAppLogic implements AppContract<TestAppState> {
  readonly id = 'test-app';
  readonly name = 'name';
  readonly messages = { en, fr };

  constructor(
    readonly minParticipants: number,
    readonly maxParticipants: number,
  ) {}

  initialState(): TestAppState {
    return { actions: [] };
  }
}
