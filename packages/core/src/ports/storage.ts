/** What the Storage port keeps on the device: plain values only. */
export interface SavedRecord {
  /** The session under way, as the protocol's encodeReplica gives it; absent when there is none. */
  readonly session?: string;
  /** "en" or "fr", as plain values (ports depend on nothing); absent: Qrew follows the browser's language (SC-32). */
  readonly language?: 'en' | 'fr';
  /** The sound and vibration choice (SC-36). */
  readonly feedback: boolean;
}

/** Keeps one record on the device across reloads (design, Ports). */
export interface Storage {
  load(): Promise<SavedRecord | undefined>;
  /** Replaces the whole record. */
  save(record: SavedRecord): Promise<void>;
  /** Asks the browser to keep the record under storage pressure (DR-10); true when granted. */
  requestPersistence(): Promise<boolean>;
}
