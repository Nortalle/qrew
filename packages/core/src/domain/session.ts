import type { AppJson } from './app-json.ts';
import type { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import type { Applied, EntryRefusal, Refusal } from './applied.ts';
import type { DisplayName } from './display-name.ts';
import { DisplayNames } from './display-names.ts';
import type { Entry, EpochStart } from './entry.ts';
import { Epoch } from './epoch.ts';
import { LogPoint } from './log-point.ts';
import { Participant } from './participant.ts';
import type { ParticipantId } from './participant-id.ts';
import type { SessionId } from './session-id.ts';

/** What a snapshot holds, with the app's limits that the receiver's own app gives. */
export interface SessionParts {
  readonly id: SessionId;
  readonly appId: string;
  readonly limits: AppLimits;
  readonly epoch: Epoch;
  readonly leader: ParticipantId;
  readonly members: readonly Participant[];
  readonly last: LogPoint;
  readonly history: readonly EpochStart[];
  readonly appState: AppJson | undefined;
}

/** The session aggregate. Every command returns a new Session; nothing changes in place. */
export class Session {
  private constructor(
    private readonly parts: SessionParts,
    /** The entries applied since the snapshot point (base), oldest first. */
    readonly log: readonly Entry[],
  ) {}

  get id(): SessionId {
    return this.parts.id;
  }

  get appId(): string {
    return this.parts.appId;
  }

  get limits(): AppLimits {
    return this.parts.limits;
  }

  get epoch(): Epoch {
    return this.parts.epoch;
  }

  get leader(): ParticipantId {
    return this.parts.leader;
  }

  get members(): readonly Participant[] {
    return this.parts.members;
  }

  get history(): readonly EpochStart[] {
    return this.parts.history;
  }

  get appState(): AppJson | undefined {
    return this.parts.appState;
  }

  get started(): boolean {
    return this.parts.appState !== undefined;
  }

  /** The last entry of the log, else the snapshot point. */
  get last(): LogPoint {
    return this.parts.last;
  }

  /**
   * Creating a session counts as joining it: its creator is its first member and leader (SC-01, I-03).
   * The app starts only once its minimum is reached: at once for a minimum of 1 (SC-01, SC-02).
   */
  static create(
    id: SessionId,
    appId: string,
    limits: AppLimits,
    creator: Participant,
    app: AppStep,
  ): Applied {
    const members = [creator];
    const appState = members.length >= limits.min ? app.initialState(members) : undefined;
    const parts = {
      id,
      appId,
      limits,
      epoch: Epoch.FIRST,
      leader: creator.id,
      members,
      last: LogPoint.START,
      history: [],
      appState,
    };
    return { session: new Session(parts, []), events: [] };
  }

  /** A session as a snapshot gives it (Welcome): its log starts at the snapshot point. */
  static restore(parts: SessionParts): Session {
    return new Session(parts, []);
  }

  /**
   * The leader admits a newcomer: refused when the session is full (SC-12), else
   * appended under its display name, or a default one (SC-04, SC-05), in a
   * numbered participant-joined entry. The app starts when its minimum is first
   * reached (SC-03).
   */
  admit(
    id: ParticipantId,
    name: DisplayName | undefined,
    realAddress: boolean,
    app: AppStep,
  ): Applied | Refusal {
    const { members, limits, epoch } = this.parts;
    if (members.length >= limits.max) return 'full';
    const displayName = name ?? DisplayNames.defaultDisplayName(members);
    return this.withEntry(
      {
        n: this.last.n + 1,
        epoch,
        kind: 'participantJoined',
        subject: id,
        displayName,
        realAddress,
      },
      app,
    );
  }

  /**
   * A follower applies the leader's next entry (SC-04, SC-08): one whose
   * number is already applied is a duplicate, one beyond the next comes
   * after a gap, and both are refused.
   */
  applyEntry(entry: Entry, app: AppStep): Applied | EntryRefusal {
    if (entry.n <= this.last.n) return 'duplicate';
    if (entry.n > this.last.n + 1) return 'gap';
    return this.withEntry(entry, app);
  }

  /** The session once a participant-joined entry is applied: the app starts when its minimum is first reached (SC-03). */
  private withEntry(entry: Entry, app: AppStep): Applied {
    const { members, limits, history } = this.parts;
    const { subject, displayName, realAddress, epoch } = entry;
    const joined = [...members, new Participant(subject, displayName, 'connected', 0, realAddress)];
    const starts = !this.started && joined.length >= limits.min;
    const session = new Session(
      {
        ...this.parts,
        members: joined,
        last: new LogPoint(entry.n, epoch),
        history: history.some((start) => start.epoch.number === epoch.number)
          ? history
          : [...history, { epoch, from: entry.n }],
        appState: starts ? app.initialState(joined) : this.parts.appState,
      },
      [...this.log, entry],
    );
    return { session, entry, events: [{ kind: 'participantJoined', participant: subject }] };
  }
}
