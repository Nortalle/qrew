import type { Action } from './action.ts';
import type { AppJson } from './app-json.ts';
import { AppLimits } from './app-limits.ts';
import type { AppStep } from './app-step.ts';
import type { Applied, DomainEvent, EntryRefusal, Refusal } from './applied.ts';
import type { DisplayName } from './display-name.ts';
import { DisplayNames } from './display-names.ts';
import type {
  Entry,
  EntryHead,
  EpochStart,
  ParticipantJoinedEntry,
  ParticipantRejoinedEntry,
} from './entry.ts';
import { EntryEpoch } from './entry-epoch.ts';
import { Epoch } from './epoch.ts';
import type { GroupMember, GroupSummary, MergeAdmission } from './group-summary.ts';
import { LogPoint } from './log-point.ts';
import { Participant } from './participant.ts';
import { isAmong, type ParticipantId } from './participant-id.ts';
import type { SessionId } from './session-id.ts';

/** A display name of the default form, "Participant" and a number (SC-05, SC-28). */
const DEFAULT_NAME = /^Participant [1-9]\d*$/u;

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
  /**
   * The last action entry up to the base, kept from the snapshot's
   * lastAction; none for a new session (message protocol, Snapshot, DR-15).
   */
  readonly baseLastAction?: LogPoint;
  /**
   * The members whose participant-left entry was dropped from the log since
   * the last snapshot adopted, the latest MAX_PARTICIPANTS at most, oldest
   * first; none for a session from a snapshot (message protocol, P-LOG-07).
   */
  readonly baseLeft?: readonly ParticipantId[];
}

/** The most entries that one Entries message carries (message protocol, Messages). */
export const ENTRIES_PAGE = 16;

/** The most entries that a device keeps after its log's base (message protocol, Constants, P-LOG-05). */
export const MAX_LOG = 64;

/** The most starts that an epoch history keeps, its latest (message protocol, Constants, P-LOG-05). */
export const MAX_HISTORY = MAX_LOG + 1;

