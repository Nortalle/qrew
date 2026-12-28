import { EntryEpoch } from '../domain/entry-epoch.ts';
import { describe, expect, it, vi } from 'vitest';
import { DisplayName } from '../domain/display-name.ts';
import { Epoch } from '../domain/epoch.ts';
import { ParticipantId } from '../domain/participant-id.ts';
import { toBase64Url } from '../protocol/base64url.ts';
import type { Envelope } from '../protocol/messages.ts';
import { encodeMessage } from '../protocol/codec.ts';
import {
  ELECTION_WAIT,
  HEARTBEAT_INTERVAL,
  LEAVE_GRACE,
  LINK_SILENCE,
  PROTOCOL_VERSION,
  SILENCE_TIMEOUT,
} from '../protocol/constants.ts';
import { decodeUtf8, encodeUtf8 } from '../protocol/utf8.ts';
import type { Random } from '../ports/random.ts';
import { FakeWorld } from '../testing/fake-world.ts';
import { SeededRandom } from '../testing/seeded-random.ts';
import { deviceIn, joinThrough, sessionOf, type TestDevice } from '../testing/test-device.ts';
import { MeshRunner } from './mesh-runner.ts';

const ben = new ParticipantId(new Uint8Array(16).fill(2));
const chloe = new ParticipantId(new Uint8Array(16).fill(3));
const dan = new ParticipantId(new Uint8Array(16).fill(4));
const link = { value: 1 };
const join = { t: 'JoinRequest', body: { participant: ben, realAddress: false } } as const;

const ana = new ParticipantId(new Uint8Array(16).fill(1));
const eve = new ParticipantId(new Uint8Array(16).fill(5));
const BEN = 'AgICAgICAgICAgICAgICAg';
const CHLOE = 'AwMDAwMDAwMDAwMDAwMDAw';
const DAN = 'BAQEBAQEBAQEBAQEBAQEBA';

/** A mesh runner on a fake transport, for this participant, which records what it receives. */
function meshOf(self: ParticipantId | null = ben, random?: Random) {
  const world = new FakeWorld();
  const { transport, ports } = world.device('Ben', 1);
  const received: Envelope[] = [];
  const routes: ParticipantId[] = [];
  const silent: ParticipantId[] = [];
  const refusals: [number, number][] = [];
  const mesh = new MeshRunner(transport, world.clock, random ?? ports.random, {
    self: () => self ?? undefined,
    epoch: () => Epoch.FIRST,
    seniority: () => [ana, ben, chloe, dan],
    received: (_, envelope) => received.push(envelope),
    routeChanged: (member) => routes.push(member),
    heartbeat: () => undefined,
    silent: (member) => silent.push(member),
    refusalSent: (on, max) => refusals.push([on.value, max]),
  });
  return {
    world,
    mesh,
    received,
    routes,
    silent,
    refusals,
    sent: vi.spyOn(transport, 'send'),
  };
}
const bensMesh = meshOf;

/** A Random port that draws 1 as the first message identifier. */
const fromOne: Random = { bytes: (count) => new Uint8Array(count) };

/** The link, the type, the identifier, the receiver and the body of each message sent. */
const sentJson = (sent: ReturnType<typeof bensMesh>['sent']) =>
  sent.mock.calls.map(([to, bytes]) => {
    const { t, id, to: receiver, body } = JSON.parse(String.fromCharCode(...bytes));
    return { link: to.value, t, id, to: receiver, body };
  });

/** A message from one participant, as it arrives on a link. */
const arriving = (from: ParticipantId, to?: ParticipantId) =>
  encodeMessage({
    v: PROTOCOL_VERSION,
    id: 9,
    from,
    ...(to === undefined ? {} : { to }),
    e: Epoch.FIRST,
    t: 'JoinRequest',
    body: { participant: from, realAddress: false },
  });

const linkState = (from: ParticipantId, links: readonly ParticipantId[], id = 3) =>
  encodeMessage({ v: PROTOCOL_VERSION, id, from, e: Epoch.FIRST, t: 'LinkState', body: { links } });

/** The participant-joined entry of Dan, as Ben would send it if he led. */
function bensEntry() {
  const displayName = DisplayName.of('Dan');
  if (displayName === undefined) throw new Error('expected a display name');
  const body = {
    n: 2,
    entryEpoch: new EntryEpoch(Epoch.FIRST, ana),
    previous: new EntryEpoch(Epoch.FIRST, ana),
    kind: 'participantJoined',
    subject: dan,
    displayName,
    realAddress: false,
  } as const;
  return encodeMessage({ v: PROTOCOL_VERSION, id: 4, from: ben, e: Epoch.FIRST, t: 'Entry', body });
}

