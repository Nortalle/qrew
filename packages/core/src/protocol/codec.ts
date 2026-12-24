import type { AppJson } from '../domain/app-json.ts';
import { AppLimits } from '../domain/app-limits.ts';
import { DisplayName } from '../domain/display-name.ts';
import type { Entry, EpochStart } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import type { GroupMember, GroupSummary } from '../domain/group-summary.ts';
import { LogPoint } from '../domain/log-point.ts';
import { Participant } from '../domain/participant.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { ENTRIES_PAGE, type SessionParts } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { fromBase64Url, toBase64Url } from './base64url.ts';
import { type ConnectionKind, decodeConnectionData, Invalid } from './connection-data.ts';
import { MAX_ACTION_SIZE, MAX_APP_STATE_SIZE, MAX_MESSAGE_SIZE } from './constants.ts';
import { decodeUtf8, encodeUtf8 } from './utf8.ts';

/** A session as Welcome and Snapshot carry it; the receiver's own app gives the limits. */
export type Snapshot = Omit<SessionParts, 'limits' | 'baseLastAction'> & {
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

const MAX_INTEGER = 2 ** 31 - 1;
const MAX_VERSION = 255;
const MAX_APP_ID = 64;
const MAX_HISTORY = 16;
const IDENTIFIER_BYTES = 16;
/** ForwardedOffer's and ForwardedAnswer's data (message protocol, Messages). */
const MAX_FORWARDED_DATA = 256;

/** Room left for an envelope's fields around its body: two identifiers, numbers and names, well within. */
const HEAD_ROOM = 256;

/**
 * Whether an Entries page fits in one message of MAX_MESSAGE_SIZE, with room
 * for the envelope's fields (message protocol, Entries; Ordering,
 * duplicates and loss).
 */
export function fitsInMessage(entries: readonly Entry[]): boolean {
  const body = encodeUtf8(JSON.stringify({ entries: entries.map(encodeEntry) }));
  return body.length + HEAD_ROOM <= MAX_MESSAGE_SIZE;
}

export function encodeMessage(envelope: Envelope): Uint8Array {
  const { v, id, from, to, e } = envelope;
  return encodeUtf8(
    JSON.stringify({
      v,
      t: envelope.t,
      id,
      from: toBase64Url(from.bytes),
      ...(to === undefined ? {} : { to: toBase64Url(to.bytes) }),
      e: e.number,
      body: encodeBody(envelope),
    }),
  );
}

function encodeBody(message: Message): unknown {
  switch (message.t) {
    case 'Welcome':
    case 'Snapshot':
      return encodeSnapshot(message.body);
    case 'JoinRefused':
    case 'ProposeAction':
    case 'ActionRefused':
    case 'ForwardedOffer':
    case 'ForwardedAnswer':
    case 'Away':
    case 'Back':
    case 'Leave':
      return message.body;
    case 'Entry':
      return encodeEntry(message.body);
    case 'Entries':
      return { entries: message.body.entries.map(encodeEntry) };
    case 'LinkState':
      return { links: message.body.links.map((peer) => toBase64Url(peer.bytes)) };
    case 'Heartbeat': {
      const { leader, merging } = message.body;
      return {
        leader: toBase64Url(leader.bytes),
        ...encodeLastEntry(message.body),
        ...(merging === undefined ? {} : { merging: toBase64Url(merging.bytes) }),
      };
    }
    case 'EpochStarted':
      return {
        members: message.body.members.map((member) => toBase64Url(member.bytes)),
        refused: message.body.refused.map((member) => toBase64Url(member.bytes)),
        ...encodeLastEntry(message.body),
      };
    case 'GroupSeen':
      return { leader: toBase64Url(message.body.leader.bytes), epoch: message.body.epoch.number };
    case 'EpochAck':
    case 'EntriesRequest':
    case 'ResyncRequest':
      return encodeLastEntry(message.body);
    case 'GroupSummary':
      return encodeGroupSummary(message.body);
    default: {
      // JoinRequest, the only type left.
      const { participant, displayName, realAddress, rejoin, group } = message.body;
      return {
        participant: toBase64Url(participant.bytes),
        ...(displayName === undefined ? {} : { displayName: displayName.text }),
        realAddress,
        ...(rejoin === undefined
          ? {}
          : {
              rejoin: {
                session: toBase64Url(rejoin.session.bytes),
                ...encodeLastEntry(rejoin),
              },
            }),
        ...(group === undefined ? {} : { group: encodeGroupSummary(group) }),
      };
    }
  }
}

function encodeLastEntry({ lastSequence, lastEntryEpoch }: LastEntryBody): {
  lastSequence: number;
  lastEntryEpoch: EncodedEntryEpoch;
} {
  return { lastSequence, lastEntryEpoch: encodeEntryEpoch(lastEntryEpoch) };
}

/** An entry epoch on the wire: its epoch number and its leader (Identifiers and values). */
export interface EncodedEntryEpoch {
  readonly epoch: number;
  readonly leader: string;
}

export function encodeEntryEpoch({ epoch, leader }: EntryEpoch): EncodedEntryEpoch {
  return { epoch: epoch.number, leader: toBase64Url(leader.bytes) };
}

/** The message protocol's group summary (Group summary). */
function encodeGroupSummary(group: GroupSummary): unknown {
  const { members, epoch, to, leader, lastSequence, history, lastAction, left } = group;
  return {
    members: members.map(({ participant, displayName, realAddress }) => ({
      participant: toBase64Url(participant.bytes),
      displayName: displayName.text,
      realAddress,
    })),
    epoch: epoch.number,
    ...(to === undefined ? {} : { to: toBase64Url(to.bytes) }),
    leader: toBase64Url(leader.bytes),
    lastSequence,
    history: history.map(({ entryEpoch, from }) => ({ ...encodeEntryEpoch(entryEpoch), from })),
    ...(lastAction === undefined
      ? {}
      : { lastAction: { n: lastAction.n, epoch: encodeEntryEpoch(lastAction.entryEpoch) } }),
    left: left.map((member) => toBase64Url(member.bytes)),
  };
}

/** The message protocol's entry: an action's subject and counter are its proposer's (Entries). */
export function encodeEntry(entry: Entry): unknown {
  const { n } = entry;
  const epoch = encodeEntryEpoch(entry.entryEpoch);
  const previous = encodeEntryEpoch(entry.previous);
  if (entry.kind === 'action') {
    const { proposer, counter, payload } = entry.action;
    const subject = toBase64Url(proposer.bytes);
    return { n, epoch, previous, kind: 'action', subject, counter, action: payload };
  }
  const subject = toBase64Url(entry.subject.bytes);
  if (entry.kind === 'participantLeft')
    return { n, epoch, previous, kind: 'participant-left', subject };
  if (entry.kind === 'participantDisconnected') {
    return { n, epoch, previous, kind: 'participant-disconnected', subject };
  }
  if (entry.kind === 'participantRejoined') {
    return {
      n,
      epoch,
      previous,
      kind: 'participant-rejoined',
      subject,
      realAddress: entry.realAddress,
    };
  }
  const { displayName, realAddress } = entry;
  return {
    n,
    epoch,
    previous,
    kind: 'participant-joined',
    subject,
    displayName: displayName.text,
    realAddress,
  };
}

export function encodeSnapshot(snapshot: Snapshot): Readonly<Record<string, unknown>> {
  return {
    session: toBase64Url(snapshot.id.bytes),
    app: snapshot.appId,
    members: snapshot.members.map((member) => ({
      id: toBase64Url(member.id.bytes),
      displayName: member.displayName.text,
      status: member.status,
      counter: member.lastCounter,
      realAddress: member.realAddress,
    })),
    epoch: snapshot.epoch.number,
    leader: toBase64Url(snapshot.leader.bytes),
    lastSequence: snapshot.last.n,
    lastEntryEpoch: encodeEntryEpoch(snapshot.last.entryEpoch),
    lastAction:
      snapshot.lastAction === undefined
        ? null
        : { n: snapshot.lastAction.n, epoch: encodeEntryEpoch(snapshot.lastAction.entryEpoch) },
    history: snapshot.history.map(({ entryEpoch, from }) => ({
      ...encodeEntryEpoch(entryEpoch),
      from,
    })),
    started: snapshot.appState !== undefined,
    ...(snapshot.appState === undefined ? {} : { appState: snapshot.appState }),
  };
}

/**
 * The message, once every field and limit is checked, or Invalid, which the
 * session logic drops (message protocol, Transport and encoding). Unknown
 * fields are ignored (Versioning).
 */
export function decodeMessage(bytes: Uint8Array): Envelope | Invalid {
  if (bytes.length > MAX_MESSAGE_SIZE) return new Invalid('above MAX_MESSAGE_SIZE');
  const text = decodeUtf8(bytes);
  if (text === undefined) return new Invalid('not UTF-8');
  try {
    return decodeEnvelope(JSON.parse(text));
  } catch (error) {
    // JSON.parse's SyntaxError, or a check's Refused below.
    return new Invalid(String(error));
  }
}

/** Thrown by the checks inside decodeMessage and decodeReplica only, and turned into Invalid there. */
export class Refused extends Error {}

function decodeEnvelope(json: unknown): Envelope {
  const message = readRecord(json, 'the message');
  const head: Head = {
    v: readInteger(message.v, 'v', 1, MAX_VERSION),
    id: readInteger(message.id, 'id', 1, MAX_INTEGER),
    from: readParticipant(message.from, 'from'),
    ...(message.to === undefined ? {} : { to: readParticipant(message.to, 'to') }),
    e: readEpoch(message.e, 'e'),
  };
  const body = readRecord(message.body, 'body');
  switch (message.t) {
    case 'JoinRequest':
      return { ...head, t: message.t, body: readJoinRequest(body) };
    case 'Welcome':
      return { ...head, t: message.t, body: readSnapshot(body) };
    case 'JoinRefused':
      return { ...head, t: message.t, body: readJoinRefused(body) };
    case 'ProposeAction':
      return {
        ...head,
        t: message.t,
        body: {
          counter: readInteger(body.counter, 'counter', 1, MAX_INTEGER),
          action: readAppJson(body.action, 'action', MAX_ACTION_SIZE),
        },
      };
    case 'ActionRefused': {
      const reason = body.reason;
      if (reason !== 'rules' && reason !== 'paused') throw new Refused('a refusal reason');
      const counter = readInteger(body.counter, 'counter', 1, MAX_INTEGER);
      return { ...head, t: message.t, body: { counter, reason } };
    }
    case 'Entry':
      return { ...head, t: message.t, body: readEntry(body) };
    case 'LinkState': {
      const links = readList(body.links, 'links', 0, AppLimits.MAX_PARTICIPANTS - 1);
      return {
        ...head,
        t: message.t,
        body: { links: links.map((peer) => readParticipant(peer, 'a link')) },
      };
    }
    case 'ForwardedOffer':
      return { ...head, t: message.t, body: { data: readConnectionData(body.data, ['offer']) } };
    case 'ForwardedAnswer':
      return {
        ...head,
        t: message.t,
        body: { data: readConnectionData(body.data, ['answer', 'refusal']) },
      };
    case 'Heartbeat':
      return {
        ...head,
        t: message.t,
        body: {
          leader: readParticipant(body.leader, 'leader'),
          ...readLastEntry(body),
          ...(body.merging === undefined
            ? {}
            : { merging: readParticipant(body.merging, 'merging') }),
        },
      };
    case 'Away':
    case 'Back':
    case 'Leave':
      return { ...head, t: message.t, body: {} };
    case 'EpochStarted': {
      const members = readList(body.members, 'members', 1, AppLimits.MAX_PARTICIPANTS);
      return {
        ...head,
        t: message.t,
        body: {
          members: members.map((member) => readParticipant(member, 'a ranked member')),
          refused: readList(body.refused, 'refused', 0, AppLimits.MAX_PARTICIPANTS - 1).map(
            (member) => readParticipant(member, 'a refused member'),
          ),
          ...readLastEntry(body),
        },
      };
    }
    case 'EpochAck':
    case 'EntriesRequest':
    case 'ResyncRequest':
      return { ...head, t: message.t, body: readLastEntry(body) };
    case 'Entries': {
      const entries = readList(body.entries, 'entries', 1, ENTRIES_PAGE).map((item) =>
        readEntry(readRecord(item, 'an entry')),
      );
      const numbers = entries.map(({ n }) => n);
      if (numbers.some((n, at) => n - at !== numbers[0])) {
        throw new Refused('entries that do not follow each other');
      }
      return { ...head, t: message.t, body: { entries } };
    }
    case 'Snapshot':
      return { ...head, t: message.t, body: readSnapshot(body) };
    case 'GroupSummary':
      return { ...head, t: message.t, body: readGroupSummary(body) };
    case 'GroupSeen':
      return {
        ...head,
        t: message.t,
        body: {
          leader: readParticipant(body.leader, 'a seen leader'),
          epoch: readEpoch(body.epoch, 'a seen epoch'),
        },
      };
    default:
      throw new Refused('an unknown type');
  }
}

function readJoinRequest(body: Readonly<Record<string, unknown>>): JoinRequestBody {
  if (body.rejoin !== undefined && body.group === undefined)
    throw new Refused('rejoin without group');
  return {
    participant: readParticipant(body.participant, 'participant'),
    ...(body.displayName === undefined
      ? {}
      : { displayName: readDisplayName(body.displayName, 'displayName') }),
    realAddress: readBoolean(body.realAddress, 'realAddress'),
    ...(body.rejoin === undefined ? {} : { rejoin: readRejoin(body.rejoin) }),
    ...(body.group === undefined ? {} : { group: readGroupSummary(body.group) }),
  };
}

function readRejoin(value: unknown): RejoinBody {
  const rejoin = readRecord(value, 'rejoin');
  return {
    session: new SessionId(readIdentifier(rejoin.session, 'a rejoin session')),
    ...readLastEntry(rejoin),
  };
}

function readGroupSummary(value: unknown): GroupSummary {
  const group = readRecord(value, 'group');
  const action =
    group.lastAction === undefined ? undefined : readRecord(group.lastAction, 'lastAction');
  const members = readList(group.members, 'a group members', 1, AppLimits.MAX_PARTICIPANTS).map(
    readGroupMember,
  );
  const leader = readParticipant(group.leader, 'a group leader');
  const ids = new Set(members.map(({ participant }) => toBase64Url(participant.bytes)));
  if (ids.size !== members.length) throw new Refused('a group member twice');
  if (!ids.has(toBase64Url(leader.bytes))) throw new Refused('a group leader that is no member');
  const to = group.to === undefined ? undefined : readParticipant(group.to, 'a group to');
  if (to?.equals(leader) === true) throw new Refused('a group to that is its leader');
  return {
    members,
    epoch: readEpoch(group.epoch, 'a group epoch'),
    ...(to === undefined ? {} : { to }),
    leader,
    lastSequence: readInteger(group.lastSequence, 'a group lastSequence', 0, MAX_INTEGER),
    history: readList(group.history, 'a group history', 0, MAX_HISTORY).map(readEpochStart),
    ...(action === undefined
      ? {}
      : {
          lastAction: new LogPoint(
            readInteger(action.n, 'a lastAction sequence number', 1, MAX_INTEGER),
            readEntryEpoch(action.epoch, 'a lastAction entry epoch'),
          ),
        }),
    left: readList(group.left, 'a group left', 0, AppLimits.MAX_PARTICIPANTS).map((member) =>
      readParticipant(member, 'a member that left'),
    ),
  };
}

function readGroupMember(value: unknown): GroupMember {
  const member = readRecord(value, 'a group member');
  return {
    participant: readParticipant(member.participant, 'a group member participant'),
    displayName: readDisplayName(member.displayName, 'a group member display name'),
    realAddress: readBoolean(member.realAddress, 'a group member realAddress'),
  };
}

export function readEntry(body: Readonly<Record<string, unknown>>): Entry {
  const n = readInteger(body.n, 'n', 1, MAX_INTEGER);
  const entryEpoch = readEntryEpoch(body.epoch, 'an entry epoch');
  const previous = readEntryEpoch(body.previous, 'an entry previous');
  const subject = readParticipant(body.subject, 'subject');
  if (body.kind === 'action') {
    const counter = readInteger(body.counter, 'an entry counter', 1, MAX_INTEGER);
    const payload = readAppJson(body.action, 'an entry action', MAX_ACTION_SIZE);
    return {
      n,
      entryEpoch,
      previous,
      kind: 'action',
      action: { proposer: subject, counter, payload },
    };
  }
  if (body.kind === 'participant-left') {
    return { n, entryEpoch, previous, kind: 'participantLeft', subject };
  }
  if (body.kind === 'participant-disconnected') {
    return { n, entryEpoch, previous, kind: 'participantDisconnected', subject };
  }
  if (body.kind === 'participant-rejoined') {
    const realAddress = readBoolean(body.realAddress, 'an entry realAddress');
    return { n, entryEpoch, previous, kind: 'participantRejoined', subject, realAddress };
  }
  if (body.kind !== 'participant-joined') throw new Refused('an entry kind');
  return {
    n,
    entryEpoch,
    previous,
    kind: 'participantJoined',
    subject,
    displayName: readDisplayName(body.displayName, 'an entry display name'),
    realAddress: readBoolean(body.realAddress, 'an entry realAddress'),
  };
}

export function readSnapshot(body: Readonly<Record<string, unknown>>): Snapshot {
  const members = readList(body.members, 'members', 1, AppLimits.MAX_PARTICIPANTS).map((item) => {
    const member = readRecord(item, 'a member');
    const status = member.status;
    if (status !== 'connected' && status !== 'disconnected') throw new Refused('a member status');
    return new Participant(
      readParticipant(member.id, 'a member id'),
      readDisplayName(member.displayName, 'a member display name'),
      status,
      readInteger(member.counter, 'a member counter', 0, MAX_INTEGER),
      readBoolean(member.realAddress, 'a member realAddress'),
    );
  });
  const ids = new Set(members.map((member) => toBase64Url(member.id.bytes)));
  if (ids.size !== members.length) throw new Refused('two members with one identifier');
  const leader = readParticipant(body.leader, 'leader');
  if (!ids.has(toBase64Url(leader.bytes))) throw new Refused('a leader that is not a member');
  const started = readBoolean(body.started, 'started');
  if (started !== (body.appState !== undefined)) throw new Refused('started and appState disagree');
  const app = body.app;
  if (typeof app !== 'string' || app.length === 0 || app.length > MAX_APP_ID) {
    throw new Refused('app');
  }
  return {
    id: new SessionId(readIdentifier(body.session, 'session')),
    appId: app,
    epoch: readEpoch(body.epoch, 'epoch'),
    leader,
    members,
    last: new LogPoint(
      readInteger(body.lastSequence, 'lastSequence', 0, MAX_INTEGER),
      readEntryEpoch(body.lastEntryEpoch, 'lastEntryEpoch'),
    ),
    lastAction: readLastAction(body.lastAction),
    history: readList(body.history, 'history', 0, MAX_HISTORY).map(readEpochStart),
    appState: started ? readAppJson(body.appState, 'appState', MAX_APP_STATE_SIZE) : undefined,
  };
}

/** A snapshot's lastAction: required, {n, epoch} or null for none (message protocol, Snapshot). */
export function readLastAction(value: unknown): LogPoint | undefined {
  if (value === null) return undefined;
  const action = readRecord(value, 'a snapshot lastAction');
  return new LogPoint(
    readInteger(action.n, 'a lastAction sequence number', 1, MAX_INTEGER),
    readEntryEpoch(action.epoch, 'a lastAction entry epoch'),
  );
}

function readLastEntry(body: Readonly<Record<string, unknown>>): LastEntryBody {
  return {
    lastSequence: readInteger(body.lastSequence, 'lastSequence', 0, MAX_INTEGER),
    lastEntryEpoch: readEntryEpoch(body.lastEntryEpoch, 'lastEntryEpoch'),
  };
}

function readEpochStart(item: unknown): EpochStart {
  const start = readRecord(item, 'a history element');
  return {
    entryEpoch: new EntryEpoch(
      readEpoch(start.epoch, 'a history epoch'),
      readParticipant(start.leader, 'a history leader'),
    ),
    from: readInteger(start.from, 'a history sequence number', 1, MAX_INTEGER),
  };
}

function readJoinRefused(body: Readonly<Record<string, unknown>>): JoinRefusedBody {
  if (body.reason === 'busy' || body.reason === 'otherSession') {
    if (body.max !== undefined) throw new Refused(`a max with ${body.reason}`);
    return { reason: body.reason };
  }
  if (body.reason !== 'full') throw new Refused('a join refusal reason');
  return { reason: 'full', max: readInteger(body.max, 'max', 1, AppLimits.MAX_PARTICIPANTS) };
}

/** Connection data of one of these kinds, base64url, at most MAX_FORWARDED_DATA characters. */
function readConnectionData(value: unknown, kinds: readonly ConnectionKind[]): string {
  if (typeof value !== 'string' || value.length > MAX_FORWARDED_DATA) {
    throw new Refused(`data above ${MAX_FORWARDED_DATA} characters, or not text`);
  }
  const data = decodeConnectionData(value);
  if (data instanceof Invalid || !kinds.includes(data.kind)) {
    throw new Refused(`data that is no ${kinds.join(' or ')}`);
  }
  return value;
}

export function readRecord(value: unknown, what: string): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Refused(`${what} is not an object`);
  }
  return Object.fromEntries(Object.entries(value));
}