/** The session aggregate. Every command returns a new Session; nothing changes in place. */
export class Session {
  private constructor(
    private readonly parts: SessionParts,
    /** The entries applied since the snapshot point (base), oldest first. */
    readonly log: readonly Entry[],
    /** The last entry of the last snapshot (Welcome or Snapshot), or n = 0 for a new session. */
    readonly base: LogPoint,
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

  get baseLastAction(): LogPoint | undefined {
    return this.parts.baseLastAction;
  }

  /** The members that left whose entries the log no longer holds (P-LOG-07). */
  get baseLeft(): readonly ParticipantId[] {
    return this.parts.baseLeft ?? [];
  }

  /**
   * The last action entry of the log, else the base's baseLastAction: the
   * group summary's lastAction (D-15) and the one that a snapshot of this
   * session carries.
   */
  get lastAction(): LogPoint | undefined {
    const entry = this.log.findLast(({ kind }) => kind === 'action');
    return entry === undefined ? this.baseLastAction : new LogPoint(entry.n, entry.entryEpoch);
  }

  /**
   * What this group tells of itself when two groups are linked again: the
   * members given that the session holds, its leader among them, in
   * seniority order, each with its display name and realAddress; the
   * partner of the merge it is sent for, if any; its epoch, leader, last
   * sequence number, epoch history and lastAction, and the members that
   * left: the latest MAX_PARTICIPANTS departures, those of its log first,
   * then those kept with its base, the latest first (message protocol,
   * Group summary, P-LOG-07).
   */
  summary(members: readonly ParticipantId[], to?: ParticipantId): GroupSummary {
    const logged = this.log.flatMap((entry) =>
      entry.kind === 'participantLeft' ? [entry.subject] : [],
    );
    // A participant leaves at most once: it joins again with a new identifier (DR-16, SC-29).
    const left = [
      ...logged.slice(-AppLimits.MAX_PARTICIPANTS),
      ...this.baseLeft.toReversed(),
    ].slice(0, AppLimits.MAX_PARTICIPANTS);
    const { lastAction } = this;
    return {
      members: this.members.flatMap(({ id, displayName, realAddress }) =>
        isAmong(members, id) ? [{ participant: id, displayName, realAddress }] : [],
      ),
      epoch: this.epoch,
      ...(to === undefined ? {} : { to }),
      leader: this.leader,
      lastSequence: this.last.n,
      history: this.history,
      ...(lastAction === undefined ? {} : { lastAction }),
      left,
    };
  }

  /**
   * On the kept leader of a merge, at its decision (message protocol,
   * Linking groups again, step 4): of the other summary's members, those in
   * its own summary left out, since they count in its own only, the ones
   * that this session holds rejoin, in that order; the others join, in that
   * order, a display name of the default form that a member of the merged
   * group already uses given a new default, a chosen one kept; the last of
   * those joining that do not fit limits.max are refused, the places
   * counted as the members, less those that the other summary's left
   * names, plus those joining (SC-12, SC-26, SC-28).
   */
  mergeAdmission(own: GroupSummary, other: GroupSummary): MergeAdmission {
    const ours = own.members.map(({ participant }) => participant);
    const held = this.members.map(({ id }) => id);
    const theirs = other.members.filter(({ participant }) => !isAmong(ours, participant));
    const rejoined = theirs.flatMap(({ participant }) =>
      isAmong(held, participant) ? [participant] : [],
    );
    const staying = this.members.filter(({ id }) => !isAmong(other.left, id));
    const places = Math.max(0, this.limits.max - staying.length);
    const newcomers = theirs.filter(({ participant }) => !isAmong(held, participant));
    const merged = [...staying];
    const joined = newcomers.slice(0, places).map((member): GroupMember => {
      const used = merged.some(({ displayName }) => displayName.text === member.displayName.text);
      const displayName =
        used && DEFAULT_NAME.test(member.displayName.text)
          ? DisplayNames.defaultDisplayName(merged)
          : member.displayName;
      merged.push(new Participant(member.participant, displayName, 'connected'));
      return { ...member, displayName };
    });
    const refused = newcomers.slice(places).map(({ participant }) => participant);
    return { rejoined, joined, refused };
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
    const start = LogPoint.start(creator.id);
    const parts = {
      id,
      appId,
      limits,
      epoch: Epoch.FIRST,
      leader: creator.id,
      members,
      last: start,
      history: [],
      appState,
    };
    return { session: new Session(parts, [], start), events: [] };
  }

  /**
   * A session as a snapshot gives it (Welcome): its log starts at the
   * snapshot point; or as the saved record gives it, with its log after its
   * base (DR-03, SC-25).
   */
  static restore(parts: SessionParts, log: readonly Entry[] = [], base = parts.last): Session {
    return new Session(parts, log, base);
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
    const { members, limits } = this.parts;
    if (members.length >= limits.max) return 'full';
    const displayName = name ?? DisplayNames.defaultDisplayName(members);
    return this.withEntry(
      {
        ...this.next,
        kind: 'participantJoined',
        subject: id,
        displayName,
        realAddress,
      },
      app,
    );
  }

  /**
   * The leader numbers that a known member came back, in a
   * participant-rejoined entry: the member moves to the end of the list, so
   * that its seniority is the lowest (SC-21), connected (SC-24, SC-25).
   */
  readmit(id: ParticipantId, realAddress: boolean, app: AppStep): Applied {
    return this.withEntry(
      {
        ...this.next,
        kind: 'participantRejoined',
        subject: id,
        realAddress,
      },
      app,
    );
  }

  /**
   * The leader numbers that a member is disconnected, in a
   * participant-disconnected entry: its status becomes disconnected, and it
   * keeps its place (SC-22, SC-26).
   */
  disconnect(id: ParticipantId, app: AppStep): Applied {
    return this.withEntry(
      {
        ...this.next,
        kind: 'participantDisconnected',
        subject: id,
      },
      app,
    );
  }

  /**
   * Whether the app is paused: started, and fewer connected members than its
   * minimum (D-16, DR-17). It follows from the entries alone.
   */
  isPaused(): boolean {
    const connected = this.members.filter(({ status }) => status === 'connected').length;
    return this.started && connected < this.limits.min;
  }

  /**
   * The leader numbers that a member left, in a participant-left entry,
   * which removes it from the list (SC-29): on its Leave, or for a leader
   * that left, as the new leader's first entry (SC-19).
   */
  remove(id: ParticipantId, app: AppStep): Applied {
    return this.withEntry({ ...this.next, kind: 'participantLeft', subject: id }, app);
  }

  /**
   * The leader numbers an action (SC-17): refused as a repeat when its
   * proposer's counter is not above the last one numbered for it (DR-03);
   * refused with paused while the app does not run, before it starts or
   * while it is paused, since the leader numbers no action until the group
   * has enough participants (message protocol, Principles; D-16); refused when the app's rules refuse it (SC-18). Otherwise
   * numbered after the last entry, in the current epoch, and applied.
   */
  number(action: Action, app: AppStep): Applied | Refusal {
    const { members, appState } = this.parts;
    const repeat = members.some(
      ({ id, lastCounter }) => id.equals(action.proposer) && action.counter <= lastCounter,
    );
    if (repeat) return 'repeat';
    if (appState === undefined || this.isPaused()) return 'paused';
    if (!app.validate(appState, action, members)) return 'rules';
    return this.withEntry({ ...this.next, kind: 'action', action }, app);
  }

  /**
   * A follower applies the leader's next entry (SC-04, SC-08, SC-17). The
   * sender's epoch, the envelope's, is refused when older than the
   * session's (SC-20). An entry whose number is already applied is a
   * duplicate with the same entry epoch, and shows a diverged log with
   * another; so does the next one whose previous is not the entry epoch of
   * the last one (message protocol, Ordering, duplicates and loss); one
   * beyond the next comes after a gap; each is refused.
   */
  applyEntry(entry: Entry, sender: Epoch, app: AppStep): Applied | EntryRefusal {
    if (sender.isOlderThan(this.epoch)) return 'olderEpoch';
    if (entry.n <= this.last.n) {
      return this.entryEpochAt(entry.n)?.equals(entry.entryEpoch) === true
        ? 'duplicate'
        : 'diverged';
    }
    if (entry.n > this.last.n + 1) return 'gap';
    // Log matching: the next entry extends this log only if it follows its last entry (DR-03).
    if (!entry.previous.equals(this.last.entryEpoch)) return 'diverged';
    return this.withEntry(entry, app);
  }

  /**
   * The participant that wins an election leads an epoch one higher than
   * any it knows, the session's own and `above` (SC-19); it numbers nothing
   * in it before it has caught up, which the session logic decides.
   */
  startEpoch(leader: ParticipantId, above: Epoch): Applied {
    const known = above.isOlderThan(this.epoch) ? this.epoch : above;
    return this.led(leader, known.next());
  }

  /**
   * A participant follows a new leader: one whose epoch comes after its
   * own. It follows one leader per epoch number: a second leader of the
   * same number makes two groups meet, which a merge settles with an epoch
   * above both (message protocol, Epochs and leaders). Any other epoch, and
   * a sender of an older epoch, are refused (SC-20).
   */
  follow(leader: ParticipantId, epoch: Epoch, sender: Epoch): Applied | EntryRefusal {
    if (sender.isOlderThan(this.epoch) || !this.epoch.isOlderThan(epoch)) return 'olderEpoch';
    return this.led(leader, epoch);
  }

  /**
   * A snapshot from the leader replaces the session (Snapshot), unless its
   * sender's epoch is older than the session's (SC-20).
   */
  adopt(snapshot: Session, sender: Epoch): Applied | EntryRefusal {
    if (sender.isOlderThan(this.epoch)) return 'olderEpoch';
    return { session: snapshot, events: [] };
  }

  /**
   * The entries of the log after number n, at most a page of 16 (message
   * protocol, Entries), cut before the first entry that the page does not
   * fit with, the first one always kept: the caller tells what fits, from
   * the encoded size, MAX_MESSAGE_SIZE; none when the log does not hold the
   * next one, for example before the snapshot point.
   */
  entriesAfter(
    n: number,
    fits: (page: readonly Entry[]) => boolean = () => true,
  ): readonly Entry[] {
    const next = this.log.findIndex((entry) => entry.n === n + 1);
    if (next === -1) return [];
    const page = this.log.slice(next, next + ENTRIES_PAGE);
    const size = page.findIndex((_, i) => i > 0 && !fits(page.slice(0, i + 1)));
    return size === -1 ? page : page.slice(0, size);
  }

  /**
   * Whether the point is its base, or an entry of its log with the same
   * number and entry epoch: the entries after it then extend this log
   * (message protocol, EntriesRequest, ResyncRequest).
   */
  holds(point: LogPoint): boolean {
    return (
      point.equals(this.base) ||
      this.log.some(({ n, entryEpoch }) => point.equals(new LogPoint(n, entryEpoch)))
    );
  }

  /**
   * The head of the next entry that the leader numbers: after the last one,
   * in its own entry epoch, following the last one's (message protocol,
   * Entries).
   */
  private get next(): EntryHead {
    return { n: this.last.n + 1, entryEpoch: this.entryEpoch, previous: this.last.entryEpoch };
  }

  /** The entry epoch that the leader numbers in: its epoch and itself. */
  private get entryEpoch(): EntryEpoch {
    return new EntryEpoch(this.parts.epoch, this.parts.leader);
  }

  /** The session under this leader in this epoch. */
  private led(leader: ParticipantId, epoch: Epoch): Applied {
    const session = new Session({ ...this.parts, leader, epoch }, this.log, this.base);
    return { session, events: [{ kind: 'leaderChanged', participant: leader }] };
  }

  /**
   * The entry epoch of entry n: from the log, the base, else the epoch
   * history of the log (message protocol, Snapshot).
   */
  private entryEpochAt(n: number): EntryEpoch | undefined {
    if (n === this.base.n) return this.base.entryEpoch;
    return (
      this.log.find((entry) => entry.n === n)?.entryEpoch ??
      this.history.findLast(({ from }) => from <= n)?.entryEpoch
    );
  }

  /**
   * The session once the entry is applied, the last one of its log. A log
   * longer than MAX_LOG drops its oldest entry into the base: its point
   * becomes the base, an action its baseLastAction, a participant-left its
   * subject kept with the base; the history keeps its latest MAX_HISTORY
   * starts (message protocol, P-LOG-05, P-LOG-07).
   */
  private withEntry(entry: Entry, app: AppStep): Applied {
    const { history } = this.parts;
    const { entryEpoch } = entry;
    const applied = this.change(entry, app);
    const started = history.some((start) => start.entryEpoch.equals(entryEpoch))
      ? history
      : [...history, { entryEpoch, from: entry.n }];
    const parts: SessionParts = {
      ...this.parts,
      ...applied.parts,
      last: new LogPoint(entry.n, entryEpoch),
      history: started.slice(-MAX_HISTORY),
    };
    const log = [...this.log, entry];
    const [dropped] = log;
    const session =
      log.length > MAX_LOG && dropped !== undefined
        ? new Session(
            Session.droppedInto(parts, dropped),
            log.slice(1),
            new LogPoint(dropped.n, dropped.entryEpoch),
          )
        : new Session(parts, log, this.base);
    return { session, entry, events: [applied.event] };
  }

  /** What the base keeps of an entry dropped from the log (P-LOG-05, P-LOG-07). */
  private static droppedInto(parts: SessionParts, dropped: Entry): SessionParts {
    const point = new LogPoint(dropped.n, dropped.entryEpoch);
    if (dropped.kind === 'action') return { ...parts, baseLastAction: point };
    if (dropped.kind !== 'participantLeft') return parts;
    const baseLeft = [...(parts.baseLeft ?? []), dropped.subject];
    return { ...parts, baseLeft: baseLeft.slice(-AppLimits.MAX_PARTICIPANTS) };
  }

  /**
   * What the entry changes in the session, by its kind; a membership entry,
   * once the app has started, tells the app with the subject as it was before
   * the entry and the members after it (SC-35).
   */
  private change(entry: Entry, app: AppStep): Change {
    const change = this.changeOf(entry, app);
    const { appState } = this.parts;
    const { members } = change.parts;
    if (entry.kind === 'action' || appState === undefined || members === undefined) return change;
    const subject = [...this.members, ...members].find(({ id }) => id.equals(entry.subject));
    if (subject === undefined) return change;
    return {
      ...change,
      parts: {
        ...change.parts,
        appState: app.participantsChanged(appState, change.event, subject, members),
      },
    };
  }

  private changeOf(entry: Entry, app: AppStep): Change {
    switch (entry.kind) {
      case 'action':
        return this.withAction(entry.action, app);
      case 'participantJoined':
        return this.withMember(entry, app);
      case 'participantRejoined':
        return this.withReturn(entry);
      case 'participantDisconnected':
        return this.withStatus(entry.subject, 'disconnected');
      default:
        return this.without(entry.subject);
    }
  }

  /** A participant-rejoined entry moves the member to the end of the list, connected (SC-21, SC-24). */
  private withReturn({ subject, realAddress }: ParticipantRejoinedEntry): Change {
    const isSubject = ({ id }: Participant) => id.equals(subject);
    const others = this.members.filter((member) => !isSubject(member));
    const back = this.members
      .filter(isSubject)
      .map(
        ({ displayName, lastCounter }) =>
          new Participant(subject, displayName, 'connected', lastCounter, realAddress),
      );
    return {
      parts: { members: [...others, ...back] },
      event: { kind: 'participantCameBack', participant: subject },
    };
  }

  /** A participant-disconnected entry: the member keeps its place, disconnected (SC-22, SC-26). */
  private withStatus(subject: ParticipantId, status: 'disconnected'): Change {
    return {
      parts: {
        members: this.members.map((member) =>
          member.id.equals(subject)
            ? new Participant(
                member.id,
                member.displayName,
                status,
                member.lastCounter,
                member.realAddress,
              )
            : member,
        ),
      },
      event: { kind: 'participantDisconnected', participant: subject },
    };
  }

  /** A participant-joined entry appends the member; the app starts when its minimum is first reached (SC-03). */
  private withMember(entry: ParticipantJoinedEntry, app: AppStep): Change {
    const { members, limits } = this.parts;
    const { subject, displayName, realAddress } = entry;
    const joined = [...members, new Participant(subject, displayName, 'connected', 0, realAddress)];
    const starts = !this.started && joined.length >= limits.min;
    return {
      parts: { members: joined, appState: starts ? app.initialState(joined) : this.parts.appState },
      event: { kind: 'participantJoined', participant: subject },
    };
  }

  /** A participant-left entry removes the member from the list (SC-29). */
  private without(subject: ParticipantId): Change {
    return {
      parts: { members: this.members.filter(({ id }) => !id.equals(subject)) },
      event: { kind: 'participantLeft', participant: subject },
    };
  }

  /**
   * An action entry: the app applies it, and its proposer's counter becomes
   * the last one numbered for it (DR-03). No leader numbers an action before
   * the app starts (number); one that came anyway would change no app state.
   */
  private withAction(action: Action, app: AppStep): Change {
    const { members, appState } = this.parts;
    const counted = members.map((member) =>
      member.id.equals(action.proposer)
        ? new Participant(
            member.id,
            member.displayName,
            member.status,
            action.counter,
            member.realAddress,
          )
        : member,
    );
    return {
      parts: {
        members: counted,
        appState: appState === undefined ? undefined : app.apply(appState, action),
      },
      event: { kind: 'actionNumbered', participant: action.proposer },
    };
  }
}

/** What an entry changes in the session, and the domain event it raises. */
interface Change {
  readonly parts: Partial<Pick<SessionParts, 'members' | 'appState'>>;
  readonly event: DomainEvent;
}
