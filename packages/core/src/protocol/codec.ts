import { AppLimits } from '../domain/app-limits.ts';
import type { Entry } from '../domain/entry.ts';
import type { GroupSummary } from '../domain/group-summary.ts';
import { ENTRIES_PAGE } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { toBase64Url } from './base64url.ts';
import { type ConnectionKind, decodeConnectionData, Invalid } from './connection-data.ts';
import { MAX_ACTION_SIZE, MAX_MESSAGE_SIZE } from './constants.ts';
import {
  type JsonObject,
  MAX_INTEGER,
  readAppJson,
  readBoolean,
  readDisplayName,
  readEpoch,
  readIdentifier,
  readInteger,
  readList,
  readParticipant,
  readRecord,
  Refused,
} from './json-read.ts';
import type {
  ActionRefusedBody,
  EntriesBody,
  Envelope,
  EpochStartedBody,
  ForwardedBody,
  GroupSeenBody,
  Head,
  HeartbeatBody,
  JoinRefusedBody,
  JoinRequestBody,
  LastEntryBody,
  LinkStateBody,
  Message,
  NoBody,
  ProposeActionBody,
  RejoinBody,
  Snapshot,
} from './messages.ts';
import {
  encodeEntry,
  encodeGroupSummary,
  encodeLastEntry,
  encodeSnapshot,
  readEntry,
  readGroupSummary,
  readLastEntry,
  readSnapshot,
} from './structures.ts';
import { decodeUtf8, encodeUtf8 } from './utf8.ts';

const MAX_VERSION = 255;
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

/** One message type's body: its encoding as JSON and its decoding, which checks every field and limit. */
interface BodyCodec<Body> {
  readonly encode: (body: Body) => unknown;
  readonly decode: (body: JsonObject) => Body;
}

/** A body sent as it is. */
const asIs = <Body>(body: Body): Body => body;

const joinRequest: BodyCodec<JoinRequestBody> = {
  encode: ({ participant, displayName, realAddress, rejoin, group }) => ({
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
  }),
  decode: readJoinRequest,
};

/** Welcome's and Snapshot's. */
const snapshot: BodyCodec<Snapshot> = { encode: encodeSnapshot, decode: readSnapshot };

const joinRefused: BodyCodec<JoinRefusedBody> = { encode: asIs, decode: readJoinRefused };

const proposeAction: BodyCodec<ProposeActionBody> = {
  encode: asIs,
  decode: (body) => ({
    counter: readInteger(body.counter, 'counter', 1, MAX_INTEGER),
    action: readAppJson(body.action, 'action', MAX_ACTION_SIZE),
  }),
};

const actionRefused: BodyCodec<ActionRefusedBody> = {
  encode: asIs,
  decode: (body) => {
    const reason = body.reason;
    if (reason !== 'rules' && reason !== 'paused') throw new Refused('a refusal reason');
    const counter = readInteger(body.counter, 'counter', 1, MAX_INTEGER);
    return { counter, reason };
  },
};

const entry: BodyCodec<Entry> = { encode: encodeEntry, decode: readEntry };

const linkState: BodyCodec<LinkStateBody> = {
  encode: ({ links }) => ({ links: links.map((peer) => toBase64Url(peer.bytes)) }),
  decode: (body) => {
    const links = readList(body.links, 'links', 0, AppLimits.MAX_PARTICIPANTS - 1);
    return { links: links.map((peer) => readParticipant(peer, 'a link')) };
  },
};

/** ForwardedOffer's and ForwardedAnswer's, which carry connection data of these kinds. */
const forwarded = (kinds: readonly ConnectionKind[]): BodyCodec<ForwardedBody> => ({
  encode: asIs,
  decode: (body) => ({ data: readConnectionData(body.data, kinds) }),
});
const forwardedOffer = forwarded(['offer']);
const forwardedAnswer = forwarded(['answer', 'refusal']);

/** A Heartbeat's away: true when present, its only value (P-ELECT-08). */
function readAway(value: unknown): { away: true } {
  if (value !== true) throw new Refused('away: not true');
  return { away: true };
}

const heartbeat: BodyCodec<HeartbeatBody> = {
  encode: (body) => {
    const { leader, merging, away } = body;
    return {
      leader: toBase64Url(leader.bytes),
      ...encodeLastEntry(body),
      ...(merging === undefined ? {} : { merging: toBase64Url(merging.bytes) }),
      ...(away === true ? { away } : {}),
    };
  },
  decode: (body) => ({
    leader: readParticipant(body.leader, 'leader'),
    ...readLastEntry(body),
    ...(body.merging === undefined ? {} : { merging: readParticipant(body.merging, 'merging') }),
    ...(body.away === undefined ? {} : readAway(body.away)),
  }),
};

/** Away's, Back's and Leave's. */
const noBody: BodyCodec<NoBody> = { encode: asIs, decode: () => ({}) };

