import type { ViewState } from './view-state.ts';

export interface StateListener {
  changed(state: ViewState): void;
}

export type Unsubscribe = () => void;

/** What the screens may ask of the session logic. */
export interface SessionApi {
  createSession(appId: string): void;
  setDisplayName(name: string): void;
  cancelHandshake(): void;
  /** The listener is called at once with the current state, then at each change. */
  subscribe(listener: StateListener): Unsubscribe;
}
