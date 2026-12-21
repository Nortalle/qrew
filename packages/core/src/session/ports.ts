import type { Camera } from '../ports/camera.ts';
import type { Clock } from '../ports/clock.ts';
import type { Feedback } from '../ports/feedback.ts';
import type { Random } from '../ports/random.ts';
import type { Storage } from '../ports/storage.ts';
import type { Transport } from '../ports/transport.ts';
import type { Visibility } from '../ports/visibility.ts';
import type { WakeLock } from '../ports/wake-lock.ts';

/** The ports that the session logic uses, given by the composition root. */
export interface Ports {
  readonly transport: Transport;
  readonly camera: Camera;
  readonly storage: Storage;
  readonly wakeLock: WakeLock;
  readonly visibility: Visibility;
  readonly feedback: Feedback;
  readonly clock: Clock;
  readonly random: Random;
}
