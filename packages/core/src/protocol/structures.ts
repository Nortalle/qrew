import { AppLimits } from '../domain/app-limits.ts';
import type { Entry, EpochStart } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import type { GroupMember, GroupSummary } from '../domain/group-summary.ts';
import { LogPoint } from '../domain/log-point.ts';
import { Participant } from '../domain/participant.ts';
import { MAX_HISTORY } from '../domain/session.ts';
import { SessionId } from '../domain/session-id.ts';
import { toBase64Url } from './base64url.ts';
import { MAX_ACTION_SIZE, MAX_APP_STATE_SIZE } from './constants.ts';
import {
  type JsonObject,
  MAX_INTEGER,
  readAppJson,
  readBoolean,
  readDisplayName,
  readEntryEpoch,
  readEpoch,
  readIdentifier,
  readInteger,
  readList,
  readParticipant,
  readRecord,
  Refused,
} from './json-read.ts';
import type { LastEntryBody, Snapshot } from './messages.ts';

const MAX_APP_ID = 64;

export function encodeLastEntry({ lastSequence, lastEntryEpoch }: LastEntryBody): {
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
export function encodeGroupSummary(group: GroupSummary): unknown {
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

export function encodeSnapshot(snapshot: Snapshot): JsonObject {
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

export function readGroupSummary(value: unknown): GroupSummary {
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

export function readEntry(body: JsonObject): Entry {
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

export function readSnapshot(body: JsonObject): Snapshot {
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

export function readLastEntry(body: JsonObject): LastEntryBody {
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
