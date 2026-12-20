import type { Feedback, FeedbackKind } from '@qrew/core';

/** Short and soft: a cue, not an alarm (DR-05). Hz and milliseconds. */
const TONES: Readonly<Record<FeedbackKind, { pitch: number; length: number }>> = {
  codeInView: { pitch: 660, length: 80 },
  codeRead: { pitch: 880, length: 160 },
};
const VIBRATIONS: Readonly<Record<FeedbackKind, number>> = { codeInView: 30, codeRead: 120 };
const VOLUME = 0.15;

/** Feedback port over Web Audio and the Vibration API; vibration does nothing where it is missing. */
export class SoundAndVibration implements Feedback {
  private audio: AudioContext | undefined;

  tone(kind: FeedbackKind): void {
    this.audio ??= new AudioContext();
    const { pitch, length } = TONES[kind];
    const oscillator = new OscillatorNode(this.audio, { frequency: pitch });
    const gain = new GainNode(this.audio, { gain: VOLUME });
    oscillator.connect(gain).connect(this.audio.destination);
    oscillator.start();
    oscillator.stop(this.audio.currentTime + length / 1000);
  }

  vibrate(kind: FeedbackKind): void {
    if (this.canVibrate()) navigator.vibrate(VIBRATIONS[kind]);
  }

  canVibrate(): boolean {
    // Missing in Safari and Firefox, though the DOM types always declare it.
    // oxlint-disable-next-line typescript/no-unnecessary-condition
    return navigator.vibrate !== undefined;
  }
}
