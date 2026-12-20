import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundAndVibration } from './sound-and-vibration.ts';

/**
 * Gives the page a navigator.vibrate of its own, or none (undefined): Firefox
 * and WebKit have no such method to spy on.
 */
function withVibrate(vibrate: ((pattern: number) => boolean) | undefined): void {
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
}

describe('SoundAndVibration', () => {
  afterEach(() => {
    // Removes the page's own property, so that the browser's own comes back.
    Reflect.deleteProperty(navigator, 'vibrate');
    vi.restoreAllMocks();
  });

  it('plays a short tone through Web Audio, higher when a code is read', () => {
    const started = vi.spyOn(OscillatorNode.prototype, 'start');
    const feedback = new SoundAndVibration();
    feedback.tone('codeInView');
    feedback.tone('codeRead');
    const pitches = started.mock.contexts.map((node) =>
      node instanceof OscillatorNode ? node.frequency.value : Number.NaN,
    );
    expect(pitches).toHaveLength(2);
    expect(pitches[1]).toBeGreaterThan(pitches[0] ?? Infinity);
  });

  it('vibrates through the Vibration API, longer when a code is read', () => {
    const vibrate = vi.fn<(pattern: number) => boolean>(() => true);
    withVibrate(vibrate);
    const feedback = new SoundAndVibration();
    expect(feedback.canVibrate()).toBe(true);
    feedback.vibrate('codeInView');
    feedback.vibrate('codeRead');
    const [inView, read] = vibrate.mock.calls.map(([pattern]) => pattern);
    expect(read).toBeGreaterThan(inView ?? Infinity);
  });

  it('does nothing for a vibration where the Vibration API is missing', () => {
    withVibrate(undefined);
    const feedback = new SoundAndVibration();
    expect(feedback.canVibrate()).toBe(false);
    expect(() => feedback.vibrate('codeRead')).not.toThrow();
  });
});
