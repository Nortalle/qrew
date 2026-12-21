import type { Clock, TimerId } from '@qrew/core';

/**
 * Clock port over performance.now(), which never goes back, and setTimeout.
 * A browser may fire setTimeout up to a millisecond before performance.now()
 * reaches the delay (Firefox does): such a timer waits again for the time
 * left, so that no timer fires before its delay.
 */
export class SystemClock implements Clock {
  private last = 0;
  private readonly timeouts = new Map<number, number>();

  now(): number {
    return performance.now();
  }

  setTimer(delay: number, callback: () => void): TimerId {
    this.last += 1;
    const value = this.last;
    this.arm(value, performance.now() + delay, delay, callback);
    return { value };
  }

  cancelTimer(timer: TimerId): void {
    window.clearTimeout(this.timeouts.get(timer.value));
    this.timeouts.delete(timer.value);
  }

  private arm(value: number, due: number, wait: number, callback: () => void): void {
    const timeout = window.setTimeout(() => {
      const left = due - performance.now();
      if (left > 0) {
        this.arm(value, due, left, callback);
        return;
      }
      this.timeouts.delete(value);
      callback();
    }, wait);
    this.timeouts.set(value, timeout);
  }
}
