import type { DomainEvent } from '../domain/applied.ts';
import { Epoch } from '../domain/epoch.ts';
import type { ParticipantId } from '../domain/participant-id.ts';
import type { Replica } from '../domain/replica.ts';
import type { LinkId } from '../ports/transport.ts';
import type { Envelope, Snapshot } from '../protocol/messages.ts';
import { ActionPipeline } from './action-pipeline.ts';
import type { AppAdapter } from './app-adapter.ts';
import { HandshakeRunner } from './handshake-runner.ts';
import { LeadershipRunner } from './leadership-runner.ts';
import { MeshRunner } from './mesh-runner.ts';
import { MessageRouter } from './message-router.ts';
import type { Ports } from './ports.ts';
import type { MessageCode } from './view-state.ts';

/** The runners of one device's session logic. */
export interface Runners {
  readonly mesh: MeshRunner;
  readonly handshake: HandshakeRunner;
  readonly pipeline: ActionPipeline;
  readonly leadership: LeadershipRunner;
  readonly router: MessageRouter;
}

/** What the runners ask of the session logic, which each runner's host passes on. */
export interface SessionHooks {
  replica(): Replica | undefined;
  app(): AppAdapter | undefined;
  /** Sound and vibration are on (DR-05). */
  feedbackOn(): boolean;
  received(link: LinkId, envelope: Envelope): void;
  silent(member: ParticipantId): void;
  show(): void;
  tell(code: MessageCode, values: Readonly<Record<string, string>>): void;
  keep(replica: Replica, events: readonly DomainEvent[]): void;
  merged(bySnapshot: boolean): void;
  mergeAbandoned(): void;
  refusedInMerge(): void;
  welcomed(link: LinkId, snapshot: Snapshot): void;
}

/**
 * Builds the runners and gives each its host. The mesh runner comes first:
 * the first message identifier is drawn first, before any participant or
 * session identifier.
 */
export function wire(ports: Ports, offerPrefix: string, hooks: SessionHooks): Runners {
  // The runners name one another in their hosts, which run only once all are built.
  let handshake: HandshakeRunner;
  let pipeline: ActionPipeline;
  let leadership: LeadershipRunner;
  const mesh = new MeshRunner(ports.transport, ports.clock, ports.random, {
    self: () => hooks.replica()?.self ?? handshake.newcomerSelf,
    epoch: () => hooks.replica()?.session.epoch ?? Epoch.FIRST,
    seniority: () => hooks.replica()?.session.members.map(({ id }) => id) ?? [],
    received: (link, envelope) => hooks.received(link, envelope),
    routeChanged: (member) => {
      pipeline.routeChanged(member);
      leadership.routeChanged(member);
    },
    heartbeat: () => {
      const session = hooks.replica()?.session;
      if (session === undefined) return undefined;
      const { leader, last } = session;
      const merging = leadership.partnerShown();
      return {
        leader,
        lastSequence: last.n,
        lastEntryEpoch: last.entryEpoch,
        ...(merging === undefined ? {} : { merging }),
        ...(ports.visibility.isHidden() ? { away: true } : {}),
      };
    },
    silent: (member) => hooks.silent(member),
    refusalSent: (link, max) => handshake.newcomerRefused(link, max),
  });
  handshake = new HandshakeRunner(ports, offerPrefix, mesh, {
    changed: () => hooks.show(),
    feedbackOn: () => hooks.feedbackOn(),
    replica: () => hooks.replica(),
    announce: (code, values) => hooks.tell(code, values),
    returning: () => leadership.returning(),
    merging: () => leadership.merging(),
    starting: () => leadership.newHandshake(),
  });
  pipeline = new ActionPipeline(mesh, {
    replica: () => hooks.replica(),
    app: () => hooks.app(),
    catchingUp: () => leadership.catchingUp(),
    keep: (replica, events) => hooks.keep(replica, events),
  });
  leadership = new LeadershipRunner(mesh, pipeline, ports.clock, {
    replica: () => hooks.replica(),
    app: () => hooks.app(),
    keep: (replica, events) => hooks.keep(replica, events),
    hidden: () => ports.visibility.isHidden(),
    merged: (bySnapshot) => hooks.merged(bySnapshot),
    mergeAbandoned: () => hooks.mergeAbandoned(),
    refusedInMerge: () => hooks.refusedInMerge(),
  });
  const router = new MessageRouter(mesh, handshake, pipeline, leadership, {
    replica: () => hooks.replica(),
    welcomed: (link, snapshot) => hooks.welcomed(link, snapshot),
  });
  return { mesh, handshake, pipeline, leadership, router };
}
