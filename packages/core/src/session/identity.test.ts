import { describe, expect, it } from 'vitest';
import { encodeReplica } from '../protocol/replica-encoding.ts';
import { MemoryStorage } from '../testing/memory-storage.ts';
import { SeededRandom } from '../testing/seeded-random.ts';
import { testDevice } from '../testing/test-device.ts';

describe('The participant identifier', () => {
  it('DR-16: is 128 random bits drawn when the creator joins, saved with the replica', async () => {
    const storage = new MemoryStorage();
    const { logic, settle } = testDevice(storage, 3);
    logic.createSession('list');
    expect(await storage.load()).toBeUndefined();

    logic.setDisplayName('Ana');
    await settle();

    const replica = logic.replica;
    if (replica === undefined) throw new Error('expected a session');
    expect(replica.self.bytes).toEqual(new SeededRandom(3).bytes(16));
    expect((await storage.load())?.session).toBe(encodeReplica(replica));
  });
});
