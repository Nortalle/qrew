import type { Language } from '../domain/language.ts';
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
  /** Applies at once and is saved on the device (SC-33). */
  setLanguage(language: Language): void;
  /** Loads the device's saved record: the language chosen before (SC-33). */
  resumeAfterReload(): Promise<void>;
  /** The listener is called at once with the current state, then at each change. */
  subscribe(listener: StateListener): Unsubscribe;
}
