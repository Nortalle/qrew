import { vi } from 'vitest';
import { EntryEpoch } from '../domain/entry-epoch.ts';
import type { Epoch } from '../domain/epoch.ts';
import type { AppStep } from '../domain/app-step.ts';
import { LogPoint } from '../domain/log-point.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import { encodeMessage } from '../protocol/codec.ts';
import type { Message } from '../protocol/messages.ts';
import { PROTOCOL_VERSION } from '../protocol/constants.ts';
import { decodeUtf8 } from '../protocol/utf8.ts';
import type { FakeWorld } from './fake-world.ts';
import { fail, idOf, type Queried } from './session-queries.ts';
import type { TestDevice } from './test-device.ts';

/** An envelope that a device sent, as JSON. */
export interface Sent {
  readonly id: number;
  readonly t: string;
  readonly from: string;
  readonly to?: string;
  readonly e: number;
  readonly body: Record<string, unknown>;
}

/** The envelopes that the device's transport sends from now on, as JSON; only those of this type if one is given. */
export function sentBy(device: Pick<TestDevice, 'transport'>, type?: string): () => Sent[] {
  const sent = vi.spyOn(device.transport, 'send');
  const from = sent.mock.calls.length;
  return () =>
    sent.mock.calls
      .slice(from)
      .map(([, bytes]): Sent => JSON.parse(decodeUtf8(bytes) ?? ''))
      .filter(({ t }) => type === undefined || t === type);
}

/** The types of the sent envelopes, Heartbeats left out. */
export const typesOf = (sent: readonly Sent[]): string[] =>
  sent.flatMap(({ t }) => (t === 'Heartbeat' ? [] : [t]));

/**
 * The membership entries in the sent `Entry` envelopes, once each in the
 * order of their n, a broadcast giving one envelope per link: kind and
 * subject, with realAddress when the entry has one.
 */
export const membershipNumbered = (sent: readonly Sent[]): Record<string, unknown>[] => {
  const seen = new Set<unknown>();
  return sent.flatMap(({ t, body }) => {
    const { n, kind, subject, realAddress } = body;
    if (t !== 'Entry' || kind === 'action' || seen.has(n)) return [];
    seen.add(n);
    return [realAddress === undefined ? { kind, subject } : { kind, subject, realAddress }];
  });
};

/** The device's participant identifier, as the envelopes carry it. */
export const encodedId = (device: Pick<Queried, 'logic'>): string =>
  toBase64Url(idOf(device).bytes);

/** An entry epoch as the message protocol writes it. */
export const encodedEntryEpoch = ({
  epoch: { number },
  leader,
}: EntryEpoch): { epoch: number; leader: string } => ({
  epoch: number,
  leader: toBase64Url(leader.bytes),
});

/**
 * Above the identifiers that devices draw for their first message (up to
 * 2^30, mesh runner) and the few thousand that they count on from it, below
 * the message protocol's largest identifier, 2^31 − 1: a crafted message
 * never shares its identifier with a device's, which a relay would drop as a
 * copy.
 */
let nextId = 2 ** 31 - 2 ** 24;

/** A message identifier that no message of the tests, nor any device, used before. */
export function newId(): number {
  nextId += 1;
  return nextId;
}

/**
 * A message from another member, or from that participant identifier,
 * arrives at the device, as that member would send it in that epoch, on one of the device's links; a new message
 * identifier unless given one, which a message that reaches several devices
 * keeps, so that their relays drop the copies (message protocol, Relays).
 */
export function arrives(
  world: FakeWorld,
  device: Pick<TestDevice, 'logic' | 'transport'>,
  from: Pick<Queried, 'logic'> | ParticipantId,
  e: Epoch,
  message: Message,
  id = newId(),
): void {
  const { name } = device.transport;
  const [link] = world.network.openLinks(name);
  if (link === undefined) fail(`expected a link of ${name}'s`);
  const sender = from instanceof ParticipantId ? from : idOf(from);
  const envelope = { v: PROTOCOL_VERSION, id, from: sender, e, ...message };
  device.logic.message(link, encodeMessage(envelope));
}

/** An EpochStarted naming these members, its log as the creator left it. */
export function epochStarted(
  members: readonly Pick<Queried, 'logic'>[],
  creator: Pick<Queried, 'logic'>,
): Message {
  const { n, entryEpoch } = LogPoint.start(idOf(creator));
  return {
    t: 'EpochStarted',
    body: { members: members.map(idOf), refused: [], lastSequence: n, lastEntryEpoch: entryEpoch },
  };
}