/** A mesh runner of Ana's, with an open link to each of these peers, numbered from 1. */
function anasMeshWith(...peers: ParticipantId[]) {
  const runner = meshOf(ana);
  peers.forEach((peer, at) => {
    runner.mesh.linkOpen({ value: at + 1 });
    runner.mesh.identify({ value: at + 1 }, peer);
  });
  runner.sent.mockClear();
  return runner;
}

/** A Back from Dan, as it arrives on a link. */
const backOf = (id: number) =>
  encodeMessage({ v: PROTOCOL_VERSION, id, from: dan, e: Epoch.FIRST, t: 'Back', body: {} });

/** An Away from a participant, as it arrives on a link. */
const awayOf = (from: ParticipantId, id: number) =>
  encodeMessage({ v: PROTOCOL_VERSION, id, from, e: Epoch.FIRST, t: 'Away', body: {} });

/** A Heartbeat of Ben's naming Ana, from a hidden page when away is true, as it arrives on a link. */
const bensHeartbeat = (id: number, away: boolean) =>
  encodeMessage({
    v: PROTOCOL_VERSION,
    id,
    from: ben,
    e: Epoch.FIRST,
    t: 'Heartbeat',
    body: {
      leader: ana,
      lastSequence: 1,
      lastEntryEpoch: new EntryEpoch(Epoch.FIRST, ana),
      ...(away ? { away: true } : {}),
    },
  });

