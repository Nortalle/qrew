/** This build's protocol version and the oldest one it can work with (message protocol, Versioning). */
export const PROTOCOL_VERSION = 2;
export const OLDEST_COMPATIBLE = 2;

/** Encoded sizes, in bytes (message protocol, Constants). */
export const MAX_MESSAGE_SIZE = 64 * 1024;
export const MAX_ACTION_SIZE = 4 * 1024;
export const MAX_APP_STATE_SIZE = 32 * 1024;

/** Timing, in milliseconds (message protocol, Constants), tuned on phones (DR-07). */
export const HEARTBEAT_INTERVAL = 1000;
export const SILENCE_TIMEOUT = 4000;
/** A direct link to a member not away on which nothing arrived for this long is quiet (Relays). */
export const LINK_SILENCE = 2000;
export const ELECTION_WAIT = 2000;
/** A new leader's wait for each page of entries that it fetches (Catching up). */
export const ENTRIES_WAIT = 1000;
export const LINK_OPEN_TIMEOUT = 15_000;
export const JOIN_RETRY = 5000;
/** How long a leaving device keeps its links open after sending Leave (SC-29). */
export const LEAVE_GRACE = 1000;

/** The log's and the epoch history's bounds, which the domain applies (message protocol, Constants, P-LOG-05). */
export { MAX_HISTORY, MAX_LOG } from '../domain/session.ts';
