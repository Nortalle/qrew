import type { Applied, Refusal } from '../../domain/applied.ts';
import type { EntryEpoch } from '../../domain/entry-epoch.ts';
import { Epoch } from '../../domain/epoch.ts';
import {
  type GroupSummary,
  lists,
  type MergeAdmission,
  sameGroup,
} from '../../domain/group-summary.ts';
import { isAmong, type ParticipantId, ParticipantMap } from '../../domain/participant-id.ts';
import type { Replica } from '../../domain/replica.ts';
import type { Session } from '../../domain/session.ts';
import type { LinkId } from '../../ports/transport.ts';
import type { EpochStartedBody } from '../../protocol/messages.ts';
import type { AppAdapter } from '../app-adapter.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { LeadershipHost, KeptBranchLinks, LeadershipPorts } from './parts.ts';

/** The kept leader's merge while it catches up from its own group first (step 4). */
export interface Keeping {
  readonly own: GroupSummary;
  readonly other: GroupSummary;
  readonly admission: MergeAdmission;
  readonly epoch: Epoch;
}

/** A summary's members, in one order, to compare two summaries' members. */
const membersOf = (summary: GroupSummary): string =>
  summary.members
    .map(({ participant }) => participant.key)
    .toSorted()
    .join();

/**
 * The kept leader's record of a participant of the other group that it
 * merged in, or refused over the app's maximum (Linking groups again,
 * step 4, A repeat or a new return): the other group's summary that it
 * merged, its own that it sent, the merge's epoch, in whose entry epoch the
 * merge Snapshot's last entry is, for a member refused, the EpochStarted
 * that names it in refused, and whether a Heartbeat of the other summary's
 * leader, heard since, showed it still leading the summary's epoch.
 */
interface MergedIn {
  readonly other: GroupSummary;
  readonly stillLed?: boolean;
  readonly own: GroupSummary;
  readonly epoch: Epoch;
  readonly refused?: EpochStartedBody;
}

/**
 * As the kept leader of a merge, the EpochStarted that it sent and that
 * merge's epoch: sent again to a member of the other group whose
 * ResyncRequest is still below that epoch (step 4).
 */
interface MergeStarted {
  readonly body: EpochStartedBody;
  readonly epoch: Epoch;
}

/**
 * The leader whose branch a merge kept (Linking groups again, steps 4 and
 * 6): the merge's epoch, then, once caught up, the other group's members
 * numbered in and sent its Snapshot; its records of them, which answer a
 * repeat of their return and their ResyncRequests.
 */
export class KeptBranch {
  /** As a merge's kept leader, its record of each participant of the other group, until it follows (step 4). */
  private readonly mergedIn = new ParticipantMap<MergedIn>();
  /** As the kept leader of a merge, the EpochStarted that it sent, in that merge's epoch (step 4). */
  private mergeStarted: MergeStarted | undefined;
  private readonly mesh: MeshRunner;
  private readonly host: LeadershipHost;

  constructor(
    { mesh, host }: LeadershipPorts,
    private readonly parts: KeptBranchLinks,
  ) {
    this.mesh = mesh;
    this.host = host;
  }

  /**
   * Its branch is kept: it starts an epoch higher than both, sends
   * EpochStarted naming both summaries' members, each once, its own first,
   * without the members refused over the app's maximum, which it names in
   * refused and records (step 4). What it numbers once caught up.
   */
  keepBranch(replica: Replica, own: GroupSummary, other: GroupSummary): Keeping {
    const admission = replica.session.mergeAdmission(own, other);
    const above = Epoch.max(own.epoch, other.epoch);
    const started = replica.session.startEpoch(
      replica.self,
      Epoch.max(this.parts.election.known(), above),
    );
    this.host.keep(replica.record(started), started.events);
    this.parts.election.raiseEpoch(started.session.epoch);
    const ours = own.members.map(({ participant }) => participant);
    const theirs = [
      ...admission.rejoined,
      ...admission.joined.map(({ participant }) => participant),
    ];
    const { last } = started.session;
    const body: EpochStartedBody = {
      members: [...ours, ...theirs],
      refused: admission.refused,
      lastSequence: last.n,
      lastEntryEpoch: last.entryEpoch,
    };
    this.mesh.broadcast({ t: 'EpochStarted', body });
    this.mergeStarted = { body, epoch: started.session.epoch };
    for (const id of admission.refused) {
      this.mergedIn.set(id, { other, own, epoch: started.session.epoch, refused: body });
    }
    return { own, other, admission, epoch: started.session.epoch };
  }

