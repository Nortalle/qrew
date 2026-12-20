import type { Clock, TimerId } from '@qrew/core';

/** Clock port over performance.now(), which never goes back, and setTimeout. */
export class SystemClock implements Clock {
  now(): number {
    return performance.now();
  }

  setTimer(delay: number, callback: () => void): TimerId {
    return { value: window.setTimeout(callback, delay) };
  }

  cancelTimer(timer: TimerId): void {
    window.clearTimeout(timer.value);
  }
}
