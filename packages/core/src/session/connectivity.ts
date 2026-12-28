import type { ParticipantId } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';

/**
 * Whether this device is disconnected from the others of its session
 * (SC-23, ViewState.disconnected), and whether, so, it started an epoch of
 * its own, which only the merge's outcome ends (SC-23, SC-24).
 */
export class Connectivity {
  private cut = false;
  private ownEpoch = false;

  constructor(private readonly isHeard: (member: ParticipantId) => boolean) {}

  /** This device hears no other member of its session (SC-23). */
  get disconnected(): boolean {
    return this.cut;
  }

  /** Whether this device is a member of a session that has another member, none of whom it hears (SC-23). */
  hearsNoMember(replica: Replica | undefined): boolean {
    if (replica === undefined) return false;
    const others = replica.session.members.filter(({ id }) => !id.equals(replica.self));
    return others.length > 0 && others.every(({ id }) => !this.isHeard(id));
  }

  /**
   * Whether this device, disconnected from the others, follows again a
   * leader that it hears, another member heard: at once if it started no
   * epoch of its own, never otherwise, the merge's outcome ending it then
   * (SC-23, SC-24).
   */
  hearsAgain(replica: Replica | undefined): boolean {
    if (!this.cut || this.ownEpoch || replica === undefined) return false;
    return this.isHeard(replica.session.leader) && !this.hearsNoMember(replica);
  }

  /** This device hears no other member any more (SC-23). */
  cutOff(): void {
    this.cut = true;
  }

  /** This device became leader: disconnected, that epoch is its own, until the merge's outcome (SC-23, SC-24). */
  becameLeader(): void {
    if (this.cut) this.ownEpoch = true;
  }

  /** It is no longer disconnected from the others, or it left (SC-23, SC-24, SC-29). */
  reconnect(): void {
    this.cut = false;
    this.ownEpoch = false;
  }
}
