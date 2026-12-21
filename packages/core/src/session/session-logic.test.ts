import { describe, expect, it } from 'vitest';
import type { Storage } from '../ports/storage.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { FakeWorld, TEST_OFFER_PREFIX } from '../testing/fake-world.ts';
import { SessionLogic } from './session-logic.ts';
import { listApp as app, testDevice as device } from '../testing/test-device.ts';

describe('SessionLogic, creating a session', () => {
  it('shows the home screen first', () => {
    expect(device().shown()).toEqual({
      screen: 'shell',
      participants: [],
      paused: false,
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
