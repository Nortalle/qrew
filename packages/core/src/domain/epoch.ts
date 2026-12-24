const MAX = 2 ** 31 - 1;

/** A leader's term (IN-07): 1 for the creator's, increased by each new leader. */
export class Epoch {
  static readonly FIRST = new Epoch(1);

  private constructor(readonly number: number) {}

  /** The epoch of this number, or nothing outside 1 to 2^31 − 1. */
  static of(number: number): Epoch | undefined {
    return Number.isInteger(number) && number >= 1 && number <= MAX ? new Epoch(number) : undefined;
  }

  /** The epoch that a new leader starts after this one (SC-19); no session sees 2^31 − 1 leaders. */
  next(): Epoch {
    return new Epoch(this.number + 1);
  }

  /** The higher of two epochs, the first on a tie. */
  static max(one: Epoch, other: Epoch): Epoch {
    return one.isOlderThan(other) ? other : one;
  }

  /** Epochs are compared by number (message protocol, Identifiers and values). */
  isOlderThan(other: Epoch): boolean {
    return this.number < other.number;
  }
}
