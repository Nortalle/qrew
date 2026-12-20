import type { WakeLock } from '@qrew/core';

/**
 * WakeLock port over the Screen Wake Lock API. The browser releases the lock
 * when the page is hidden, so the session logic asks again once it is
 * visible (DR-06); where the API is missing or refuses, the screen may dim.
 */
export class ScreenWakeLock implements WakeLock {
  private sentinel: WakeLockSentinel | undefined;

  async keepScreenOn(): Promise<void> {
    if (this.sentinel?.released === false) return;
    // Missing in older browsers, though the DOM types always declare it.
    // oxlint-disable-next-line typescript/no-unnecessary-condition
    if (navigator.wakeLock === undefined) return;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
    } catch {
      // Refused (battery saver, page hidden): the code stays shown, the screen may dim.
    }
  }

  release(): void {
    void this.sentinel?.release();
    this.sentinel = undefined;
  }
}
