import type { SavedRecord, Storage } from '../ports/storage.ts';

/**
 * Storage in memory. It keeps the record as soon as save is called, so that a
 * test reads it without waiting; the end-to-end harness keeps one per device
 * in its parent page, so that a device's reload finds it.
 */
export class MemoryStorage implements Storage {
  private record: SavedRecord | undefined;
  /** Whether requestPersistence grants persistence; a test may set it. */
  persistenceGranted = true;
  /** How many times persistence was asked (DR-10). */
  persistenceRequests = 0;

  load(): Promise<SavedRecord | undefined> {
    return Promise.resolve(this.record);
  }

  save(record: SavedRecord): Promise<void> {
    this.record = record;
    return Promise.resolve();
  }

  requestPersistence(): Promise<boolean> {
    this.persistenceRequests += 1;
    return Promise.resolve(this.persistenceGranted);
  }
}
