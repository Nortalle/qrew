import type { SavedRecord, Storage } from '@qrew/core';

const STORE = 'record';
const KEY = 'record';
/** The first screen waits for the record at most this long (DR-10). */
const OPEN_TIMEOUT_MS = 2000;

/** Storage port over IndexedDB: one store holding one record (design, Ports). */
export class IndexedDbStorage implements Storage {
  constructor(
    private readonly database = 'qrew',
    private readonly openTimeoutMs = OPEN_TIMEOUT_MS,
  ) {}

  async load(): Promise<SavedRecord | undefined> {
    const db = await this.open();
    try {
      const value: unknown = await request(db.transaction(STORE).objectStore(STORE).get(KEY));
      // Anything else, from an older version for example, counts as no record (DR-10).
      return isSavedRecord(value) ? value : undefined;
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

  /** Rejects when the database does not open in time: an open can stay blocked for good. */
  private async open(): Promise<IDBDatabase> {
    const opening = indexedDB.open(this.database, 1);
    opening.addEventListener('upgradeneeded', () => opening.result.createObjectStore(STORE));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`IndexedDB did not open in ${this.openTimeoutMs} ms`)),
        this.openTimeoutMs,
      );
    });
    try {
      return await Promise.race([request(opening), late]);
    } finally {
      clearTimeout(timer);
    }
  }
}

function isSavedRecord(value: unknown): value is SavedRecord {
  if (typeof value !== 'object' || value === null) return false;
  const [session, language, feedback]: unknown[] = ['session', 'language', 'feedback'].map((key) =>
    Reflect.get(value, key),
  );
  return (
    typeof feedback === 'boolean' &&
    (session === undefined || typeof session === 'string') &&
    (language === undefined || language === 'en' || language === 'fr')
  );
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