  /**
   * Then it catches up from its own group first, the members in both
   * summaries never its source, the merge still under way (step 4).
   */
  catchUpFirst(replica: Replica, own: GroupSummary, other: GroupSummary): void {
    const ours = own.members.map(({ participant }) => participant);
    const named = ours.filter(
      (id) => !id.equals(replica.self) && !lists(other, id) && this.mesh.isHeard(id),
    );
    this.parts.election.startCatchingUp(named);
  }

  /**
   * The kept leader has caught up: it numbers participant-rejoined for each
   * of the other summary's members that its replica holds, in that order,
   * participant-left for each member that the other summary's left names,
   * then participant-joined for each that it does not hold, with the
   * summary's display name or a new default and realAddress, so that admit
   * counts the places after the departures, as mergeAdmission does; it sends each of
   * those members its merge Snapshot, by the returner's link when no route
   * reaches it, and keeps its record of each; the merge then ends (steps 4
   * and 6).
   */
  finishKeep(keeping: Keeping): void {
    const { own, other, admission, epoch } = keeping;
    const link = this.parts.merges.returnerLink();
    for (const id of admission.rejoined) {
      this.number((session, app) => session.readmit(id, this.realAddressOf(other, id), app));
    }
    const self = this.host.replica()?.self;
    for (const id of other.left) {
      const member = this.host.replica()?.session.members.some((one) => one.id.equals(id));
      if (member === true && self?.equals(id) !== true) {
        this.number((session, app) => session.remove(id, app));
      }
    }
    for (const { participant, displayName, realAddress } of admission.joined) {
      this.number((session, app) => session.admit(participant, displayName, realAddress, app));
    }
    const snapshot = this.host.replica()?.session;
    if (snapshot !== undefined) {
      for (const id of [...admission.rejoined, ...admission.joined.map((one) => one.participant)]) {
        this.mergedIn.set(id, { other, own, epoch });
        if (!this.mesh.reaches(id) && link !== undefined) {
          this.mesh.send(link, { t: 'Snapshot', body: snapshot }, id);
        } else {
          this.mesh.sendTo(id, { t: 'Snapshot', body: snapshot });
        }
      }
    }
    this.parts.merges.end();
    this.host.merged(false);
  }

  /**
   * On the leader, a ResyncRequest from a participant of a merge's other
   * group: dropped while the kept leader catches up; a member refused over
   * the maximum gets its EpochStarted again; one whose merge Snapshot may
   * have been lost gets it again; a member that the merge's EpochStarted
   * names, still in an epoch below it with no record, a device in both
   * summaries, gets that EpochStarted again (step 4). Whether it answered.
   */
  resyncRequest(sender: ParticipantId, e: Epoch): boolean {
    const replica = this.host.replica();
    if (replica === undefined) return false;
    const keeping = this.parts.merges.keeping();
    if (keeping !== undefined && lists(keeping.other, sender)) return true;
    const record = this.mergedIn.get(sender);
    const started = this.mergeStarted;
    if (
      record === undefined &&
      started !== undefined &&
      started.epoch.number === replica.session.epoch.number &&
      e.isOlderThan(started.epoch) &&
      isAmong(started.body.members, sender)
    ) {
      this.mesh.sendTo(sender, { t: 'EpochStarted', body: started.body });
      return true;
    }
    if (record === undefined) return false;
    if (record.refused !== undefined) {
      this.mesh.sendTo(sender, { t: 'EpochStarted', body: record.refused });
    } else {
      this.mesh.sendTo(sender, { t: 'Snapshot', body: replica.session });
    }
    return true;
  }

