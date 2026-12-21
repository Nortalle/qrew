import { clockContract } from '@qrew/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SystemClock } from './system-clock.ts';

/** Lets `delay` pass by performance.now(), which a setTimeout may reach a millisecond late in Firefox. */
function pass(delay: number): Promise<void> {
  const due = performance.now() + delay;
  return new Promise((resolve) => {
    const wait = () => {
      const left = due - performance.now();
      if (left > 0) setTimeout(wait, left);
      else resolve();
    };
    wait();
  });
}

clockContract('SystemClock', () => ({ clock: new SystemClock(), pass }));

describe('SystemClock, a timeout that fires early', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('waits again for the time left, then fires once', async () => {
    const clock = new SystemClock();
    const start = performance.now();
    // The timeout fires with 15 ms still left by the clock: it waits for them, fired after the 25 ms below.
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(start)
      .mockReturnValueOnce(start + 5);
    const fired: number[] = [];
    clock.setTimer(20, () => fired.push(1));
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
    expect(fired).toEqual([]);
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
    expect(fired).toEqual([1]);
  });

  it('can be cancelled while it waits again', async () => {
    const clock = new SystemClock();
    const start = performance.now();
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(start)
      .mockReturnValueOnce(start + 5);
    const fired: number[] = [];
    const timer = clock.setTimer(20, () => fired.push(1));
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
    clock.cancelTimer(timer);
    await new Promise((resolve) => {
      setTimeout(resolve, 25);
    });
    expect(fired).toEqual([]);
  });
});
