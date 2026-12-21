import type { Replica } from '../domain/replica.ts';
import { toBase64Url } from './base64url.ts';

/**
 * The replica as the Storage port saves it: the snapshot's fields that the
 * session has so far, its base's last action, and the participant's own
 * identifier, as JSON
 * (message protocol, Snapshot; DR-16). Identifiers are base64url.
 */
export function encodeReplica(replica: Replica): string {
  const { self, session } = replica;
  const { baseLastAction } = session;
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
    // The last action up to the base, which a log starting at a snapshot base cannot give (DR-15).
    baseLastAction:
      baseLastAction === undefined
        ? null
        : {
            n: baseLastAction.n,
            epoch: {
              epoch: baseLastAction.entryEpoch.epoch.number,
              leader: toBase64Url(baseLastAction.entryEpoch.leader.bytes),
            },
          },
    started: session.started,
    ...(session.appState === undefined ? {} : { appState: session.appState }),
  });
}
