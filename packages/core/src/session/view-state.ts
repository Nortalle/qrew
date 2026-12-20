import type { AppJson } from '../domain/app-json.ts';
import type { Language } from '../domain/language.ts';

/** The screen to show, one per state of the mockups that the session logic reaches. */
export type Screen = 'shell' | 'displayName' | 'session';

/** A participant, as the screens show it. */
export interface ParticipantView {
  /** Opaque: the screens compare identifiers and never read them. */
  readonly id: string;
  readonly displayName: string;
  readonly connected: boolean;
  readonly isLocal: boolean;
}

/** The state that the screens show. */
export interface ViewState {
  readonly screen: Screen;
  readonly appId?: string;
  readonly appState?: AppJson;
  readonly participants: readonly ParticipantView[];
  /** The language chosen on this device; absent: the browser's (SC-32). */
  readonly language?: Language;
}