const epochStarted: BodyCodec<EpochStartedBody> = {
  encode: (body) => ({
    members: body.members.map((member) => toBase64Url(member.bytes)),
    refused: body.refused.map((member) => toBase64Url(member.bytes)),
    ...encodeLastEntry(body),
  }),
  decode: (body) => {
    const members = readList(body.members, 'members', 1, AppLimits.MAX_PARTICIPANTS);
    return {
      members: members.map((member) => readParticipant(member, 'a ranked member')),
      refused: readList(body.refused, 'refused', 0, AppLimits.MAX_PARTICIPANTS - 1).map((member) =>
        readParticipant(member, 'a refused member'),
      ),
      ...readLastEntry(body),
    };
  },
};

/** EpochAck's, EntriesRequest's and ResyncRequest's. */
const lastEntry: BodyCodec<LastEntryBody> = { encode: encodeLastEntry, decode: readLastEntry };

const entries: BodyCodec<EntriesBody> = {
  encode: (body) => ({ entries: body.entries.map(encodeEntry) }),
  decode: (body) => {
    const found = readList(body.entries, 'entries', 1, ENTRIES_PAGE).map((item) =>
      readEntry(readRecord(item, 'an entry')),
    );
    const numbers = found.map(({ n }) => n);
    if (numbers.some((n, at) => n - at !== numbers[0])) {
      throw new Refused('entries that do not follow each other');
    }
    return { entries: found };
  },
};

const groupSummary: BodyCodec<GroupSummary> = {
  encode: encodeGroupSummary,
  decode: readGroupSummary,
};

const groupSeen: BodyCodec<GroupSeenBody> = {
  encode: (body) => ({ leader: toBase64Url(body.leader.bytes), epoch: body.epoch.number }),
  decode: (body) => ({
    leader: readParticipant(body.leader, 'a seen leader'),
    epoch: readEpoch(body.epoch, 'a seen epoch'),
  }),
};

function encodeBody(message: Message): unknown {
  switch (message.t) {
    case 'JoinRequest':
      return joinRequest.encode(message.body);
    case 'Welcome':
    case 'Snapshot':
      return snapshot.encode(message.body);
    case 'JoinRefused':
      return joinRefused.encode(message.body);
    case 'ProposeAction':
      return proposeAction.encode(message.body);
    case 'ActionRefused':
      return actionRefused.encode(message.body);
    case 'Entry':
      return entry.encode(message.body);
    case 'LinkState':
      return linkState.encode(message.body);
    case 'ForwardedOffer':
      return forwardedOffer.encode(message.body);
    case 'ForwardedAnswer':
      return forwardedAnswer.encode(message.body);
    case 'Heartbeat':
      return heartbeat.encode(message.body);
    case 'Away':
    case 'Back':
    case 'Leave':
      return noBody.encode(message.body);
    case 'EpochStarted':
      return epochStarted.encode(message.body);
    case 'EpochAck':
    case 'EntriesRequest':
    case 'ResyncRequest':
      return lastEntry.encode(message.body);
    case 'Entries':
      return entries.encode(message.body);
    case 'GroupSummary':
      return groupSummary.encode(message.body);
    default:
      // GroupSeen, the only type left.
      return groupSeen.encode(message.body);
  }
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
      return { ...head, t: message.t, body: joinRequest.decode(body) };
    case 'Welcome':
    case 'Snapshot':
      return { ...head, t: message.t, body: snapshot.decode(body) };
    case 'JoinRefused':
      return { ...head, t: message.t, body: joinRefused.decode(body) };
    case 'ProposeAction':
      return { ...head, t: message.t, body: proposeAction.decode(body) };
    case 'ActionRefused':
      return { ...head, t: message.t, body: actionRefused.decode(body) };
    case 'Entry':
      return { ...head, t: message.t, body: entry.decode(body) };
    case 'LinkState':
      return { ...head, t: message.t, body: linkState.decode(body) };
    case 'ForwardedOffer':
      return { ...head, t: message.t, body: forwardedOffer.decode(body) };
    case 'ForwardedAnswer':
      return { ...head, t: message.t, body: forwardedAnswer.decode(body) };
    case 'Heartbeat':
      return { ...head, t: message.t, body: heartbeat.decode(body) };
    case 'Away':
    case 'Back':
    case 'Leave':
      return { ...head, t: message.t, body: noBody.decode(body) };
    case 'EpochStarted':
      return { ...head, t: message.t, body: epochStarted.decode(body) };
    case 'EpochAck':
    case 'EntriesRequest':
    case 'ResyncRequest':
      return { ...head, t: message.t, body: lastEntry.decode(body) };
    case 'Entries':
      return { ...head, t: message.t, body: entries.decode(body) };
    case 'GroupSummary':
      return { ...head, t: message.t, body: groupSummary.decode(body) };
    case 'GroupSeen':
      return { ...head, t: message.t, body: groupSeen.decode(body) };
    default:
      throw new Refused('an unknown type');
  }
}

function readJoinRequest(body: JsonObject): JoinRequestBody {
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

function readJoinRefused(body: JsonObject): JoinRefusedBody {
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
