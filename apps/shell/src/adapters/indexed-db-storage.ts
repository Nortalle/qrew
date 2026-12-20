import type { SavedRecord, Storage } from '@qrew/core';

const STORE = 'record';
const KEY = 'record';

/** Storage port over IndexedDB: one store holding one record (design, Ports). */
export class IndexedDbStorage implements Storage {
  constructor(private readonly database = 'qrew') {}

  async load(): Promise<SavedRecord | undefined> {
    const db = await this.open();
    try {
      // The store holds only what save wrote, so the value read is a SavedRecord or nothing.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      return (await request(db.transaction(STORE).objectStore(STORE).get(KEY))) as
        SavedRecord | undefined;
    } finally {
      db.close();
    }
  }

  async save(record: SavedRecord): Promise<void> {
    const db = await this.open();
    try {
      const transaction = db.transaction(STORE, 'readwrite');
      transaction.objectStore(STORE).put(record, KEY);
      await done(transaction);
    } finally {
      db.close();
    }
  }

  async requestPersistence(): Promise<boolean> {
    // Missing in some browsers: the record may then vanish, which DR-10 accepts.
    return (await navigator.storage?.persist?.()) ?? false;
  }

  private open(): Promise<IDBDatabase> {
    const opening = indexedDB.open(this.database, 1);
    opening.addEventListener('upgradeneeded', () => opening.result.createObjectStore(STORE));
    return request(opening);
  }
}

function request<T>(pending: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    pending.addEventListener('success', () => resolve(pending.result));
    pending.addEventListener('error', () =>
      reject(pending.error ?? new Error('IndexedDB request failed')),
    );
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve());
    transaction.addEventListener('error', () =>
      reject(transaction.error ?? new Error('IndexedDB write failed')),
    );
    transaction.addEventListener('abort', () =>
      reject(transaction.error ?? new Error('IndexedDB write aborted')),
    );
  });
}