describe('MeshRunner', () => {
  it('numbers the messages it sends, one more for each, from the first identifier drawn', () => {
    const { mesh, sent } = bensMesh(ben, fromOne);
    mesh.send(link, join);
    mesh.send(link, join);
    expect(sentJson(sent).map(({ id }) => id)).toEqual([1, 2]);
  });

  it('sends nothing before this device has a participant identifier', () => {
    const { mesh, sent } = bensMesh(null);
    mesh.send(link, join);
    mesh.broadcast(join);
    expect(sent).not.toHaveBeenCalled();
  });

  it('broadcasts one message, under one identifier, to each known peer but the one left out', () => {
    const { mesh, sent } = bensMesh(ben, fromOne);
    for (const value of [1, 2, 3, 4]) mesh.linkOpen({ value });
    mesh.identify({ value: 1 }, chloe);
    mesh.identify({ value: 2 }, dan);
    mesh.identify({ value: 3 }, ben);
    sent.mockClear();
    mesh.broadcast(join, ben);
    expect(sentJson(sent).map(({ link: to, id }) => [to, id])).toEqual([
      [1, 4],
      [2, 4],
    ]);
    expect(mesh.peerOf({ value: 2 })?.compare(dan)).toBe(0);
    expect(mesh.peerOf({ value: 4 })).toBeUndefined();
  });

  it('names the receiver of a message sent to one participant', () => {
    const { mesh, sent } = bensMesh();
    mesh.send(link, join, dan);
    expect(sentJson(sent)[0]?.to).toBe('BAQEBAQEBAQEBAQEBAQEBA');
  });

  it('knows no peer on a link that is not open', () => {
    const { mesh } = bensMesh();
    mesh.identify(link, chloe);
    expect(mesh.peerOf(link)).toBeUndefined();
  });

  it('tells its links to every known peer once the peer of a link is known (LinkState)', () => {
    const { mesh, sent } = bensMesh();
    mesh.linkOpen({ value: 1 });
    mesh.identify({ value: 1 }, chloe);
    mesh.linkOpen({ value: 2 });
    mesh.identify({ value: 2 }, dan);
    expect(sentJson(sent).map(({ link: on, t, body }) => [on, t, body])).toEqual([
      [1, 'LinkState', { links: [CHLOE] }],
      [1, 'LinkState', { links: [CHLOE, DAN] }],
      [2, 'LinkState', { links: [CHLOE, DAN] }],
    ]);
  });

  it("learns the peer of a QR handshake's link from the LinkState that names this device", () => {
    const { mesh, received, sent } = bensMesh();
    mesh.linkOpen({ value: 1 });
    mesh.message({ value: 1 }, linkState(dan, [ana]));
    expect(mesh.peerOf({ value: 1 })).toBeUndefined();
    mesh.message({ value: 1 }, linkState(chloe, [ana, ben]));
    expect(mesh.peerOf({ value: 1 })?.compare(chloe)).toBe(0);
    expect(sentJson(sent).map(({ t, body }) => [t, body])).toEqual([
      ['LinkState', { links: [CHLOE] }],
    ]);
    expect(received.map(({ t }) => t)).toEqual(['LinkState', 'LinkState']);
  });

  it('routes a message to a participant without a link through the relay whose LinkState names it', () => {
    const { mesh, sent } = bensMesh();
    mesh.linkOpen({ value: 1 });
    mesh.identify({ value: 1 }, chloe);
    mesh.message({ value: 1 }, linkState(chloe, [ana, ben, dan]));
    expect([mesh.linkedWith(chloe), mesh.linkedWith(dan)]).toEqual([true, false]);
    expect([mesh.reaches(dan), mesh.reaches(eve)]).toEqual([true, false]);
    sent.mockClear();
    mesh.sendTo(dan, join);
    mesh.sendTo(eve, join);
    expect(sentJson(sent).map(({ link: on, to }) => [on, to])).toEqual([[1, DAN]]);
  });

  it('relays unchanged a message that names another participant, and keeps it from the session logic', () => {
    const { mesh, received, sent } = meshOf(chloe);
    mesh.linkOpen({ value: 1 });
    mesh.identify({ value: 1 }, ben);
    mesh.linkOpen({ value: 2 });
    mesh.identify({ value: 2 }, dan);
    sent.mockClear();
    mesh.message({ value: 1 }, arriving(ben, dan));
    mesh.message({ value: 2 }, arriving(dan, chloe));
    expect(sentJson(sent)).toEqual([
      { link: 2, t: 'JoinRequest', id: 9, to: DAN, body: { participant: BEN, realAddress: false } },
    ]);
    expect(received.map(({ from }) => from.compare(dan))).toEqual([0]);
  });

  it('routes nothing before this device has a participant identifier', () => {
    const { mesh, received, sent } = meshOf(null);
    mesh.linkOpen({ value: 1 });
    mesh.message({ value: 1 }, arriving(ben, dan));
    mesh.sendTo(dan, join);
    expect([sent.mock.calls.length, received.length, mesh.reaches(dan)]).toEqual([0, 0, false]);
  });

  it.each([
    ['a LinkState', () => linkState(ben, [ana, dan])],
    ['an Entry', bensEntry],
  ])(
    'SC-09: relays %s, a message to everyone, unchanged, to each participant that has no direct link with its sender',
    (_, message) => {
      const { mesh, received, sent } = anasMeshWith(ben, chloe, dan);
      // Ben told his links to Dan and to Ana; Chloe has none with him.
      mesh.message({ value: 1 }, linkState(ben, [ana, dan], 1));
      sent.mockClear();
      const bytes = message();
      mesh.message({ value: 1 }, bytes);
      expect(sent.mock.calls).toEqual([[{ value: 2 }, bytes]]);
      expect(received).toHaveLength(2);
    },
  );

  it('SC-28: relays a `GroupSummary` on to everyone it reaches, as message protocol, Relays, lists it, so that a member with no direct link to its leader gets both summaries', () => {
    const { mesh, received, sent } = anasMeshWith(ben, chloe, dan);
    mesh.message({ value: 1 }, linkState(ben, [ana, dan], 1));
    sent.mockClear();
    const displayName = DisplayName.of('Ben');
    if (displayName === undefined) throw new Error('expected a display name');
    const group = {
      members: [{ participant: ben, displayName, realAddress: false }],
      epoch: Epoch.FIRST,
      leader: ben,
      lastSequence: 1,
      history: [],
      left: [],
    };
    const bytes = encodeMessage({
      v: PROTOCOL_VERSION,
      id: 5,
      from: ben,
      e: Epoch.FIRST,
      t: 'GroupSummary',
      body: group,
    });
    mesh.message({ value: 1 }, bytes);
    expect(sent.mock.calls).toEqual([[{ value: 2 }, bytes]]);
    expect(received).toHaveLength(2);
  });

  it('SC-09: relays a message to everyone to each participant when its sender has told no links yet', () => {
    const { mesh, sent } = anasMeshWith(ben, chloe, dan);
    mesh.message({ value: 1 }, bensEntry());
    expect(sent.mock.calls.map(([on]) => on.value)).toEqual([2, 3]);
  });

  it("SC-09: relays no newcomer's JoinRequest, which goes to its QR handshake participant only", () => {
    const { mesh, received, sent } = anasMeshWith(ben);
    mesh.linkOpen({ value: 2 });
    mesh.message({ value: 2 }, arriving(chloe));
    expect(sent).not.toHaveBeenCalled();
    expect(received.map(({ t }) => t)).toEqual(['JoinRequest']);
  });

  it('SC-09: drops a copy of a message it saw before, from the same sender with the same identifier', () => {
    const { mesh, received, sent } = anasMeshWith(ben, chloe);
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben], 5));
    mesh.message({ value: 1 }, linkState(chloe, [ana, ben], 5));
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 5));
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben], 6));
    expect(received.map(({ from, id }) => [from.bytes[0], id])).toEqual([
      [3, 5],
      [2, 5],
      [3, 6],
    ]);
    expect(sent).not.toHaveBeenCalled();
  });

  it("SC-09: keeps each sender's last 256 identifiers against copies", () => {
    const { mesh, received } = anasMeshWith(ben);
    for (let id = 1; id <= 257; id += 1) mesh.message({ value: 1 }, linkState(ben, [ana], id));
    mesh.message({ value: 1 }, linkState(ben, [ana], 2));
    mesh.message({ value: 1 }, linkState(ben, [ana], 1));
    expect(received).toHaveLength(258);
    expect(received.at(-1)?.id).toBe(1);
  });

  it('SC-09: tells its links again when asked, as when a forwarded link did not open', () => {
    const { mesh, sent } = anasMeshWith(ben, chloe);
    mesh.tellLinks();
    expect(sentJson(sent).map(({ link: on, t, body }) => [on, t, body])).toEqual([
      [1, 'LinkState', { links: [BEN, CHLOE] }],
      [2, 'LinkState', { links: [BEN, CHLOE] }],
    ]);
  });

  it('SC-09: forgets a link that closes and tells its links, without it', () => {
    const { mesh, sent } = anasMeshWith(ben, chloe);
    mesh.linkOpen({ value: 3 });
    mesh.linkClosed({ value: 3 });
    mesh.linkClosed({ value: 4 });
    expect(sent).not.toHaveBeenCalled();
    mesh.linkClosed({ value: 2 });
    expect([mesh.linkedWith(ben), mesh.linkedWith(chloe)]).toEqual([true, false]);
    expect(sentJson(sent).map(({ link: on, t, body }) => [on, t, body])).toEqual([
      [1, 'LinkState', { links: [BEN] }],
    ]);
  });

  it('DR-03: tells its host each member whose route changes or appears, as its links and the LinkStates change', () => {
    const { mesh, routes } = meshOf(ana);
    const told = () => routes.splice(0).map((member) => member.bytes[0]);
    // A link whose peer is not known yet changes no route; once known, the route to its peer appears.
    mesh.linkOpen({ value: 1 });
    expect(told()).toEqual([]);
    mesh.identify({ value: 1 }, ben);
    expect(told()).toEqual([2]);
    // Ben's LinkState gives a route to Chloe through him; the same again changes nothing.
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 3));
    expect(told()).toEqual([3]);
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 4));
    expect(told()).toEqual([]);
    // A link with Chloe makes her route direct; once it closes, it goes through Ben again.
    mesh.linkOpen({ value: 2 });
    mesh.identify({ value: 2 }, chloe);
    expect(told()).toEqual([3]);
    mesh.linkClosed({ value: 2 });
    expect(told()).toEqual([3]);
    // Ben's link closes: no route is left to Ben, nor to Chloe.
    mesh.linkClosed({ value: 1 });
    expect(told()).toEqual([2, 3]);
  });

  it('SC-27: a link to a member not away on which nothing arrived for `LINK_SILENCE` is left out of `LinkState` and of the routes, stays open and still carries messages to everyone; a message on it tells it again; a link to a member away stays told', async () => {
    const { world, mesh, sent, routes } = anasMeshWith(ben, chloe, dan);
    const told = () =>
      sent.mock.calls.flatMap(([on, bytes]) => {
        const { t, from, body } = JSON.parse(String.fromCharCode(...bytes));
        return t === 'LinkState' && from === toBase64Url(ana.bytes) ? [[on.value, body.links]] : [];
      });
    // Chloe tells her link with Ben; Dan's page is hidden. Then only Chloe's link carries messages.
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben, dan], 3));
    mesh.message({ value: 3 }, awayOf(dan, 4));
    await world.pass(HEARTBEAT_INTERVAL);
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben, dan], 5));
    await world.pass(LINK_SILENCE - HEARTBEAT_INTERVAL - 1);
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben, dan], 6));
    expect(told()).toEqual([]);
    routes.splice(0);
    // Nothing arrived on Ben's link for LINK_SILENCE: it is left out, Dan's, away, stays told.
    await world.pass(1);
    const quiet = [1, 2, 3].map((on) => [on, [CHLOE, DAN]]);
    expect(told()).toEqual(quiet);
    expect(routes.map((member) => member.bytes[0])).toEqual([2]);
    // It stays open: a message to everyone still goes on it; one to Ben goes through Chloe.
    sent.mockClear();
    mesh.broadcast({ t: 'Away', body: {} });
    mesh.sendTo(ben, join);
    expect(sentJson(sent).map(({ link: on, t }) => [on, t])).toEqual([
      [1, 'Away'],
      [2, 'Away'],
      [3, 'Away'],
      [2, 'JoinRequest'],
    ]);
    expect([mesh.linkedWith(ben), mesh.reaches(ben)]).toEqual([true, true]);
    // A message on it tells it again, and Ben's route is direct again.
    sent.mockClear();
    routes.splice(0);
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 8));
    expect(told()).toEqual([1, 2, 3].map((on) => [on, [BEN, CHLOE, DAN]]));
    expect(routes.map((member) => member.bytes[0])).toEqual([2]);
    // Dan comes back from away: its link is quiet only LINK_SILENCE after his Back, with nothing since.
    sent.mockClear();
    mesh.message({ value: 2 }, backOf(9));
    await world.pass(LINK_SILENCE - 1);
    expect(told()).toEqual([]);
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 10));
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben, dan], 11));
    await world.pass(1);
    expect(told()).toEqual([1, 2, 3].map((on) => [on, [BEN, CHLOE]]));
  });

  it('SC-27: a quiet link that carries messages again is a link change, as a new link: the end on which it was quiet sends its `LinkState` again, its peer, whose `LinkState` names it again, sends its own again, the routes over it change (`routeChanged`), and a `LinkState` that changes nothing sends none', async () => {
    const { world, mesh, sent, routes } = anasMeshWith(ben, chloe);
    const told = () =>
      sent.mock.calls.flatMap(([on, bytes]) => {
        const { t, from, body } = JSON.parse(String.fromCharCode(...bytes));
        return t === 'LinkState' && from === toBase64Url(ana.bytes) ? [[on.value, body.links]] : [];
      });
    // Ben tells his links with Ana and Chloe; then only Ben's link carries messages, Chloe's goes quiet.
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 3));
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben], 3));
    await world.pass(HEARTBEAT_INTERVAL);
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 4));
    await world.pass(LINK_SILENCE - HEARTBEAT_INTERVAL);
    expect(told()).toEqual([1, 2].map((on) => [on, [BEN]]));
    // The end on which it was quiet: a message on it tells it again, and Chloe's route is direct again.
    sent.mockClear();
    routes.splice(0);
    mesh.message({ value: 2 }, linkState(chloe, [ana, ben], 5));
    expect(told()).toEqual([1, 2].map((on) => [on, [BEN, CHLOE]]));
    expect(routes.map((member) => member.bytes[0])).toEqual([3]);
    // The other end: Ben, who had left Ana's link out, names it again on it; Ana tells her links again.
    mesh.message({ value: 1 }, linkState(ben, [chloe], 6));
    sent.mockClear();
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 7));
    expect(told()).toEqual([1, 2].map((on) => [on, [BEN, CHLOE]]));
    // A LinkState that names Ana as the one before did sends none, nor one relayed from elsewhere.
    sent.mockClear();
    mesh.message({ value: 1 }, linkState(ben, [ana, chloe], 8));
    mesh.message({ value: 2 }, linkState(dan, [chloe], 3));
    mesh.message({ value: 2 }, linkState(dan, [ana, chloe], 4));
    expect(told()).toEqual([]);
  });

  it('SC-28: a member silent for `SILENCE_TIMEOUT` has the links it told forgotten, as if its `LinkState` listed none: its next message to everyone is passed on to each participant that this device has a link with, and no route goes through it, until its next `LinkState` tells its links again', async () => {
    // Ana has links with Ben and Chloe; Dan tells, through Ben, its links with both.
    const { world, mesh, sent, silent } = anasMeshWith(ben, chloe);
    const relayed = () =>
      sentJson(sent)
        .filter(({ t }) => t === 'Back')
        .map(({ link: on }) => on);
    mesh.message({ value: 1 }, linkState(dan, [ben, chloe], 3));
    mesh.message({ value: 1 }, backOf(4));
    expect(relayed()).toEqual([]);
    await world.pass(SILENCE_TIMEOUT);
    expect(silent.map((member) => member.bytes[0])).toContain(4);
    sent.mockClear();
    // Dan is silent: his next message goes on to Ben and Chloe, whose copies drop it.
    mesh.message({ value: 1 }, backOf(5));
    expect(relayed()).toEqual([1, 2]);
    // Its next LinkState tells its links again: Chloe, linked with Dan, gets nothing more from Ana.
    mesh.message({ value: 1 }, linkState(dan, [ben, chloe], 6));
    sent.mockClear();
    mesh.message({ value: 1 }, backOf(7));
    expect(relayed()).toEqual([]);

    // Ana's only link is with Ben: her route to Chloe goes through Ben, then Dan, until Dan is silent.
    const other = anasMeshWith(ben);
    other.mesh.message({ value: 1 }, linkState(ben, [ana, dan], 3));
    other.mesh.message({ value: 1 }, linkState(dan, [ben, chloe], 3));
    expect(other.mesh.reaches(chloe)).toBe(true);
    await other.world.pass(SILENCE_TIMEOUT - HEARTBEAT_INTERVAL);
    other.mesh.message({ value: 1 }, linkState(ben, [ana, dan], 4));
    other.routes.splice(0);
    await other.world.pass(HEARTBEAT_INTERVAL);
    expect(other.silent.map((member) => member.bytes[0])).toEqual([4]);
    expect([other.mesh.reaches(chloe), other.mesh.reaches(dan)]).toEqual([false, true]);
    expect(other.routes.map((member) => member.bytes[0])).toEqual([3]);
    other.mesh.message({ value: 1 }, linkState(dan, [ben, chloe], 4));
    expect(other.mesh.reaches(chloe)).toBe(true);
  });

  it('DR-07: a member away from which nothing arrives for `SILENCE_TIMEOUT` is silent only once no route reaches it', async () => {
    const { world, mesh, silent } = anasMeshWith(ben, chloe);
    const told = () => silent.splice(0).map((member) => member.bytes[0]);
    const away = encodeMessage({
      v: PROTOCOL_VERSION,
      id: 5,
      from: ben,
      e: Epoch.FIRST,
      t: 'Away',
      body: {},
    });
    mesh.message({ value: 1 }, away);
    // Nothing more arrives: Chloe and Dan, never heard, count from the first heartbeat.
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(told()).toEqual([3, 4]);
    await world.pass(SILENCE_TIMEOUT * 2);
    expect(told()).toEqual([]);
    expect([mesh.isHeard(ben), mesh.isAway(ben), mesh.isHeard(chloe), mesh.isHeard(ana)]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    // No route reaches Ben once his link closes: he is silent within a heartbeat interval.
    mesh.linkClosed({ value: 1 });
    await world.pass(HEARTBEAT_INTERVAL);
    expect(told()).toEqual([2]);
    expect(mesh.isHeard(ben)).toBe(false);
  });

  it('DR-07: a `Heartbeat` from a visible page ends the mark away that a lost `Back` left; one from a hidden page, which says so, leaves a mark as it is and makes none (P-ELECT-08)', async () => {
    const { world, mesh, received } = anasMeshWith(ben, chloe);
    // Ben's Away never arrived: his Heartbeats from a hidden page do not mark him away.
    mesh.message({ value: 1 }, bensHeartbeat(5, true));
    expect([mesh.isAway(ben), received.map(({ t }) => t)]).toEqual([false, ['Heartbeat']]);
    // His Away arrives: his Heartbeats from the hidden page leave him away.
    mesh.message({ value: 1 }, awayOf(ben, 6));
    mesh.message({ value: 1 }, bensHeartbeat(7, true));
    expect(mesh.isAway(ben)).toBe(true);
    // His Back is lost: his first Heartbeat from the visible page marks him present.
    await world.pass(LINK_SILENCE * 2);
    mesh.message({ value: 1 }, bensHeartbeat(8, false));
    expect(mesh.isAway(ben)).toBe(false);
  });

  it('Protocol: Transport and encoding: drops and counts a message that fails validation, and gives the others', () => {
    const { mesh, received } = bensMesh();
    mesh.message(link, encodeUtf8(`{"v":${PROTOCOL_VERSION}}`));
    expect(mesh.droppedMessages).toBe(1);
    const head = {
      v: PROTOCOL_VERSION,
      t: 'JoinRequest',
      id: 1,
      from: 'AgICAgICAgICAgICAgICAg',
      e: 1,
    };
    mesh.message(
      link,
      encodeUtf8(JSON.stringify({ ...head, body: { participant: head.from, realAddress: false } })),
    );
    expect(received.map(({ t }) => t)).toEqual(['JoinRequest']);
    expect(mesh.droppedMessages).toBe(1);
  });
});

