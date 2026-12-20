import { storageContract } from '@qrew/core/testing';
import { describe, expect, it } from 'vitest';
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
});
