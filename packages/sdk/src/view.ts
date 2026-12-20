import type { ComponentType } from 'react';
import type { Json } from './index.ts';

/** What the shell gives an app's view. */
export interface AppViewProps<S extends Json> {
  readonly state: S;
}

/** The view part of an app: its React view. */
export interface AppView<S extends Json> {
  readonly View: ComponentType<AppViewProps<S>>;
}