export function readList(
  value: unknown,
  what: string,
  min: number,
  max: number,
): readonly unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Refused(`${what}: not a list of ${min} to ${max}`);
  }
  return Array.from<unknown>(value);
}

export function readInteger(value: unknown, what: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Refused(`${what}: not an integer from ${min} to ${max}`);
  }
  return value;
}

function readBoolean(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new Refused(`${what}: not a boolean`);
  return value;
}

function readIdentifier(value: unknown, what: string): Uint8Array {
  const bytes = typeof value === 'string' ? fromBase64Url(value) : undefined;
  if (bytes?.length !== IDENTIFIER_BYTES) throw new Refused(`${what}: not an identifier`);
  return bytes;
}

export function readParticipant(value: unknown, what: string): ParticipantId {
  return new ParticipantId(readIdentifier(value, what));
}

function readEpoch(value: unknown, what: string): Epoch {
  const found = typeof value === 'number' ? Epoch.of(value) : undefined;
  if (found === undefined) throw new Refused(`${what}: not an epoch`);
  return found;
}

/** An entry epoch: its epoch number and the leader that numbered in it; one without its leader fails. */
export function readEntryEpoch(value: unknown, what: string): EntryEpoch {
  const found = readRecord(value, what);
  return new EntryEpoch(
    readEpoch(found.epoch, `${what} number`),
    readParticipant(found.leader, `${what} leader`),
  );
}

function readDisplayName(value: unknown, what: string): DisplayName {
  const found = typeof value === 'string' ? DisplayName.of(value) : undefined;
  if (found === undefined) throw new Refused(`${what}: not a display name`);
  return found;
}

/** An app's JSON value, at most max bytes once encoded. JSON.parse gives only JSON values. */
export function readAppJson(value: unknown, what: string, max: number): AppJson {
  if (value === undefined) throw new Refused(`${what}: missing`);
  if (encodeUtf8(JSON.stringify(value)).length > max) throw new Refused(`${what}: above ${max}`);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON.parse produced it.
  return value as AppJson;
}
