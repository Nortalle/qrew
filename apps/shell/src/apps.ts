import type { AppContract, Json } from '@qrew/sdk';
import type { AppView } from '@qrew/sdk/view';
import { TestAppLogic } from '@qrew/test-app';
import { testAppView } from '@qrew/test-app/view';

/** A built-in app: its logic for the session, its view for the screens. */
export interface RegisteredApp {
  readonly contract: AppContract<Json>;
  readonly view: AppView<Json>;
}

export function registered<S extends Json>(
  contract: AppContract<S>,
  view: AppView<S>,
): RegisteredApp {
  // The state that reaches the view comes from this app's own initialState and rules, so it is an S.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return { contract, view: view as AppView<Json> };
}

/** The app registry: the only place that changes when an app is added (K7). */
export const apps: readonly RegisteredApp[] = [
  // Until the shared counter arrives (ADR-0029).
  registered(new TestAppLogic(1, 8), testAppView),
];
