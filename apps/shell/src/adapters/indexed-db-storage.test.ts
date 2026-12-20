import { storageContract } from '@qrew/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { IndexedDbStorage } from './indexed-db-storage.ts';

// Each test opens a database of its own, deleted after it.
let database = '';
const deleteDatabase = (name: string) =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.addEventListener('success', () => resolve());
    request.addEventListener('error', () => resolve());
    request.addEventListener('blocked', () => resolve());
  });

/** Writes a value as an older version of Qrew could have left it, outside save. */
const putRaw = async (name: string, value: unknown) => {
  await new IndexedDbStorage(name).save({ feedback: true });
  await new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open(name, 1);
    opening.addEventListener('error', () => reject(opening.error ?? new Error('open failed')));
    opening.addEventListener('success', () => {
      const db = opening.result;
      const transaction = db.transaction('record', 'readwrite');
      transaction.objectStore('record').put(value, 'record');
      transaction.addEventListener('complete', () => {
        db.close();
        resolve();
      });
    });
  });
};

storageContract(
  'SC-25: IndexedDbStorage',
  () => {
    database = `qrew-test-${crypto.randomUUID()}`;
    return new IndexedDbStorage(database);
  },
  () => deleteDatabase(database),
);

describe('IndexedDbStorage', () => {
  it('SC-25: keeps the record for the next page, which opens the database again', async () => {
    const name = `qrew-test-${crypto.randomUUID()}`;
    await new IndexedDbStorage(name).save({ language: 'fr', feedback: true });
    expect(await new IndexedDbStorage(name).load()).toEqual({ language: 'fr', feedback: true });
    await deleteDatabase(name);
  });

  it.each([
    ['a text', 'text'],
    ['nothing', null],
    ['a choice that is not a boolean', { feedback: 'yes' }],
    ['another language', { feedback: true, language: 'de' }],
    ['a session that is not a text', { feedback: true, session: 42 }],
  ])('DR-10: counts %s as no record (an older format, for example)', async (_, value) => {
    const name = `qrew-test-${crypto.randomUUID()}`;
    await putRaw(name, value);
    expect(await new IndexedDbStorage(name).load()).toBeUndefined();
    await deleteDatabase(name);
  });

  it('DR-10: gives up a database that does not open in time, so that the first screen still shows', async () => {
    // An open that never settles, as a blocked upgrade leaves it.
    // A request that never fires is all the adapter listens to.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const open = vi.spyOn(indexedDB, 'open').mockReturnValue(new EventTarget() as IDBOpenDBRequest);
    try {
      await expect(new IndexedDbStorage('qrew-never', 50).load()).rejects.toThrow(/did not open/u);
    } finally {
      open.mockRestore();
    }
  });
});
