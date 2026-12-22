import { describe, expect, it } from 'vitest';
import type { Entry } from '../domain/entry.ts';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import { Epoch } from '../domain/epoch.ts';
import type { Replica } from '../domain/replica.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { deviceIn, joinThrough, listApp, sessionOf } from '../testing/test-device.ts';
import { ActionPipeline } from './action-pipeline.ts';
import { AppAdapter } from './app-adapter.ts';
import { MeshRunner } from './mesh-runner.ts';

function fail(message: string): never {
  throw new Error(message);
}

/** Ben's replica of Ana's session of the list app, Ana its leader. */
async function bensReplica(): Promise<Replica> {
  const world = new FakeWorld();
  const [ana, ben] = ['Ana', 'Ben'].map((name, at) =>
    deviceIn(world, name, at + 1, [listApp], new MemoryStorage()),
  );
  if (ana === undefined || ben === undefined) fail('expected devices');
  await sessionOf(ana, 'Ana');
  await joinThrough(ana, ben, 'Ben');
  return ben.logic.replica ?? fail('expected a member');
}

/** An action pipeline on this replica, alone on a mesh with no link, which records what it keeps. */
function pipelineOf(start: Replica) {
  const world = new FakeWorld();
  const { transport, ports } = world.device('Ben', 3);
  let replica = start;
  const kept: Replica[] = [];
  const mesh = new MeshRunner(transport, world.clock, ports.random, {
    self: () => replica.self,
    epoch: () => replica.session.epoch,
    seniority: () => replica.session.members.map(({ id }) => id),
    received: () => undefined,
    routeChanged: () => undefined,
    heartbeat: () => undefined,
    silent: () => undefined,
    refusalSent: () => undefined,
  });
  const app = new AppAdapter(listApp);
  const pipeline = new ActionPipeline(mesh, {
    replica: () => replica,
    app: () => app,
    catchingUp: () => false,
    keep: (next) => {
      replica = next;
      kept.push(next);
    },
  });
  return { pipeline, kept };
}

/** The leader's next action entry, which follows the replica's last entry: its log does not diverge. */
function nextEntry(replica: Replica): Entry {
  const { leader, last } = replica.session;
  return {
    n: last.n + 1,
    entryEpoch: new EntryEpoch(Epoch.FIRST, leader),
    previous: last.entryEpoch,
    kind: 'action',
    action: { proposer: leader, counter: 1, payload: 'after the decision' },
  };
}

describe("ActionPipeline, a participant of a merge's discarded branch", () => {
  it("SC-24, SC-28: a device that awaits its merge `Snapshot` keeps aside the kept leader's entry that follows its own log, which does not diverge, and applies it only once merged", async () => {
    const replica = await bensReplica();
    const entry = nextEntry(replica);
    const e = replica.session.epoch;

    // Not awaiting a merge, the same entry is applied at once: it follows the log.
    const free = pipelineOf(replica);
    free.pipeline.entry(entry, e);
    expect(free.kept.map((kept) => kept.session.last.n)).toEqual([entry.n]);

    const waiting = pipelineOf(replica);
    waiting.pipeline.awaitMerge();
    waiting.pipeline.entry(entry, e);
    expect(waiting.kept).toEqual([]);
    waiting.pipeline.merged();
    expect(waiting.kept.map((kept) => kept.session.last.n)).toEqual([entry.n]);
  });
});
