import type { Replica } from '../domain/replica.ts';
import { toBase64Url } from './base64url.ts';

/**
 * The replica as the Storage port saves it: the snapshot's fields that the
 * session has so far, and the participant's own identifier, as JSON
 * (message protocol, Snapshot; DR-16). Identifiers are base64url.
 */
export function encodeReplica(replica: Replica): string {
  const { self, session } = replica;
  return JSON.stringify({
    self: toBase64Url(self.bytes),
    session: toBase64Url(session.id.bytes),
    app: session.appId,
    members: session.members.map((member) => ({
      id: toBase64Url(member.id.bytes),
      displayName: member.displayName.text,
      status: member.status,
    })),
    leader: toBase64Url(session.leader.bytes),
    started: session.started,
    ...(session.appState === undefined ? {} : { appState: session.appState }),
  });
}
