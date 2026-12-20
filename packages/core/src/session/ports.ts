import type { Random } from '../ports/random.ts';
import type { Storage } from '../ports/storage.ts';

/** The ports that the session logic uses, given by the composition root. */
export interface Ports {
  readonly random: Random;
  readonly storage: Storage;
}
