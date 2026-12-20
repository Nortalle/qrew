import type { Random } from '../ports/random.ts';

/** The ports that the session logic uses, given by the composition root. */
export interface Ports {
  readonly random: Random;
}
