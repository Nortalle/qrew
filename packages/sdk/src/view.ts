import type { ComponentType } from 'react';
import type { AppParticipant, Json, MessageCatalogs } from './index.ts';

/** What the shell gives an app's view. */
export interface AppViewProps<S extends Json, A extends Json = Json> {
  readonly state: S;
  /** The session's participants, in seniority order. */
  readonly participants: readonly AppParticipant[];
  /** The participant on this device. */
  readonly local: AppParticipant;
  /**
   * Proposes an action. The platform keeps this device's proposals in the
   * order they are made and drops none: it sends them to the leader one at a
   * time, the next once the one before is numbered or refused. The leader
   * numbers each action that the app's rules accept, and every participant
   * applies it in the leader's order. An action that the rules refuse is
   * applied by no participant, and the app is not told. A view that wants to
   * avoid refused actions checks the app's rules on its own state before
   * proposing, knowing that this state may be behind the leader's.
   */
  readonly propose: (action: A) => void;
}

/** A language of the app's catalogs: "en" or "fr", a key of MessageCatalogs (the SDK's own type, not the domain's). */
export type CatalogLanguage = keyof MessageCatalogs;

/** The view part of an app: its React view. */
export interface AppView<S extends Json, A extends Json = Json> {
  readonly View: ComponentType<AppViewProps<S, A>>;
  /**
   * Called once by the shell's app registry: the view's own message functions
   * then read the shell's language from this function each time they draw a
   * text (ADR-0017, SC-33, SC-34). The shell draws the view again when the
   * language changes, so a view must not keep a text drawn in another one.
   * The shell itself draws the app's name from the logic part's `messages`.
   */
  followLanguage(language: () => CatalogLanguage): void;
}
