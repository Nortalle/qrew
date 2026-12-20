import type { Session } from './session.ts';

/** A domain event, as the commands that change the session tell it. */
export type DomainEvent = never;

/** The result of a command: the new session and the domain events, in order. */
export interface Applied {
  readonly session: Session;
  readonly events: readonly DomainEvent[];
}
