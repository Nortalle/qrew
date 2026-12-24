import { describe, expect, it } from 'vitest';
import type { Storage } from '../ports/storage.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { FakeWorld, TEST_OFFER_PREFIX } from '../testing/fake-world.ts';
import { SessionLogic } from './session-logic.ts';
import { ELECTION_WAIT, HEARTBEAT_INTERVAL, SILENCE_TIMEOUT } from '../protocol/constants.ts';
import {
  listApp as app,
  codeOf,
  deviceIn,
  testDevice as device,
  joinThrough,
  reloadIn,
  sessionOf,
  type TestDevice,
} from '../testing/test-device.ts';

describe('SessionLogic, creating a session', () => {
  it('shows the home screen first', () => {
    expect(device().shown()).toEqual({
      screen: 'shell',
      participants: [],
      paused: false,
      disconnected: false,
      feedback: true,
      messages: [],
    });
  });

  it('I-03: asks the creator for a display name once an app is chosen', () => {
    const { logic, shown } = device();
    logic.createSession('list');
    expect(shown()?.screen).toBe('displayName');
    expect(logic.replica).toBeUndefined();
  });

  it('ignores an app that is not registered', () => {
    const { logic, shown } = device();
    logic.createSession('chess');
    expect(shown()?.screen).toBe('shell');
  });

  it('creates the session under the display name, with the app started', async () => {
    const { logic, shown, settle } = device();
    logic.createSession('list');
    logic.setDisplayName('  Ana ');
    await settle();
    expect(shown()).toMatchObject({
      screen: 'session',
      appId: 'list',
      appState: { names: ['Ana'] },
      participants: [{ displayName: 'Ana', connected: true, isLocal: true }],
    });
    expect(shown()?.participants[0]?.id).toMatch(/^[\w-]{22}$/);
  });

  it('I-03: gives a creator who chose no name a default one', async () => {
    const { logic, shown, settle } = device();
    logic.createSession('list');
    logic.setDisplayName('');
    await settle();
    expect(shown()?.participants[0]?.displayName).toBe('Participant 1');
  });

  it('goes back to the home screen when the creator cancels', async () => {
    const { logic, shown, settle } = device();
    logic.createSession('list');
    logic.cancelHandshake();
    expect(shown()?.screen).toBe('shell');
    logic.setDisplayName('Ana');
    await settle();
    expect(logic.replica).toBeUndefined();
  });

  it('DR-02: creates no session when the creator cancels before its throwaway offer is read', async () => {
    const { logic, shown, settle } = device();
    logic.createSession('list');
    logic.setDisplayName('Ana');
    logic.cancelHandshake();
    await settle();
    expect(logic.replica).toBeUndefined();
    expect(shown()?.screen).toBe('shell');
  });

  it('creates one session when the creator confirms its display name twice', async () => {
    const { logic, shown, settle } = device();
    logic.createSession('list');
    logic.setDisplayName('Ana');
    logic.setDisplayName('Ana');
    await settle();
    expect(shown()?.participants).toHaveLength(1);
  });

  it('stops telling a listener that unsubscribed', () => {
    const logic = new SessionLogic(
      new FakeWorld().device('Ana', 7).ports,
      [app],
      TEST_OFFER_PREFIX,
    );
    const screens: string[] = [];
    const unsubscribe = logic.subscribe({ changed: (state) => screens.push(state.screen) });
    unsubscribe();
    logic.createSession('list');
    expect(screens).toEqual(['shell']);
  });
});

describe('SessionLogic, the language', () => {
  it('SC-32: gives no language until one is chosen, so that the browser is followed', async () => {
    const { logic, shown } = device();
    await logic.resumeAfterReload();
    expect(shown()).toEqual({
      screen: 'shell',
      disconnected: false,
      participants: [],
      paused: false,
      feedback: true,
      messages: [],
    });
  });

  it('SC-33: the chosen language saved, and given again by the Session API after a reload', async () => {
    const storage = new MemoryStorage();
    const before = device(storage);
    before.logic.setLanguage('fr');
    expect(before.shown()).toMatchObject({ screen: 'shell', language: 'fr' });
    expect(await storage.load()).toEqual({ language: 'fr', feedback: true });

    const after = device(storage);
    await after.logic.resumeAfterReload();
    expect(after.shown()?.language).toBe('fr');
  });

  it('SC-33: keeps the language on every screen, and the session in the record', async () => {
    const storage = new MemoryStorage();
    const { logic, shown, settle } = device(storage);
    logic.setLanguage('fr');
    logic.createSession('list');
    expect(shown()?.language).toBe('fr');
    logic.setDisplayName('Ana');
    await settle();
    expect(shown()).toMatchObject({ screen: 'session', language: 'fr' });
    logic.setLanguage('en');
    const record = await storage.load();
    expect(record).toMatchObject({ language: 'en', feedback: true });
    expect(record?.session).toBeDefined();
  });

  it('SC-33: keeps a saved session in the record when the language changes after a reload', async () => {
    const storage = new MemoryStorage();
    await storage.save({ session: '{"saved":true}', feedback: false });
    const { logic } = device(storage);
    await logic.resumeAfterReload();
    logic.setLanguage('fr');
    expect(await storage.load()).toEqual({
      session: '{"saved":true}',
      language: 'fr',
      feedback: false,
    });
  });

  it('DR-10: counts a record that cannot be loaded as no record', async () => {
    const unreadable: Storage = {
      load: () => Promise.reject(new Error('blocked')),
      save: () => Promise.resolve(),
      requestPersistence: () => Promise.resolve(false),
    };
    const { logic, shown } = device(unreadable);
    await logic.resumeAfterReload();
    expect(shown()).toEqual({
      screen: 'shell',
      disconnected: false,
      participants: [],
      paused: false,
      feedback: true,
      messages: [],
    });
  });
});

