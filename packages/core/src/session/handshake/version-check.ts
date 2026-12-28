import type { HandshakeFailure } from '../../domain/handshake-failure.ts';
import {
  type ConnectionData,
  decodeConnectionData,
  Invalid,
  isCompatible,
  type ProtocolVersions,
  readVersions,
  whoMustUpdate,
} from '../../protocol/connection-data.ts';
import { OLDEST_COMPATIBLE, PROTOCOL_VERSION } from '../../protocol/constants.ts';

/** This build's versions, which the other end's connection data must be compatible with (SC-13). */
const OWN_VERSIONS: ProtocolVersions = {
  version: PROTOCOL_VERSION,
  oldestCompatible: OLDEST_COMPATIBLE,
};

/** Whether the other end's versions are compatible with this build's (SC-13). */
export function compatible(other: ProtocolVersions): boolean {
  return isCompatible(OWN_VERSIONS, other);
}

/** Which device must update, for the explained screen (SC-13). */
export function mustUpdate(
  other: ProtocolVersions,
): Extract<HandshakeFailure, 'ownMustUpdate' | 'otherMustUpdate'> {
  return whoMustUpdate(OWN_VERSIONS, other) === 'own' ? 'ownMustUpdate' : 'otherMustUpdate';
}

/** A code read: its versions, and its data when compatible with this build's. */
export interface CodeRead {
  readonly versions: ProtocolVersions;
  /** Absent: incompatible versions, whatever follows (SC-13). */
  readonly data?: ConnectionData;
}

/**
 * Connection data read on their frame first (readVersions), then decoded
 * in full only when compatible; undefined: no code (message protocol,
 * Connection data).
 */
export function readCode(text: string): CodeRead | undefined {
  const versions = readVersions(text);
  if (versions instanceof Invalid) return undefined;
  if (!isCompatible(OWN_VERSIONS, versions)) return { versions };
  const data = decodeConnectionData(text);
  return data instanceof Invalid ? undefined : { versions, data };
}
