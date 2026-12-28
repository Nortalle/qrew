/** A participant's identifier: 16 random bytes, drawn once per participant. */
export class ParticipantId {
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes.slice();
  }

  /** Byte-by-byte order, which ranks equal seniorities (SC-19). */
  compare(other: ParticipantId): -1 | 0 | 1 {
    const index = this.bytes.findIndex((byte, at) => byte !== other.bytes[at]);
    if (index === -1) return 0;
    return Number(this.bytes[index]) < Number(other.bytes[index]) ? -1 : 1;
  }

  /** Whether the other identifier has the same bytes. */
  equals(other: ParticipantId): boolean {
    return this.compare(other) === 0;
  }

  /** A string that two identifiers share only when they are equal, for keyed collections. */
  get key(): string {
    return Array.from(this.bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
}

/** Whether one of the identifiers equals this one. */
export const isAmong = (ids: readonly ParticipantId[], id: ParticipantId): boolean =>
  ids.some((one) => one.equals(id));

/** A set of participant identifiers, two equal identifiers being one member. */
export class ParticipantSet {
  private readonly members = new Map<string, ParticipantId>();

  constructor(ids: Iterable<ParticipantId> = []) {
    for (const id of ids) this.add(id);
  }

  get size(): number {
    return this.members.size;
  }

  has(id: ParticipantId): boolean {
    return this.members.has(id.key);
  }

  add(id: ParticipantId): this {
    this.members.set(id.key, id);
    return this;
  }

  delete(id: ParticipantId): boolean {
    return this.members.delete(id.key);
  }

  clear(): void {
    this.members.clear();
  }

  [Symbol.iterator](): IterableIterator<ParticipantId> {
    return this.members.values();
  }
}

/** A map keyed by participant identifier, two equal identifiers being one key. */
export class ParticipantMap<V> {
  private readonly byKey = new Map<string, readonly [ParticipantId, V]>();

  get size(): number {
    return this.byKey.size;
  }

  has(id: ParticipantId): boolean {
    return this.byKey.has(id.key);
  }

  get(id: ParticipantId): V | undefined {
    return this.byKey.get(id.key)?.[1];
  }

  set(id: ParticipantId, value: V): this {
    this.byKey.set(id.key, [id, value]);
    return this;
  }

  delete(id: ParticipantId): boolean {
    return this.byKey.delete(id.key);
  }

  clear(): void {
    this.byKey.clear();
  }

  keys(): IterableIterator<ParticipantId> {
    return Array.from(this.byKey.values(), ([id]) => id)[Symbol.iterator]();
  }

  values(): IterableIterator<V> {
    return Array.from(this.byKey.values(), ([, value]) => value)[Symbol.iterator]();
  }

  entries(): IterableIterator<readonly [ParticipantId, V]> {
    return this.byKey.values();
  }

  [Symbol.iterator](): IterableIterator<readonly [ParticipantId, V]> {
    return this.entries();
  }
}