/** A record as slice 4 writes it: its session holds no entries, epoch history or entry epochs (replica-encoding.test.ts). */
const SLICE_4_SESSION = JSON.stringify({
  self: 'AQEBAQEBAQEBAQEBAQEBAQ',
  session: 'AgICAgICAgICAgICAgICAg',
  app: 'list',
  members: [{ id: 'AQEBAQEBAQEBAQEBAQEBAQ', displayName: 'Ana', status: 'connected' }],
  leader: 'AQEBAQEBAQEBAQEBAQEBAQ',
  started: true,
  appState: { actions: [] },
});

describe('SessionLogic, a record saved by an older build', () => {
  it('DR-10: counts a record as slice 4 writes it as no saved session, its language and feedback choice kept', async () => {
    const storage = new MemoryStorage();
    await storage.save({ session: SLICE_4_SESSION, language: 'fr', feedback: false });
    const { logic, shown } = device(storage);
    await logic.resumeAfterReload();
    expect(shown()).toEqual({
      screen: 'shell',
      disconnected: false,
      participants: [],
      paused: false,
      feedback: false,
      messages: [],
      language: 'fr',
    });
    expect(logic.replica).toBeUndefined();
    // The device joins as a newcomer.
    logic.readACode();
    expect(shown()).toMatchObject({ handshake: { side: 'newcomer' }, language: 'fr' });
  });
});

/** Ana's session of the list app, which Ben and Chloe join through her. */
async function threeDevices() {
  const world = new FakeWorld();
  const [ana, ben, chloe, dan] = ['Ana', 'Ben', 'Chloe', 'Dan'].map((name, at) =>
    deviceIn(world, name, at + 1, [app], new MemoryStorage()),
  );
  if (ana === undefined || ben === undefined || chloe === undefined || dan === undefined) {
    throw new Error('expected devices');
  }
  await sessionOf(ana, 'Ana');
  await joinThrough(ana, ben, 'Ben');
  await joinThrough(ana, chloe, 'Chloe');
  return { world, ana, ben, chloe, dan };
}

/** Nothing passes between Ben and the others, their links staying open. */
function cutOff(world: FakeWorld): void {
  for (const other of ['Ana', 'Chloe']) {
    world.network.drop('Ben', other);
    world.network.drop(other, 'Ben');
  }
}

/** The returner comes back through a QR handshake with the participant, reading its code with "Read a code". */
async function comeBack(world: FakeWorld, returner: TestDevice, participant: TestDevice) {
  participant.logic.inviteSomeone();
  await world.settle();
  returner.logic.readACode();
  await world.settle();
  returner.camera.play([{ kind: 'codeRead', text: codeOf(participant) }]);
  await world.settle();
  participant.logic.readACode();
  participant.camera.play([{ kind: 'codeRead', text: codeOf(returner) }]);
  await world.pass(HEARTBEAT_INTERVAL);
}

const leads = (member: TestDevice) =>
  member.logic.replica?.session.leader.equals(member.logic.replica.self) === true;

const codes = (member: TestDevice) => member.shown()?.messages.map(({ code }) => code) ?? [];