/** The sender, identifier and type of each message that the device's transport sends from now on. */
function sentFrom(device: TestDevice) {
  const sent = vi.spyOn(device.transport, 'send');
  const from = sent.mock.calls.length;
  return (): { readonly from: string; readonly id: number; readonly t: string }[] =>
    sent.mock.calls.slice(from).map(([, bytes]) => JSON.parse(decodeUtf8(bytes) ?? ''));
}

/** The identifiers of the messages that the device sent as its own, relays left out. */
const ownIds = (device: TestDevice, sent: ReturnType<ReturnType<typeof sentFrom>>) => {
  const self = device.logic.replica?.self;
  if (self === undefined) throw new Error('expected a member');
  return sent.flatMap(({ from, id }) => (from === toBase64Url(self.bytes) ? [id] : []));
};

const leaderOf = (device: TestDevice) => device.logic.replica?.session.leader;

/** A JoinRefused from Ana to Eve, as it arrives on a link. */
const refusalTo = (reason: 'full' | 'busy') =>
  encodeMessage({
    v: PROTOCOL_VERSION,
    id: 11,
    from: ana,
    to: eve,
    e: Epoch.FIRST,
    t: 'JoinRefused',
    body: reason === 'full' ? { reason, max: 8 } : { reason },
  });

describe('SC-12: MeshRunner, a JoinRefused full that leaves on a link', () => {
  it('tells refusalSent of one it sends, with its link and the maximum', () => {
    const { mesh, refusals } = bensMesh();
    mesh.send({ value: 3 }, { t: 'JoinRefused', body: { reason: 'full', max: 2 } }, eve);
    expect(refusals).toEqual([[3, 2]]);
  });

  it('tells refusalSent of one it forwards on the link to the newcomer', () => {
    const { mesh, refusals, sent } = bensMesh();
    mesh.linkOpen({ value: 1 });
    mesh.identify({ value: 1 }, ana);
    mesh.linkOpen({ value: 2 });
    mesh.identify({ value: 2 }, eve);
    sent.mockClear();
    mesh.message({ value: 1 }, refusalTo('full'));
    expect(sentJson(sent).map(({ link: on, t }) => [on, t])).toEqual([[2, 'JoinRefused']]);
    expect(refusals).toEqual([[2, 8]]);
  });

  it('tells nothing of a forward with no route, nor of busy', () => {
    const { mesh, refusals } = bensMesh();
    mesh.linkOpen({ value: 1 });
    mesh.identify({ value: 1 }, ana);
    mesh.message({ value: 1 }, refusalTo('full'));
    mesh.linkOpen({ value: 2 });
    mesh.identify({ value: 2 }, eve);
    mesh.message({ value: 1 }, refusalTo('busy'));
    mesh.send({ value: 2 }, { t: 'JoinRefused', body: { reason: 'busy' } }, eve);
    expect(refusals).toEqual([]);
  });
});

