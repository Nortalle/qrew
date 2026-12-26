import type { DomainEvent } from '../../domain/applied.ts';
import type { Epoch } from '../../domain/epoch.ts';
import type { ParticipantId } from '../../domain/participant-id.ts';
import type { Replica } from '../../domain/replica.ts';
import type { Clock } from '../../ports/clock.ts';
import type { EpochStartedBody } from '../../protocol/messages.ts';
import type { ActionPipeline } from '../action-pipeline.ts';
import type { AppAdapter } from '../app-adapter.ts';
import type { MeshRunner } from '../mesh-runner.ts';
import type { CatchUp } from './catch-up.ts';
import type { Election, LeadershipView } from './election.ts';
import type { GroupMeeting, GroupView } from './group-meeting.ts';
import type { KeptBranch } from './kept-branch.ts';
import type { MergeCoordinator } from './merge-coordinator.ts';

/** What the leadership runner asks of the session logic. */
export interface LeadershipHost {
  /** This device's replica, once it is a member. */
  replica(): Replica | undefined;
  /** The session's app, once there is a session. */
  app(): AppAdapter | undefined;
  /** The replica that a command gave becomes this device's and is saved, then the state is shown. */
  keep(replica: Replica, events: readonly DomainEvent[]): void;
  /** Whether this device's page is hidden: it is away in its own eyes, and ranks nobody (DR-07). */
  hidden(): boolean;
  /**
   * A merge reached its outcome on this device: its merge Snapshot, or its
   * own EpochStarted when its branch is kept (Linking groups again, step 4).
   */
  merged(bySnapshot: boolean): void;
  /** This device abandoned a merge whose kept leader vanished before its merge Snapshot (step 4). */
  mergeAbandoned(): void;
  /** The kept leader's EpochStarted named this device in refused, over the app's maximum (step 4). */
  refusedInMerge(): void;
}

/** The ports that the parts of the leadership runner receive. */
export interface LeadershipPorts {
  readonly mesh: MeshRunner;
  readonly pipeline: ActionPipeline;
  readonly clock: Clock;
  readonly host: LeadershipHost;
}

/**
 * The five parts of the leadership runner, as the facade builds them. Each
 * part sees the others only through its own record below, which names the
 * operations that it may call: the compiler holds the links between parts.
 */
export interface LeadershipParts {
  readonly election: Election;
  readonly catchUp: CatchUp;
  readonly meeting: GroupMeeting;
  readonly merges: MergeCoordinator;
  readonly kept: KeptBranch;
}

/** What the election may call on the other parts. */
export interface ElectionLinks {
  readonly catchUp: Pick<CatchUp, 'start' | 'stop'>;
  readonly meeting: Pick<GroupView, 'namesAsLeader'> & Pick<GroupMeeting, 'meets' | 'clearSeen'>;
  readonly merges: Pick<
    MergeCoordinator,
    | 'stopsFollowing'
    | 'awaitsSnapshot'
    | 'clearAside'
    | 'merging'
    | 'resumedLeaderApplies'
    | 'clearKeptPartEnded'
  >;
  readonly kept: Pick<KeptBranch, 'forgetMember'>;
}

/** What the catching up may call on the other parts. */
export interface CatchUpLinks {
  readonly election: Pick<Election, 'catchingUpRole' | 'becomeLeader' | 'leaderUpkeep'>;
  readonly merges: Pick<MergeCoordinator, 'keeping' | 'replayAside'>;
  readonly kept: Pick<KeptBranch, 'finishKeep'>;
}

/** What the meeting of groups may call on the other parts. */
export interface GroupMeetingLinks {
  readonly election: LeadershipView;
  readonly merges: Pick<MergeCoordinator, 'merging' | 'start'>;
  readonly kept: Pick<KeptBranch, 'merged'>;
}

/** What the merge coordinator may call on the other parts. */
export interface MergeCoordinatorLinks {
  readonly election: LeadershipView &
    Pick<Election, 'raiseEpoch' | 'settleFollower' | 'lead' | 'clearHeld' | 'leaderAbove'>;
  readonly catchUp: Pick<CatchUp, 'exclude' | 'adoptedMerge'>;
  readonly meeting: GroupView & Pick<GroupMeeting, 'meets' | 'clearSeen' | 'summaryHeard'>;
  readonly kept: Pick<
    KeptBranch,
    'keepBranch' | 'catchUpFirst' | 'answersRepeat' | 'dropKeep' | 'mergedOtherwise'
  >;
}

/** What the kept branch may call on the other parts. */
export interface KeptBranchLinks {
  readonly election: Pick<LeadershipView, 'known'> &
    Pick<Election, 'raiseEpoch' | 'startCatchingUp'>;
  readonly merges: Pick<MergeCoordinator, 'keeping' | 'returnerLink' | 'end'>;
}

/** A new leader's EpochStarted, as it arrived. */
export interface Started {
  readonly sender: ParticipantId;
  readonly body: EpochStartedBody;
  readonly e: Epoch;
}