describe('SessionLogic, disconnected from the others', () => {
  it('SC-23: a member that hears no other member, its session having another, is disconnected, whatever `paused` says: its own participant with no status, every other disconnected, from the replica; the disconnections that its group of one numbers tell no status; the list is asserted once the device leads its own epoch', async () => {
    const { world, ana, ben } = await threeDevices();
    cutOff(world);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(leads(ben)).toBe(true);
    expect(ben.logic.replica?.session.members.map(({ status }) => status)).toEqual([
      'disconnected',
      'connected',
      'disconnected',
    ]);
    expect(ben.shown()).toMatchObject({
      screen: 'session',
      disconnected: true,
      participants: [
        { displayName: 'Ana', connected: false },
        { displayName: 'Ben', connected: true, isLocal: true },
        { displayName: 'Chloe', connected: false },
      ],
    });
    expect(codes(ben)).not.toContain('participantDisconnected');
    // Ana still hears Chloe: she is not disconnected, and is told of Ben.
    expect(ana.shown()?.disconnected).toBe(false);
    expect(codes(ana)).toContain('participantDisconnected');
  });

  it('SC-23: on arrival, no message from before the state shows below its status: only those told since, a message that stays until dismissed aside', async () => {
    const { world, ben } = await threeDevices();
    expect(codes(ben)).toContain('participantJoined');
    cutOff(world);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(ben.shown()?.disconnected).toBe(true);
    expect(codes(ben)).toEqual([]);
  });

  it('SC-23: an action tried meanwhile is not kept and gives "Paused until the connection is back", each time with a new message identifier', async () => {
    const { world, ben } = await threeDevices();
    cutOff(world);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    const before = ben.logic.replica?.session.last;
    ben.logic.proposeAction('tried');
    const first = ben.shown()?.messages.at(-1);
    ben.logic.proposeAction('again');
    const second = ben.shown()?.messages.at(-1);
    expect(first?.code).toBe('pausedUntilConnected');
    expect(second?.code).toBe('pausedUntilConnected');
    expect(second?.id).not.toBe(first?.id);
    expect(ben.logic.replica?.proposals).toEqual([]);
    expect(ben.logic.replica?.session.last).toEqual(before);
  });

  it('SC-23: one that started no epoch of its own, its leader itself, ends it once it hears another member again, with "Connected to the others again"', async () => {
    const { world, ana } = await threeDevices();
    world.network.silence('Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(leads(ana)).toBe(true);
    expect(ana.shown()?.disconnected).toBe(true);
    world.network.restore('Ana');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(ana.shown()?.disconnected).toBe(false);
    expect(codes(ana)).toContain('connectedAgain');
  });

  it('SC-23: a follower that started no epoch of its own, its page hidden, ends it once it follows its leader again', async () => {
    const { world, chloe } = await threeDevices();
    chloe.visibility.hide();
    world.network.drop('Chloe', 'Ana');
    world.network.drop('Ana', 'Chloe');
    world.network.drop('Chloe', 'Ben');
    world.network.drop('Ben', 'Chloe');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect(leads(chloe)).toBe(false);
    expect(chloe.shown()?.disconnected).toBe(true);
    world.network.restore('Chloe');
    await world.pass(HEARTBEAT_INTERVAL);
    expect(chloe.shown()?.disconnected).toBe(false);
    expect(codes(chloe)).toContain('connectedAgain');
  });

  it('SC-23: a message from another member does not end it while the device leads an epoch of its own', async () => {
    const { world, ben } = await threeDevices();
    cutOff(world);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    world.network.restore('Ben');
    // The merge of the two groups that meet again (SC-28) is held back: its summaries are lost.
    for (const other of ['Ana', 'Chloe']) {
      world.network.drop('Ben', other, ['GroupSummary']);
      world.network.drop(other, 'Ben', ['GroupSummary']);
    }
    await world.pass(HEARTBEAT_INTERVAL);
    expect(leads(ben)).toBe(true);
    expect(ben.shown()?.disconnected).toBe(true);
  });

  it('SC-23: a newcomer admitted through its invitation, which it hears, ends it with "Dan joined the session", not "Connected to the others again"', async () => {
    const { world, ben, dan } = await threeDevices();
    cutOff(world);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    await joinThrough(ben, dan, 'Dan');
    expect(ben.shown()?.disconnected).toBe(false);
    expect(ben.shown()?.messages.at(-1)).toMatchObject({
      code: 'participantJoined',
      values: { name: 'Dan' },
    });
    expect(codes(ben)).not.toContain('connectedAgain');
  });

  it('SC-23, SC-24: a returner whose branch is discarded ends it at its merge `Snapshot`, with "Connected to the others again", which ends the QR handshake screens on both devices', async () => {
    const { world, ana, ben, chloe } = await threeDevices();
    for (const link of world.network.openLinks('Ben')) ben.transport.close(link);
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect([leads(ben), ben.shown()?.disconnected]).toEqual([true, true]);
    await comeBack(world, ben, chloe);
    // Ana's group of two is kept: Ben follows her again.
    expect(leads(ana)).toBe(true);
    expect(leads(ben)).toBe(false);
    expect(ben.shown()).toMatchObject({ screen: 'session', disconnected: false });
    expect(chloe.shown()?.screen).toBe('session');
    expect(codes(ben)).toContain('connectedAgain');
  });

  it('SC-23, SC-24: in a session of two, the device whose branch is kept ends it at its own `EpochStarted`, the other at its merge `Snapshot`, each with "Connected to the others again"', async () => {
    const world = new FakeWorld();
    const [ana, ben] = ['Ana', 'Ben'].map((name, at) =>
      deviceIn(world, name, at + 1, [app], new MemoryStorage()),
    );
    if (ana === undefined || ben === undefined) throw new Error('expected devices');
    await sessionOf(ana, 'Ana');
    await joinThrough(ana, ben, 'Ben');
    world.network.drop('Ben', 'Ana');
    world.network.drop('Ana', 'Ben');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT + HEARTBEAT_INTERVAL);
    expect([ana.shown()?.disconnected, ben.shown()?.disconnected]).toEqual([true, true]);
    world.network.restore('Ben');
    await comeBack(world, ben, ana);
    for (const each of [ana, ben]) {
      expect(each.shown()).toMatchObject({ screen: 'session', disconnected: false });
      expect(codes(each)).toContain('connectedAgain');
    }
    expect(ana.logic.replica?.session.leader).toEqual(ben.logic.replica?.session.leader);
  });

  it('SC-23: a member alone in its session is not disconnected', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceIn(world, 'Ana', 1), 'Ana');
    await world.pass(SILENCE_TIMEOUT + ELECTION_WAIT);
    expect(ana.shown()?.disconnected).toBe(false);
  });
});

