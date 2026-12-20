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
}