  /**
   * A returning participant's JoinRequest that its records answer: a member
   * refused over the maximum gets its EpochStarted again; a repeat of a
   * merge, whose group has the epoch, leader and last sequence number of
   * the summary merged, gets its summary and Snapshot again; any other is a
   * new return, its record gone (step 4). Whether it answered.
   */
  answersRepeat(
    link: LinkId,
    participant: ParticipantId,
    group: GroupSummary,
    session: Session,
  ): boolean {
    const record = this.mergedIn.get(participant);
    if (record?.refused !== undefined) {
      this.mesh.send(link, { t: 'EpochStarted', body: record.refused }, participant);
      return true;
    }
    if (record !== undefined && sameGroup(record.other, group)) {
      // Its GroupSummary or its merge Snapshot was lost: both go again.
      this.mesh.send(link, { t: 'GroupSummary', body: record.own }, participant);
      this.mesh.send(link, { t: 'Snapshot', body: session }, participant);
      return true;
    }
    this.mergedIn.delete(participant);
    return false;
  }

  /**
   * Whether a record of a merge holds another summary of this summary's
   * leader in its epoch that lists other members: that leader decided the
   * merge on another pair of summaries (P-PAIR-13).
   */
  mergedOtherwise(summary: GroupSummary): boolean {
    return [...this.mergedIn.values()].some(
      ({ other, stillLed }) =>
        stillLed !== true &&
        other.leader.equals(summary.leader) &&
        other.epoch.number === summary.epoch.number &&
        membersOf(other) !== membersOf(summary),
    );
  }

  /**
   * A Heartbeat of a leader naming itself: a record whose other summary is
   * that leader's in this epoch shows that the leader has not left that
   * epoch, so has decided no merge of its own on it (P-PAIR-13).
   */
  stillLeads(sender: ParticipantId, leader: ParticipantId, e: Epoch): void {
    if (!sender.equals(leader)) return;
    for (const [id, record] of this.mergedIn.entries()) {
      const { other } = record;
      if (other.leader.equals(sender) && other.epoch.number === e.number) {
        this.mergedIn.set(id, { ...record, stillLed: true });
      }
    }
  }

  /** Whether a record of a merge holds the other summary of this leader, in this epoch. */
  merged(leader: ParticipantId, epoch: Epoch): boolean {
    return [...this.mergedIn.values()].some(
      ({ other }) => other.leader.equals(leader) && other.epoch.number === epoch.number,
    );
  }

  /**
   * A Heartbeat of a participant that it merged in, whose last entry is in
   * the merge's entry epoch or a later one, shows that it adopted its merge
   * Snapshot: the record goes (step 4).
   */
  heardFrom(sender: ParticipantId, lastEntryEpoch: EntryEpoch): void {
    const record = this.mergedIn.get(sender);
    if (record !== undefined && lastEntryEpoch.epoch.number >= record.epoch.number) {
      this.mergedIn.delete(sender);
    }
  }

  /** A participant merged in and numbered disconnected: a later JoinRequest of it is a new return (step 4). */
  forgetMember(member: ParticipantId): void {
    this.mergedIn.delete(member);
  }

  /**
   * As a kept leader still catching up, it followed another leader's
   * EpochStarted: the merge is abandoned, its EpochStarted and its records
   * of the members it refused forgotten (P-KEPTLEADER-07).
   */
  dropKeep(keeping: Keeping): void {
    // The keep's EpochStarted is the latest merge this device started, and the refused members' records are its own.
    this.mergeStarted = undefined;
    for (const id of keeping.admission.refused) this.mergedIn.delete(id);
  }

  /** This device leaves (SC-29): it keeps no record of a merge. */
  forget(): void {
    this.mergedIn.clear();
  }

  /** As the leader, numbers an entry with this command and sends it to everyone it reaches. */
  private number(command: (session: Session, app: AppAdapter) => Applied | Refusal): void {
    const replica = this.host.replica();
    const app = this.host.app();
    if (replica === undefined || app === undefined) return;
    const applied = command(replica.session, app);
    if (typeof applied === 'string') return;
    this.host.keep(replica.record(applied), applied.events);
    if (applied.entry !== undefined) this.mesh.broadcast({ t: 'Entry', body: applied.entry });
  }

  /** Whether a member of the other summary publishes its real address, as that summary says (DR-02). */
  private realAddressOf(other: GroupSummary, id: ParticipantId): boolean {
    return other.members.find(({ participant }) => participant.equals(id))?.realAddress ?? false;
  }
}
