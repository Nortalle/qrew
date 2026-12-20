import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScreenWakeLock } from './screen-wake-lock.ts';

/** A lock as the Screen Wake Lock API gives it, which counts its releases. */
class Sentinel extends EventTarget implements WakeLockSentinel {
  released = false;
  readonly type = 'screen';
  onrelease = null;
  releases = 0;

  release(): Promise<void> {
    this.releases += 1;
    this.released = true;
    return Promise.resolve();
  }
}

/** Gives the page a navigator.wakeLock of its own, or none (undefined), and gives its request. */
function withWakeLock(answer?: () => Promise<WakeLockSentinel>) {
  const request = vi.fn<(type?: WakeLockType) => Promise<WakeLockSentinel>>(
    answer ?? (() => Promise.reject(new Error('no API'))),
  );
  const value = answer === undefined ? undefined : { request };
  Object.defineProperty(navigator, 'wakeLock', { value, configurable: true });
  return request;
}

describe('ScreenWakeLock', () => {
  afterEach(() => {
    // Removes the page's own property, so that the browser's own comes back.
    Reflect.deleteProperty(navigator, 'wakeLock');
  });

  it('asks for a screen lock, once while it holds one, and releases it', async () => {
    const lock = new Sentinel();
    const request = withWakeLock(() => Promise.resolve(lock));
    const wakeLock = new ScreenWakeLock();
    await wakeLock.keepScreenOn();
    await wakeLock.keepScreenOn();
    expect(request.mock.calls).toEqual([['screen']]);
    wakeLock.release();
    expect(lock.releases).toBe(1);
  });

  it('asks again once the browser has released its lock (the page was hidden)', async () => {
    const lock = new Sentinel();
    const request = withWakeLock(() => Promise.resolve(lock));
    const wakeLock = new ScreenWakeLock();
    await wakeLock.keepScreenOn();
    lock.released = true;
    await wakeLock.keepScreenOn();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('goes on when the browser refuses the lock', async () => {
    withWakeLock(() => Promise.reject(new DOMException('refused', 'NotAllowedError')));
    await expect(new ScreenWakeLock().keepScreenOn()).resolves.toBeUndefined();
  });

  it('does nothing where the Screen Wake Lock API is missing', async () => {
    withWakeLock();
    const wakeLock = new ScreenWakeLock();
    await expect(wakeLock.keepScreenOn()).resolves.toBeUndefined();
    expect(() => wakeLock.release()).not.toThrow();
  });
});
