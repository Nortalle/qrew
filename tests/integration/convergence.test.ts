import { HEARTBEAT_INTERVAL, JOIN_RETRY } from '@qrew/core';
import { comeBack, FakeWorld, NAMES } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
import { type Device, reload, testAppSession } from './devices.ts';

/** A message type that the fake network can drop. */
type Dropped = NonNullable<Parameters<FakeWorld['network']['drop']>[2]>[number];

/** The message types whose loss a seed may draw on one direction of one link (K4). */
const DROPPED: readonly Dropped[] = [
  'Heartbeat',
  'Away',
  'Back',
  'EpochStarted',
  'EpochAck',
  'Snapshot',
  'GroupSummary',
  'GroupSeen',
  'Entry',
  'Entries',
  'EntriesRequest',
  'ResyncRequest',
  'ProposeAction',
  'LinkState',
];

/** The seeds and sizes of the run; environment variables may change them to explore, the defaults being the row's. */
const FIRST_SEED = Number(process.env['CONVERGENCE_FROM'] ?? 1);
const SEEDS = Number(process.env['CONVERGENCE_SEEDS'] ?? 200);
const SIZES = (process.env['CONVERGENCE_SIZES'] ?? '3,4,5').split(',').map(Number);

/** How long the disturbances last, and the bound within which the devices then agree (slices.md, 5g, L8). */
const DISTURBED = 120_000;
const BOUND = 60_000;
/** How long a person waits for a handshake under way to end before giving it up. */
const HANDSHAKE_WAIT = 2 * JOIN_RETRY + HEARTBEAT_INTERVAL;

/** A seeded draw (mulberry32): the same sequence for the same seed. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Why the devices do not follow one leader in one epoch with one log, every
 * member listed and shown connected; none when they do. Each property is
 * checked across all the devices before the next, so that the first one
 * found names the class: groups apart show as another leader, not as a
 * member listed disconnected.
 */
function disagreement(devices: readonly Device[], names: readonly string[]): string | undefined {
  const replicas = devices.map(({ logic }) => logic.replica);
  const none = replicas.findIndex((replica) => replica === undefined);
  if (none !== -1) return `${names[none]} is in no session`;
  const sessions = replicas.flatMap((replica) => (replica === undefined ? [] : [replica.session]));
  const [first] = sessions;
  if (first === undefined) return 'no device';
  const checks: readonly [string, (session: (typeof sessions)[number], at: number) => boolean][] = [
    ['follows another leader', (session) => session.leader.equals(first.leader)],
    ['is in another epoch', (session) => session.epoch.number === first.epoch.number],
    [
      'has another last entry',
      (session) =>
        session.last.n === first.last.n && session.last.entryEpoch.equals(first.last.entryEpoch),
    ],
    ['lists other members', (session) => session.members.length === devices.length],
    [
      'lists a member disconnected',
      (session) => session.members.every(({ status }) => status === 'connected'),
    ],
    ['shows itself disconnected', (_, at) => devices[at]?.shown().disconnected !== true],
    [
      'shows a participant disconnected',
      (_, at) => devices[at]?.shown().participants.every(({ connected }) => connected) === true,
    ],
  ];
  for (const [why, holds] of checks) {
    const at = sessions.findIndex((session, index) => !holds(session, index));
    if (at !== -1) return `${names[at]} ${why}`;
  }
  return undefined;
}

/** Each device's leader, epoch, last entry, members as it lists them, open links and screen, for a failing seed's report. */
function stateOf(world: FakeWorld, devices: readonly Device[], names: readonly string[]): string[] {
  const nameOf = (member: Device | undefined) => {
    const leader = member?.logic.replica?.session.leader;
    const at = devices.findIndex(
      ({ logic }) => leader !== undefined && logic.replica?.self.equals(leader),
    );
    return names[at] ?? '?';
  };
  return devices.map((member, at) => {
    const name = names[at] ?? '?';
    const links = world.network.openLinks(name).length;
    const { screen } = member.shown();
    const replica = member.logic.replica;
    if (replica === undefined) return `  ${name}: in no session, ${links} links, screen ${screen}`;
    const { epoch, last, members } = replica.session;
    const listed = members
      .map(({ displayName, status }) => `${displayName.text}${status === 'connected' ? '+' : '-'}`)
      .join(',');
    return `  ${name}: leader ${nameOf(member)}, epoch ${epoch.number}, last ${last.n}@${last.entryEpoch.epoch.number}, members ${listed}, ${links} links, screen ${screen}`;
  });
}

/** The devices grouped by the open links that join them, directly or through others; a device without a link is an island of its own. */
function islands(world: FakeWorld, names: readonly string[]): number[][] {
  const found: number[][] = [];
  const placed = new Set<number>();
  for (const [first] of names.entries()) {
    if (placed.has(first)) continue;
    const island = [first];
    placed.add(first);
    for (let next = 0; next < island.length; next += 1) {
      const from = names[island[next] ?? first] ?? '';
      for (const [other, name] of names.entries()) {
        if (!placed.has(other) && world.network.linkBetween(from, name) !== undefined) {
          placed.add(other);
          island.push(other);
        }
      }
    }
    found.push(island);
  }
  return found;
}

/** The devices that have no open link. */
function linkless(world: FakeWorld, names: readonly string[]): number[] {
  return names.flatMap((name, at) => (world.network.openLinks(name).length === 0 ? [at] : []));
}

/** The returner comes back through the participant's code, any handshake that either shows given up first (SC-25). */
async function returnThrough(
  world: FakeWorld,
  returner: Device,
  participant: Device,
): Promise<void> {
  returner.logic.cancelHandshake();
  participant.logic.cancelHandshake();
  await world.settle();
  await comeBack(world, returner, participant);
  await world.pass(HEARTBEAT_INTERVAL);
}

