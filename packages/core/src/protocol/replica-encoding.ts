import type { Action } from '../domain/action.ts';
import { AppLimits } from '../domain/app-limits.ts';
import type { Entry } from '../domain/entry.ts';
import { LogPoint } from '../domain/log-point.ts';
import { Replica } from '../domain/replica.ts';
import { MAX_LOG, Session } from '../domain/session.ts';
import { toBase64Url } from './base64url.ts';
import { Invalid } from './connection-data.ts';
import { MAX_ACTION_SIZE } from './constants.ts';
import {
  MAX_INTEGER,
  readAppJson,
  readEntryEpoch,
  readInteger,
  readList,
  readParticipant,
  readRecord,
  Refused,
} from './json-read.ts';
import {
  encodeEntry,
  encodeEntryEpoch,
  encodeSnapshot,
  readEntry,
  readLastAction,
  readSnapshot,
} from './structures.ts';

/** The point as the record keeps it: its sequence number and entry epoch. */
const encodePoint = ({ n, entryEpoch }: LogPoint) => ({ n, epoch: encodeEntryEpoch(entryEpoch) });

/**
 * The replica as the Storage port saves it, as JSON: the snapshot's fields
 * (message protocol, Snapshot), its base, the base's last action and the
 * members that left kept with it (P-LOG-07), the log of at most MAX_LOG
 * entries after the base, the participant's own identifier (DR-16), its next
 * proposal counter and its proposals not numbered yet, in order (DR-03).
 * Identifiers are base64url.
 */
export function encodeReplica(replica: Replica): string {
  const { self, session, nextCounter, proposals } = replica;
  const { base, baseLastAction, log } = session;
  return JSON.stringify({
    self: toBase64Url(self.bytes),
    ...encodeSnapshot(session),
    base: encodePoint(base),
    // The last action up to the base, which a log starting at a snapshot base cannot give (DR-15).
    baseLastAction: baseLastAction === undefined ? null : encodePoint(baseLastAction),
    // The members whose participant-left entries the log dropped (P-LOG-07).
    baseLeft: session.baseLeft.map((member) => toBase64Url(member.bytes)),
    log: log.map(encodeEntry),
    nextCounter,
    proposals: proposals.map(({ counter, payload }) => ({ counter, action: payload })),
  });
}

/**
 * The replica that the saved record holds, once every field and limit is
 * checked, its session under the limits of this device's own app; Invalid
 * otherwise, a record of an older build or of an app this device does not
 * have included, which counts as no saved session (DR-10).
 */
export function decodeReplica(
  text: string,
  limitsOf: (appId: string) => AppLimits | undefined,
): Replica | Invalid {
  try {
    return readReplica(readRecord(JSON.parse(text), 'the record'), limitsOf);
  } catch (error) {
    // JSON.parse's SyntaxError, or a check's Refused.
    return new Invalid(String(error));
  }
}

function readReplica(
  record: Readonly<Record<string, unknown>>,
  limitsOf: (appId: string) => AppLimits | undefined,
): Replica {
  const { lastAction: _, ...parts } = readSnapshot(record);
  const limits = limitsOf(parts.appId);
  if (limits === undefined) throw new Refused('an app that this device does not have');
  const self = readParticipant(record.self, 'self');
  const own = parts.members.find(({ id }) => id.equals(self));
  if (own === undefined) throw new Refused('a participant that is not a member');
  const base = readPoint(record.base, 'base', 0);
  const log = readList(record.log, 'log', 0, MAX_LOG).map((item) =>
    readEntry(readRecord(item, 'an entry')),
  );
  checkLog(base, log, parts.last);
  const baseLastAction = readLastAction(record.baseLastAction);
  const baseLeft = readList(record.baseLeft, 'baseLeft', 0, AppLimits.MAX_PARTICIPANTS).map(
    (member) => readParticipant(member, 'a member that left'),
  );
  const session = Session.restore(
    {
      ...parts,
      limits,
      ...(baseLastAction === undefined ? {} : { baseLastAction }),
      ...(baseLeft.length === 0 ? {} : { baseLeft }),
    },
    log,
    base,
  );
  const nextCounter = readInteger(record.nextCounter, 'nextCounter', 1, MAX_INTEGER);
  const proposals = readProposals(record.proposals, self, own.lastCounter, nextCounter);
  return Replica.resume(self, session, nextCounter, proposals);
}

function readPoint(value: unknown, what: string, min: number): LogPoint {
  const point = readRecord(value, what);
  return new LogPoint(
    readInteger(point.n, `${what} sequence number`, min, MAX_INTEGER),
    readEntryEpoch(point.epoch, `${what} entry epoch`),
  );
}

/** The log follows its base without gaps, and its last entry, else its base, is the session's last. */
function checkLog(base: LogPoint, log: readonly Entry[], last: LogPoint): void {
  if (log.some(({ n }, at) => n !== base.n + at + 1)) throw new Refused('a log with gaps');
  const end = log.at(-1);
  const found = end === undefined ? base : new LogPoint(end.n, end.entryEpoch);
  if (!found.equals(last)) throw new Refused("a last entry that is not the log's");
}

/** The proposals not numbered yet: above the last numbered counter, in order, below the next counter (DR-03). */
function readProposals(
  value: unknown,
  self: Replica['self'],
  numbered: number,
  nextCounter: number,
): readonly Action[] {
  let after = numbered;
  return readList(value, 'proposals', 0, MAX_INTEGER).map((item) => {
    const proposal = readRecord(item, 'a proposal');
    const counter = readInteger(proposal.counter, 'a proposal counter', after + 1, nextCounter - 1);
    after = counter;
    return {
      proposer: self,
      counter,
      payload: readAppJson(proposal.action, 'a proposal', MAX_ACTION_SIZE),
    };
  });
}
