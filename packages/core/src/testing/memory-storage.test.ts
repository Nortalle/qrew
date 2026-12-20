import { describe, expect, it } from 'vitest';
import { storageContract } from './contracts/storage.contract.ts';
import { MemoryStorage } from './memory-storage.ts';

storageContract('MemoryStorage', () => new MemoryStorage());

describe('MemoryStorage', () => {
  it('holds the record as soon as save is called', () => {
    const storage = new MemoryStorage();
    void storage.save({ feedback: true });
    return expect(storage.load()).resolves.toEqual({ feedback: true });
  });

  it('counts the requests for persistence, and answers as a test sets', async () => {
    const storage = new MemoryStorage();
    storage.persistenceGranted = false;
    expect(await storage.requestPersistence()).toBe(false);
    expect(storage.persistenceRequests).toBe(1);
  });
});
