import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

/** One device's own wrapper around its copy of the session aggregate. */
export class Replica {
  private constructor(
    readonly self: ParticipantId,
    readonly session: Session,
  ) {}

  static welcome(self: ParticipantId, snapshot: Session): Replica {
    return new Replica(self, snapshot);
  }
}
