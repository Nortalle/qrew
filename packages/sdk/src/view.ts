import type { ComponentType } from 'react';
import type { Json, MessageCatalogs } from './index.ts';

/** What the shell gives an app's view. */
export interface AppViewProps<S extends Json> {
  readonly state: S;
}

/** A language of the app's catalogs: "en" or "fr", a key of MessageCatalogs (the SDK's own type, not the domain's). */
export type CatalogLanguage = keyof MessageCatalogs;

/** The view part of an app: its React view. */
export interface AppView<S extends Json> {
  readonly View: ComponentType<AppViewProps<S>>;
  /**
   * Called once by the shell's app registry: the view's own message functions
   * then read the shell's language from this function each time they draw a
   * text (ADR-0017, SC-33, SC-34). The shell draws the view again when the
   * language changes, so a view must not keep a text drawn in another one.
   * The shell itself draws the app's name from the logic part's `messages`.
   */
  followLanguage(language: () => CatalogLanguage): void;
}
