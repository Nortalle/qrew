import type { WakeLock } from '../ports/wake-lock.ts';

/** Fake of the WakeLock port: records whether the screen is kept on. */
export class FakeWakeLock implements WakeLock {
  held = false;
  /** How many times the lock was asked for. */
  requests = 0;

  keepScreenOn(): Promise<void> {
    this.requests += 1;
    this.held = true;
    return Promise.resolve();
  }

  release(): void {
    this.held = false;
  }
}