describe('SessionLogic, a page reload', () => {
  it('SC-25: a device resumed after a reload is disconnected at once, from its saved replica, and starts an epoch of its own before it numbers anything or sends a summary', async () => {
    const { world, ana, ben } = await threeDevices();
    const saved = ben.logic.replica;
    if (saved === undefined) throw new Error('expected a session');
    const again = reloadIn(world, ben, 11);
    await again.logic.resumeAfterReload();
    const replica = again.logic.replica;
    expect(replica?.self).toEqual(saved.self);
    expect(again.shown()).toMatchObject({
      screen: 'session',
      disconnected: true,
      participants: [
        { displayName: 'Ana', connected: false },
        { displayName: 'Ben', connected: true, isLocal: true },
        { displayName: 'Chloe', connected: false },
      ],
    });
    expect(codes(again)).toEqual([]);
    // Its own epoch, one above the saved one, as the leader of its group of one.
    expect(leads(again)).toBe(true);
    expect(replica?.session.epoch.number).toBe(saved.session.epoch.number + 1);
    // What it numbered since, the others' disconnection, is all in that epoch.
    const since = replica?.session.log.filter(({ n }) => n > saved.session.last.n) ?? [];
    expect(since.map(({ kind }) => kind)).toEqual([
      'participantDisconnected',
      'participantDisconnected',
    ]);
    for (const { entryEpoch } of since) expect(entryEpoch.epoch).toEqual(replica?.session.epoch);
    // The summary that its JoinRequest would carry names its own epoch and itself.
    expect(replica?.session.summary([saved.self])).toMatchObject({
      epoch: replica?.session.epoch,
      leader: saved.self,
    });
    // The others, which no longer hear Ben, mark him disconnected.
    await world.pass(SILENCE_TIMEOUT + HEARTBEAT_INTERVAL);
    expect(ana.shown()?.participants.map(({ connected }) => connected)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it('SC-25: a device alone in its session resumes connected, in an epoch of its own', async () => {
    const world = new FakeWorld();
    const ana = await sessionOf(deviceIn(world, 'Ana', 1), 'Ana');
    const again = reloadIn(world, ana, 11);
    await again.logic.resumeAfterReload();
    expect(again.shown()).toMatchObject({ screen: 'session', disconnected: false });
    expect(again.logic.replica?.session.epoch.number).toBe(2);
  });

  it('SC-25: if the save of its epoch is lost and the page reloads again, it starts the same epoch number once more', async () => {
    const { world, ben } = await threeDevices();
    const record = await ben.ports.storage.load();
    const saved = ben.logic.replica?.session.epoch.number ?? 0;
    const again = reloadIn(world, ben, 11);
    await again.logic.resumeAfterReload();
    const epoch = again.logic.replica?.session.epoch.number;
    expect(epoch).toBe(saved + 1);
    // Every save since the reload is lost.
    if (record !== undefined) await again.ports.storage.save(record);
    const third = reloadIn(world, again, 12);
    await third.logic.resumeAfterReload();
    expect(third.logic.replica?.session.epoch.number).toBe(epoch);
  });
});
