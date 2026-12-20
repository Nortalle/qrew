import type { Clock, TimerId } from '../ports/clock.ts';

interface Timer {
  readonly id: number;
  readonly due: number;
  readonly callback: () => void;
}

/** Fake of the Clock port: time moves only when a test moves it. */
export class FakeClock implements Clock {
  private time = 0;
  private nextId = 1;
  private timers: Timer[] = [];

  now(): number {
    return this.time;
  }

  setTimer(delay: number, callback: () => void): TimerId {
    const id = this.nextId++;
    this.timers.push({ id, due: this.time + delay, callback });
    return { value: id };
  }

  cancelTimer(timer: TimerId): void {
    this.timers = this.timers.filter(({ id }) => id !== timer.value);
  }

  /** Moves the time by delay milliseconds, firing the timers due, in order (a delay of 0 fires those due now). */
  advance(delay: number): void {
    const until = this.time + delay;
    for (;;) {
      const next = this.timers
        .filter(({ due }) => due <= until)
        .reduce<Timer | undefined>(
          (first, timer) => (first === undefined || timer.due < first.due ? timer : first),
          undefined,
        );
      if (next === undefined) break;
      this.timers = this.timers.filter(({ id }) => id !== next.id);
      this.time = next.due;
      next.callback();
    }
    this.time = until;
  }
}
