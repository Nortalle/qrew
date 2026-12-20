import type { AppJson } from '../domain/app-json.ts';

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
}