/** The device's last entry, as a Heartbeat or an EpochAck carries it. */
export function lastBody(device: Pick<Queried, 'logic'>): {
  lastSequence: number;
  lastEntryEpoch: EntryEpoch;
} {
  const last = device.logic.replica?.session.last ?? fail('expected a replica');
  return { lastSequence: last.n, lastEntryEpoch: last.entryEpoch };
}

/**
 * The summary of a group that Dan would lead in that epoch with these
 * members, Dan among them, its log as Ana's without its last action,
 * naming its partner in `to`.
 */
export function dansSummary(
  ana: TestDevice,
  dan: TestDevice,
  e: Epoch,
  members: readonly TestDevice[],
  to?: TestDevice,
): Message {
  const base = ana.logic.replica?.session ?? fail('expected a replica');
  // Its log as Ana's, without her last action: Dan's group numbered none.
  const { lastAction: _, ...own } = base.summary(
    members.map(idOf),
    to === undefined ? undefined : idOf(to),
  );
  const history = [
    ...base.history,
    { entryEpoch: new EntryEpoch(e, idOf(dan)), from: base.last.n + 1 },
  ];
  return { t: 'GroupSummary', body: { ...own, leader: idOf(dan), epoch: e, history, left: [] } };
}

/** A LinkState naming these devices: its sender tells its links again, which a silent member's made forgotten (Relays). */
export const linksOf = (devices: readonly TestDevice[]): Message => ({
  t: 'LinkState',
  body: { links: devices.map(idOf) },
});

/** The participants that the sent messages of this type name in `to`. */
export const sentTo = (sent: readonly Sent[], type: string) =>
  sent.flatMap(({ t, to }) => (t === type && to !== undefined ? [to] : []));

/** The partner that each Heartbeat of a leader's own names in `merging`, or none; not those it relays. */
export const mergingOf = (sent: readonly Sent[]) =>
  sent.flatMap(({ t, from, body }) =>
    t === 'Heartbeat' && body['leader'] === from ? [body['merging'] ?? null] : [],
  );

/** A Heartbeat of this member as the leader of its own group in that epoch, naming a partner in `merging`. */
export const leading = (member: TestDevice, merging?: TestDevice): Message => ({
  t: 'Heartbeat',
  body: {
    leader: idOf(member),
    ...lastBody(member),
    ...(merging === undefined ? {} : { merging: idOf(merging) }),
  },
});

/** A Heartbeat of this member following that leader. */
export const following = (member: TestDevice, leader: TestDevice): Message => ({
  t: 'Heartbeat',
  body: { leader: idOf(leader), ...lastBody(member) },
});

/** A leader that no replica holds, admitted in the other group during a split: its identifier sorts first. */
export const outsider = new ParticipantId(new Uint8Array(16).fill(0x00));

/**
 * The summary of a leader that Ana's replica does not hold, admitted in the
 * other group during a split: its group the given members and itself, last,
 * under the first member's display name, its log as Ana's without her last
 * action, naming its partner in `to`.
 */
export function outsidersSummary(
  ana: TestDevice,
  leader: ParticipantId,
  e: Epoch,
  members: readonly TestDevice[],
  to: TestDevice,
): Message {
  const base = ana.logic.replica?.session ?? fail('expected a replica');
  const { lastAction: _, ...own } = base.summary(members.map(idOf), idOf(to));
  const [first] = own.members;
  if (first === undefined) fail('expected a member');
  const history = [
    ...base.history,
    { entryEpoch: new EntryEpoch(e, leader), from: base.last.n + 1 },
  ];
  const body = {
    ...own,
    members: [...own.members, { ...first, participant: leader, realAddress: false }],
    leader,
    epoch: e,
    history,
    left: [],
  };
  return { t: 'GroupSummary', body };
}

/** An app that changes nothing, for a session built outside any device. */
const unchanged: AppStep = {
  initialState: () => null,
  validate: () => true,
  apply: (state) => state,
  participantsChanged: (state) => state,
};

/**
 * The merge Snapshot of the leader of outsidersSummary, kept: Ana's session
 * led by that leader in an epoch above the one given, with that leader
 * admitted as its last member.
 */
export function outsidersSnapshot(ana: TestDevice, leader: ParticipantId, above: Epoch): Message {
  const base = ana.logic.replica?.session ?? fail('expected a replica');
  const led = base.startEpoch(leader, above).session;
  const admitted = led.admit(leader, undefined, false, unchanged);
  if (typeof admitted === 'string') fail('expected room for the leader');
  return { t: 'Snapshot', body: admitted.session };
}
