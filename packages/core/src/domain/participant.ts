import type { DisplayName } from './display-name.ts';
import type { ParticipantId } from './participant-id.ts';

export type ParticipantStatus = 'connected' | 'disconnected';

/** A member of a session. */
export class Participant {
  constructor(
    readonly id: ParticipantId,
    readonly displayName: DisplayName,
    readonly status: ParticipantStatus,
  ) {}
}
