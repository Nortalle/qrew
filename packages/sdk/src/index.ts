/** A JSON value: an app's state, or one of its actions. */
export type Json =
  null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };

/** A key of an app's message catalogs. */
export type MessageKey = string;

/** One language's messages of an app, by key. */
export type Catalog = Readonly<Record<MessageKey, string>>;

/** An app's messages in each language of Qrew. */
export interface MessageCatalogs {
  readonly en: Catalog;
  readonly fr: Catalog;
}

/** A participant, as an app sees it. */
export interface AppParticipant {
  /** Opaque: an app compares identifiers and never reads them. */
  readonly id: string;
  readonly displayName: string;
  readonly connected: boolean;
}

/**
 * What an app gives Qrew: its identity, its limits and its rules (logic part,
 * no React). S and A are the app's own JSON types for its state and its actions.
 */
export interface AppContract<S extends Json, A extends Json = Json> {
  readonly id: string;
  /** The key of the app's name in its catalogs. */
  readonly name: MessageKey;
  readonly minParticipants: number;
  readonly maxParticipants: number;
  readonly messages: MessageCatalogs;
  initialState(participants: readonly AppParticipant[]): S;
  /** Whether the app's rules accept the action; asked on the leader only (SC-18). */
  validate(state: S, action: A, proposer: AppParticipant): boolean;
  /** The state once the action is applied; every replica applies it in the leader's order, so it must be pure (SC-17). */
  apply(state: S, action: A): S;
}
