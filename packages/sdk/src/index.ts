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

/** What changed for a participant: joined, came back, is disconnected, or left (SC-35). */
export type ChangeKind = 'joined' | 'cameBack' | 'disconnected' | 'left';

/** A participant change, as an app is told it (SC-35). */
export interface ParticipantsChanged {
  readonly kind: ChangeKind;
  /** The participant as it was before the change: a newcomer as admitted, one who left with its name. */
  readonly participant: AppParticipant;
  /** The session's participants after the change, in seniority order. */
  readonly participants: readonly AppParticipant[];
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
  /**
   * The state once a participant joined, came back, was disconnected or left;
   * called once the app has started, on every replica in the leader's order,
   * so it must be pure. The join that starts the app gives initialState only (SC-35).
   */
  participantsChanged(state: S, event: ParticipantsChanged): S;
}
