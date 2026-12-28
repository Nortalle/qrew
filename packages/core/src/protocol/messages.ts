import type { AppJson } from '../domain/app-json.ts';
import type { DisplayName } from '../domain/display-name.ts';
import type { Entry } from '../domain/entry.ts';
import type { EntryEpoch } from '../domain/entry-epoch.ts';
import type { Epoch } from '../domain/epoch.ts';
import type { GroupSummary } from '../domain/group-summary.ts';
import type { LogPoint } from '../domain/log-point.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { SessionParts } from '../domain/session.ts';
import type { SessionId } from '../domain/session-id.ts';

/** A session as Welcome and Snapshot carry it; the receiver's own app gives the limits. */
export type Snapshot = Omit<SessionParts, 'limits' | 'baseLastAction' | 'baseLeft'> & {
  /** The sender's last action entry up to its last entry, none if it knows of none (DR-15). */
  readonly lastAction?: LogPoint | undefined;
};

export interface JoinRequestBody {
  readonly participant: ParticipantId;
  /** Absent when the newcomer chose none (SC-05). */
  readonly displayName?: DisplayName;
  /** Whether the newcomer publishes its real address (DR-02). */
  readonly realAddress: boolean;
  /** A returning participant's session and last entry (SC-24, SC-25). */
  readonly rejoin?: RejoinBody;
  /** The summary of the group it comes from, present whenever rejoin is: a group of one alone (SC-24). */
  readonly group?: GroupSummary;
}

/** What a returning participant tells of its session in its JoinRequest (message protocol, Messages). */
export interface RejoinBody {
  readonly session: SessionId;
  readonly lastSequence: number;
  readonly lastEntryEpoch: EntryEpoch;
}

export interface LinkStateBody {
  /** The participants that the sender has a direct link with. */
  readonly links: readonly ParticipantId[];
}

export interface ForwardedBody {
  /** The connection data, base64url, as an offer or answer code holds it (message protocol, Connection data). */
  readonly data: string;
}

export interface ProposeActionBody {
  readonly counter: number;
  readonly action: AppJson;
}

export interface ActionRefusedBody {
  readonly counter: number;
  /** The app's rules refused it (SC-18), or the app does not run (D-16). */
  readonly reason: 'rules' | 'paused';
}

/**
 * The leader refuses a newcomer: the session is full, with the app's
 * maximum (SC-12), or the leader is busy with another merge (SC-28); or a
 * returning participant's rejoin names another session (otherSession, SC-24).
 */
export type JoinRefusedBody =
  | { readonly reason: 'full'; readonly max: number }
  | { readonly reason: 'busy' }
  | { readonly reason: 'otherSession' };

/** What a participant's Heartbeat tells (message protocol, Messages). */
export interface HeartbeatBody {
  /** The leader it follows. */
  readonly leader: ParticipantId;
  readonly lastSequence: number;
  readonly lastEntryEpoch: EntryEpoch;
  /** From a leader with a merge under way, its partner, until that merge ends or is dropped (SC-28). */
  readonly merging?: ParticipantId;
  /** From a participant whose page is hidden; none while it is visible (P-ELECT-08, DR-07). */
  readonly away?: true;
}

/**
 * A new leader's epoch: the participants it ranked, and its last entry
 * (SC-19); after a merge, the members of the other summary refused over the
 * app's maximum (SC-28), empty otherwise.
 */
export interface EpochStartedBody {
  readonly members: readonly ParticipantId[];
  readonly refused: readonly ParticipantId[];
  readonly lastSequence: number;
  readonly lastEntryEpoch: EntryEpoch;
}

/** A follower tells its leader that two groups meet: the other group's leader and its epoch (SC-28). */
export interface GroupSeenBody {
  readonly leader: ParticipantId;
  readonly epoch: Epoch;
}

/**
 * The last entry of a participant's log: EpochAck, ResyncRequest, and the
 * new leader's own in EntriesRequest (Catching up).
 */
export interface LastEntryBody {
  readonly lastSequence: number;
  readonly lastEntryEpoch: EntryEpoch;
}

/** Up to 16 consecutive entries, in order. */
export interface EntriesBody {
  readonly entries: readonly Entry[];
}

/** Away, Back and Leave carry nothing but their type. */
export type NoBody = Readonly<Record<string, never>>;

/** The envelope's fields around the message's type and body. */
export interface Head {
  readonly v: number;
  readonly id: number;
  readonly from: ParticipantId;
  readonly to?: ParticipantId;
  readonly e: Epoch;
}

/** A message type with its body (message protocol, Messages). */
export type Message =
  | { readonly t: 'JoinRequest'; readonly body: JoinRequestBody }
  | { readonly t: 'Welcome'; readonly body: Snapshot }
  | { readonly t: 'JoinRefused'; readonly body: JoinRefusedBody }
  | { readonly t: 'ProposeAction'; readonly body: ProposeActionBody }
  | { readonly t: 'ActionRefused'; readonly body: ActionRefusedBody }
  | { readonly t: 'Entry'; readonly body: Entry }
  | { readonly t: 'LinkState'; readonly body: LinkStateBody }
  | { readonly t: 'ForwardedOffer'; readonly body: ForwardedBody }
  | { readonly t: 'ForwardedAnswer'; readonly body: ForwardedBody }
  | { readonly t: 'Heartbeat'; readonly body: HeartbeatBody }
  | { readonly t: 'Away'; readonly body: NoBody }
  | { readonly t: 'Back'; readonly body: NoBody }
  | { readonly t: 'Leave'; readonly body: NoBody }
  | { readonly t: 'EpochStarted'; readonly body: EpochStartedBody }
  | { readonly t: 'EpochAck'; readonly body: LastEntryBody }
  | { readonly t: 'EntriesRequest'; readonly body: LastEntryBody }
  | { readonly t: 'Entries'; readonly body: EntriesBody }
  | { readonly t: 'ResyncRequest'; readonly body: LastEntryBody }
  | { readonly t: 'Snapshot'; readonly body: Snapshot }
  | { readonly t: 'GroupSummary'; readonly body: GroupSummary }
  | { readonly t: 'GroupSeen'; readonly body: GroupSeenBody };

/** A data channel message (message protocol, Envelope). */
export type Envelope = Head & Message;
