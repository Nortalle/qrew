import type { ComponentType } from 'react';
import type { Json, MessageCatalogs } from './index.ts';

/** What the shell gives an app's view. */
export interface AppViewProps<S extends Json> {
  readonly state: S;
}

/** A language of Qrew: one of the app's catalogs. */
export type Language = keyof MessageCatalogs;

/** The view part of an app: its React view. */
export interface AppView<S extends Json> {
  readonly View: ComponentType<AppViewProps<S>>;
  /**
   * Called once by the shell when it registers the app: the view's messages
   * then read the shell's language from this function, which gives the
   * language of the screen being drawn (ADR-0017, SC-33, SC-34).
   */
  followLanguage(language: () => Language): void;
}