describe('MeshRunner, a device that leaves', () => {
  it('SC-29: forgets the members of a session LEAVE_GRACE after leaving it, so that a device that joins it again holds no member away whose Back it missed', async () => {
    const world = new FakeWorld();
    const [anaPhone, benPhone, chloePhone] = ['Ana', 'Ben', 'Chloe'].map((name, at) =>
      deviceIn(world, name, at + 1),
    );
    if (anaPhone === undefined || benPhone === undefined || chloePhone === undefined) {
      throw new Error('expected three devices');
    }
    await sessionOf(anaPhone, 'Ana');
    await joinThrough(anaPhone, benPhone, 'Ben');
    const before = sentFrom(benPhone);
    await joinThrough(anaPhone, chloePhone, 'Chloe');
    // Chloe's page is hidden: Ben marks her away, then leaves.
    chloePhone.visibility.hide();
    await world.settle();
    const lastId = Math.max(...ownIds(benPhone, before()));
    benPhone.logic.leave();
    await world.pass(LEAVE_GRACE);
    expect(world.network.openLinks('Ben')).toEqual([]);
    // Back on her page, Chloe sends Back, which Ben misses; then he joins again.
    chloePhone.visibility.show();
    await world.settle();
    const after = sentFrom(benPhone);
    await joinThrough(anaPhone, benPhone, 'Ben');
    // His own messages go on numbered after his last one before (nextId stays).
    expect(Math.min(...ownIds(benPhone, after()))).toBeGreaterThan(lastId);

    // Ana goes silent: Ben ranks Chloe, not away, first, and follows her.
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    const self = chloePhone.logic.replica?.self;
    expect(self).toBeDefined();
    expect([leaderOf(chloePhone), leaderOf(benPhone)]).toEqual([self, self]);
    // Ben starts no epoch of his own; he may relay Chloe's across a quiet link (Relays).
    const own = ownIds(
      benPhone,
      after().filter(({ t }) => t === 'EpochStarted'),
    );
    expect(own).toEqual([]);
  });

  it('SC-29: closes the links of the session it left at once when it joins another within LEAVE_GRACE, and keeps the new links after it', async () => {
    const world = new FakeWorld();
    const [anaPhone, benPhone, chloePhone] = ['Ana', 'Ben', 'Chloe'].map((name, at) =>
      deviceIn(world, name, at + 1),
    );
    if (anaPhone === undefined || benPhone === undefined || chloePhone === undefined) {
      throw new Error('expected three devices');
    }
    await sessionOf(anaPhone, 'Ana');
    await joinThrough(anaPhone, benPhone, 'Ben');
    await sessionOf(chloePhone, 'Chloe');
    benPhone.logic.leave();
    // Within LEAVE_GRACE, Ben joins Chloe's session: his link to Ana closes then.
    await joinThrough(chloePhone, benPhone, 'Ben');
    expect(world.network.openLinks('Ana')).toEqual([]);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    // His Leave reached Ana before: her session shows him left.
    expect(anaPhone.logic.replica?.session.members).toHaveLength(1);

    await world.pass(LEAVE_GRACE);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    const last = chloePhone.logic.replica?.session.last.n ?? 0;
    benPhone.logic.proposeAction('after the grace');
    await world.settle();
    expect(chloePhone.logic.replica?.session.last.n).toBe(last + 1);
    expect(benPhone.logic.replica?.session.last.n).toBe(last + 1);
  });

  it('SC-29: closes the links of the session it left at once when it creates another within LEAVE_GRACE', async () => {
    const world = new FakeWorld();
    const [anaPhone, benPhone, chloePhone] = ['Ana', 'Ben', 'Chloe'].map((name, at) =>
      deviceIn(world, name, at + 1),
    );
    if (anaPhone === undefined || benPhone === undefined || chloePhone === undefined) {
      throw new Error('expected three devices');
    }
    await sessionOf(anaPhone, 'Ana');
    await joinThrough(anaPhone, benPhone, 'Ben');
    benPhone.logic.leave();
    await sessionOf(benPhone, 'Ben');
    expect(world.network.openLinks('Ben')).toEqual([]);
    // His Leave reached Ana before: her session shows him left.
    expect(anaPhone.logic.replica?.session.members).toHaveLength(1);
    await joinThrough(benPhone, chloePhone, 'Chloe');
    await world.pass(LEAVE_GRACE);
    expect(world.network.openLinks('Ben')).toHaveLength(1);
    expect(chloePhone.logic.replica?.session.members).toHaveLength(2);
  });
});

