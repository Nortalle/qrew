/** A timer, as the clock that set it names it. */
export interface TimerId {
  readonly value: number;
}

/** Port: the time and the timers. */
export interface Clock {
  now(): number;
  setTimer(delay: number, callback: () => void): TimerId;
  cancelTimer(timer: TimerId): void;
}