/** The devices' handshakes end, every device showing its session, or HANDSHAKE_WAIT passes. */
async function handshakesEnded(world: FakeWorld, devices: readonly Device[]): Promise<void> {
  const until = world.clock.now() + HANDSHAKE_WAIT;
  while (
    world.clock.now() < until &&
    devices.some((member) => member.shown().screen !== 'session')
  ) {
    await world.pass(250);
  }
}

/**
 * One seeded run of n devices: DISTURBED of splits, heals, reloads, hidden
 * and shown pages, dropped message types, proposals and returns through a
 * code; then every link carries, every page is shown, the handshakes under
 * way end or are given up, and while the open links leave several islands,
 * a device of the first reads the code of a device of another. Why the
 * devices still disagree BOUND after that, with what each holds; none when
 * they agree.
 */
async function run(
  seed: number,
  n: number,
): Promise<{ readonly why?: string; readonly trace: readonly string[] }> {
  const random = seeded(seed * 7919 + n);
  const pick = <T>(list: readonly T[]): T => {
    const drawn = list[Math.floor(random() * list.length)];
    if (drawn === undefined) throw new Error('expected a list that is not empty');
    return drawn;
  };
  const world = new FakeWorld();
  const names = NAMES.slice(0, n);
  const devices = await testAppSession(world, n);
  const trace: string[] = [];
  let reloads = 0;
  let actions = 0;
  const start = world.clock.now();
  while (world.clock.now() - start < DISTURBED) {
    const op = pick([
      'split',
      'heal',
      'reload',
      'hide',
      'show',
      'drop',
      'propose',
      'return',
    ] as const);
    if (op === 'split') {
      const side = names.map(() => random() < 0.5);
      for (const [a, one] of names.entries()) {
        for (const [b, other] of names.entries()) {
          if (side[a] !== side[b]) world.network.drop(one, other);
        }
      }
      const half = (on: boolean) => names.filter((_, at) => side[at] === on).join('+');
      trace.push(`split ${half(true)} | ${half(false)}`);
    } else if (op === 'heal') {
      for (const name of names) world.network.restore(name);
      trace.push('heal');
    } else if (op === 'reload') {
      const at = Math.floor(random() * n);
      const old = devices[at];
      if (old === undefined) continue;
      reloads += 1;
      const fresh = reload(world, old, names[at] ?? '', 100 * seed + reloads);
      devices[at] = fresh;
      await fresh.logic.resumeAfterReload();
      trace.push(`reload ${names[at]}`);
    } else if (op === 'hide' || op === 'show') {
      const at = Math.floor(random() * n);
      if (op === 'hide') devices[at]?.visibility.hide();
      else devices[at]?.visibility.show();
      trace.push(`${op} ${names[at]}`);
    } else if (op === 'drop') {
      const from = pick(names);
      const to = pick(names.filter((name) => name !== from));
      const type = pick(DROPPED);
      world.network.drop(from, to, [type]);
      trace.push(`drop ${type} ${from}->${to}`);
    } else if (op === 'propose') {
      const at = Math.floor(random() * n);
      actions += 1;
      devices[at]?.logic.proposeAction({ by: names[at] ?? '', k: actions });
      trace.push(`propose ${names[at]}`);
    } else {
      const alone = linkless(world, names);
      if (alone.length === 0) continue;
      const at = pick(alone);
      const through = pick(names.flatMap((_, other) => (other === at ? [] : [other])));
      const returner = devices[at];
      const participant = devices[through];
      if (returner === undefined || participant === undefined) continue;
      await returnThrough(world, returner, participant);
      trace.push(`return ${names[at]} through ${names[through]}`);
    }
    const delay = pick([0, 250, 1000, 2000, 2500, 4000, 5000, 6000, 10_000]);
    trace.push(`pass ${delay}`);
    await world.pass(delay);
  }
  for (const name of names) world.network.restore(name);
  for (const member of devices) member.visibility.show();
  trace.push('end of the disturbances');
  await handshakesEnded(world, devices);
  for (const member of devices) {
    if (member.shown().screen !== 'session') member.logic.cancelHandshake();
  }
  await world.settle();
  for (let round = 0; round < n; round += 1) {
    const [island, ...others] = islands(world, names);
    if (island === undefined || others.length === 0) break;
    const at = pick(island);
    const through = pick(others.flat());
    const returner = devices[at];
    const participant = devices[through];
    if (returner === undefined || participant === undefined) break;
    await returnThrough(world, returner, participant);
    await handshakesEnded(world, devices);
    trace.push(`return ${names[at]} through ${names[through]}`);
  }
  await world.pass(BOUND);
  const why = disagreement(devices, names);
  return why === undefined
    ? { trace }
    : { why, trace: [...trace, ...stateOf(world, devices, names)] };
}

describe('Convergence after disturbances (L8)', () => {
  it(`K4: ${SEEDS} seeds of ${SIZES.join(', ')} devices agree within ${BOUND / 1000} s after ${DISTURBED / 1000} s of splits, reloads, hidden pages and lost messages`, async () => {
    const failures: string[] = [];
    for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed += 1) {
      for (const n of SIZES) {
        const { why, trace } = await run(seed, n);
        if (why !== undefined)
          failures.push(`seed ${seed}, ${n} devices: ${why}\n  ${trace.join('\n  ')}`);
      }
    }
    // Each failing seed is printed, the class found, the draw that led there, then what each device holds.
    for (const failure of failures) console.log(failure);
    expect(failures.map((failure) => failure.slice(0, failure.indexOf('\n')))).toEqual([]);
  }, 600_000);
});