/** The identifier of the first message that a runner made with this Random port sends. */
function firstId(random: Random): number {
  const { mesh, sent } = meshOf(ben, random);
  mesh.send(link, join);
  const [first] = sentJson(sent);
  if (first === undefined) throw new Error('expected a message');
  return first.id;
}

/** A Random port that gives these bytes, again and again. */
const giving = (byte: number): Random => ({ bytes: (count) => new Uint8Array(count).fill(byte) });

describe('MeshRunner, the first message identifier', () => {
  it('SC-25: the first message identifier comes from the Random port, from 1 to 2^30, and two seeds start apart', () => {
    expect(firstId(giving(0))).toBe(1);
    expect(firstId(giving(255))).toBe(2 ** 30);
    const [one, two] = [1, 2].map((seed) => firstId(new SeededRandom(seed)));
    for (const id of [one, two]) {
      expect(id).toBeGreaterThanOrEqual(1);
      expect(id).toBeLessThanOrEqual(2 ** 30);
    }
    expect(one).not.toBe(two);
    const { mesh, sent } = meshOf(ben, new SeededRandom(1));
    mesh.send(link, join);
    mesh.send(link, join);
    expect(sentJson(sent).map(({ id }) => id)).toEqual([one, (one ?? 0) + 1]);
  });
});
