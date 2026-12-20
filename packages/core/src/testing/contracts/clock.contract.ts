import { describe, expect, it } from 'vitest';
import type { Clock } from '../../ports/clock.ts';

/** A clock under test, with a way to let time pass: moved for a fake, waited for a real clock. */
export interface ClockUnderTest {
  readonly clock: Clock;
  readonly pass: (delay: number) => Promise<void>;
}

const DELAY = 40;

/**
 * What every Clock must do, run against the fake and the browser adapter
 * (strategy, contract suites): its time never goes back, and a timer fires
 * once, not before its delay, unless it is cancelled.
 */
export function clockContract(name: string, make: () => ClockUnderTest): void {
  describe(`Clock contract: ${name}`, () => {
    it('gives a time that does not go back and moves with the time that passes', async () => {
      const { clock, pass } = make();
      const start = clock.now();
      await pass(DELAY);
      expect(clock.now()).toBeGreaterThanOrEqual(start + DELAY);
    });

    it('fires a timer once, not before its delay', async () => {
      const { clock, pass } = make();
      const start = clock.now();
      const fired: number[] = [];
      clock.setTimer(DELAY, () => fired.push(clock.now()));
      await pass(DELAY / 2);
      expect(fired).toEqual([]);
      await pass(DELAY * 2);
      expect(fired).toHaveLength(1);
      expect(fired[0]).toBeGreaterThanOrEqual(start + DELAY);
    });

    it('fires timers in the order of their delays', async () => {
      const { clock, pass } = make();
      const fired: string[] = [];
      clock.setTimer(DELAY, () => fired.push('later'));
      clock.setTimer(DELAY / 4, () => fired.push('sooner'));
      await pass(DELAY * 2);
      expect(fired).toEqual(['sooner', 'later']);
    });

    it('does not fire a cancelled timer', async () => {
      const { clock, pass } = make();
      const fired: string[] = [];
      const timer = clock.setTimer(DELAY / 2, () => fired.push('cancelled'));
      clock.cancelTimer(timer);
      await pass(DELAY * 2);
      expect(fired).toEqual([]);
    });
  });
}
