import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import type { Applied, Refusal } from './applied.ts';
import type { ParticipantId } from './participant-id.ts';
import type { Session } from './session.ts';

/**
 * One device's own wrapper around its copy of the session aggregate: its
 * participant identifier, its next proposal counter and the proposal that
 * awaits its entry or its refusal (DR-03).
 */
export class Replica {
  private constructor(
    readonly self: ParticipantId,
    readonly session: Session,
    readonly nextCounter: number,
    /** The proposal not numbered yet: one at a time keeps the proposer's order. */
    readonly pending: Action | undefined,
  ) {}

  static welcome(self: ParticipantId, snapshot: Session): Replica {
    return new Replica(self, snapshot, 1, undefined);
  }

  /** A proposal of this device, under its next counter; there is no other proposal pending. */
  propose(payload: AppJson): Replica {
    const action = { proposer: this.self, counter: this.nextCounter, payload };
    return new Replica(this.self, this.session, this.nextCounter + 1, action);
  }

  /**
   * Keeps the session that a command gave, and forgets the pending proposal
   * once its entry numbers it, or once it is refused (DR-03, SC-18).
   */
  record(applied: Applied): Replica {
    const settled = this.settles(applied);
    return new Replica(
      this.self,
      applied.session,
      this.nextCounter,
      settled ? undefined : this.pending,
    );
  }

  /** The leader refused a proposal of this device: refused, if it is the pending one (SC-18). */
  refused(counter: number, reason: Refusal): Applied {
    const pending = this.pending?.counter === counter;
    return {
      session: this.session,
      events: pending ? [{ kind: 'actionRefused', participant: this.self, reason }] : [],
    };
  }

  private settles({ entry, events }: Applied): boolean {
    const { pending, self } = this;
    if (pending === undefined) return false;
    if (entry?.kind === 'action') {
      return entry.action.proposer.compare(self) === 0 && entry.action.counter === pending.counter;
    }
    // Only refused gives an actionRefused event, and only for this device's pending proposal.
    return events.some(({ kind }) => kind === 'actionRefused');
  }
}
