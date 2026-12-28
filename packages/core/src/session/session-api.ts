import type { AppJson } from '../domain/app-json.ts';
import type { Language } from '../domain/language.ts';
import type { ViewState } from './view-state.ts';

export interface StateListener {
  changed(state: ViewState): void;
}

export type Unsubscribe = () => void;

/** What the screens may ask of the session logic. */
export interface SessionApi {
  createSession(appId: string): void;
  /** The fragment of an offer's URL, opened by the phone's camera app (SC-07). */
  joinFromOffer(fragment: string): void;
  setDisplayName(name: string): void;
  /** Starts a QR handshake: the camera first, then the offer (SC-06). */
  inviteSomeone(): void;
  /** Opens the camera view: for an offer on the home screen, for the answer once the offer is shown. */
  readACode(): void;
  showMyCodeAgain(): void;
  /** After a link that did not open (SC-10, SC-11). */
  swapRoles(): void;
  cancelHandshake(): void;
  /**
   * The app's view proposes an action: kept after this device's earlier
   * ones, in order, and numbered by the leader if the app's rules accept it
   * (SC-17, SC-18, DR-03).
   */
  proposeAction(action: AppJson): void;
  /**
   * Dismisses a status message that stays until dismissed, by its
   * identifier: its "Dismiss message" button (sc-28-actions-discarded, and
   * the lost actions after a resync, SC-28, DR-03).
   */
  dismissMessage(id: number): void;
  /** Sound and vibration while reading a code, saved on the device (DR-05). */
  setFeedback(on: boolean): void;
  /** Applies at once and is saved on the device (SC-33). */
  setLanguage(language: Language): void;
  /**
   * Leaves the session at once: the others are told and go on, and the
   * device shows the home screen, its record keeping only the language and
   * the sound and vibration choice (SC-29).
   */
  leave(): void;
  /** Loads the device's saved record: the language chosen before (SC-33). */
  resumeAfterReload(): Promise<void>;
  /** The listener is called at once with the current state, then at each change. */
  subscribe(listener: StateListener): Unsubscribe;
}
