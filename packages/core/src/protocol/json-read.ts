import type { AppJson } from '../domain/app-json.ts';
import { DisplayName } from '../domain/display-name.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { fromBase64Url } from './base64url.ts';
import { encodeUtf8 } from './utf8.ts';

/** A JSON object, its fields not checked yet. */
export type JsonObject = Readonly<Record<string, unknown>>;

/** The largest integer of the protocol's fields: a sequence number, a counter, an identifier of a message. */
export const MAX_INTEGER = 2 ** 31 - 1;
const IDENTIFIER_BYTES = 16;

/** Thrown by the checks inside decodeMessage and decodeReplica only, and turned into Invalid there. */
export class Refused extends Error {}

export function readRecord(value: unknown, what: string): JsonObject {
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

export function readBoolean(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new Refused(`${what}: not a boolean`);
  return value;
}

export function readIdentifier(value: unknown, what: string): Uint8Array {
  const bytes = typeof value === 'string' ? fromBase64Url(value) : undefined;
  if (bytes?.length !== IDENTIFIER_BYTES) throw new Refused(`${what}: not an identifier`);
  return bytes;
}

export function readParticipant(value: unknown, what: string): ParticipantId {
  return new ParticipantId(readIdentifier(value, what));
}

export function readEpoch(value: unknown, what: string): Epoch {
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

export function readDisplayName(value: unknown, what: string): DisplayName {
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
