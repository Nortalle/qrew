import { describe, expect, it } from 'vitest';
import type { SavedRecord, Storage } from '../ports/storage.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { testDevice } from '../testing/test-device.ts';

describe('Persistent storage', () => {
  it('DR-10: is asked once, when a session starts', async () => {
    const storage = new MemoryStorage();
    const { logic, settle } = testDevice(storage);
    logic.createSession('list');
    expect(storage.persistenceRequests).toBe(0);
    logic.setDisplayName('Ana');
    await settle();
    expect(storage.persistenceRequests).toBe(1);
  });

  it('DR-10: refused, it leaves the session under way', async () => {
    const storage = new MemoryStorage();
    storage.persistenceGranted = false;
    const { logic, shown, settle } = testDevice(storage);
    logic.createSession('list');
    logic.setDisplayName('Ana');
    await settle();
    expect(shown()?.screen).toBe('session');
    expect((await storage.load())?.session).toBeDefined();
  });

  it('DR-10: a record that cannot be saved leaves the session under way, as one that vanished', async () => {
    const failing: Storage = {
      load: () => Promise.resolve(undefined),
      save: (_record: SavedRecord) => Promise.reject(new Error('quota exceeded')),
      requestPersistence: () => Promise.reject(new Error('not allowed')),
    };
    const { logic, shown, settle } = testDevice(failing);
    logic.createSession('list');
    logic.setDisplayName('Ana');
    await settle();
    logic.setLanguage('fr');
    // The rejections are handled: nothing is left unhandled once they settle.
    await settle();
    expect(shown()).toMatchObject({ screen: 'session', language: 'fr' });
  });
});
