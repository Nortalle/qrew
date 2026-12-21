import type { Frame, FrameKind } from '../ports/camera.ts';
import type { Clock } from '../ports/clock.ts';
import type { Feedback } from '../ports/feedback.ts';

/** What the camera view tells about the code it aims at (DR-05). */
export type GuidanceMessage = 'noCodeInView' | 'codeInViewHoldStill' | 'codeRead';

/** At most one new message in this time, in milliseconds (DR-05). */
export const GUIDANCE_INTERVAL = 2000;

/** At most one tone in this time while a code is in view, in milliseconds. */
export const TONE_INTERVAL = 500;

const MESSAGES: Readonly<Record<FrameKind, GuidanceMessage>> = {
  noCode: 'noCodeInView',
  codeInViewNotRead: 'codeInViewHoldStill',
  codeRead: 'codeRead',
};

/** Turns the camera's frames into guidance a person can follow without sight (DR-05, SC-36). */
export class ScanGuidance {
  private shown: GuidanceMessage | undefined;
  private shownAt = Number.NEGATIVE_INFINITY;
  private toneAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly feedback: Feedback,
    private readonly clock: Clock,
  ) {}

  /** A new scan: its first frame gives its message at once. */
  restart(): void {
    this.shown = undefined;
    this.shownAt = Number.NEGATIVE_INFINITY;
    this.toneAt = Number.NEGATIVE_INFINITY;
  }

  /**
   * The message to show for this frame, if any: a message other than the one
   * shown, at most every GUIDANCE_INTERVAL; a code read at once. Gives the tone
   * and vibration unless sound and vibration are switched off.
   */
  frame(frame: Frame, feedbackOn: boolean): GuidanceMessage | undefined {
    const now = this.clock.now();
    if (feedbackOn) this.give(frame.kind, now);
    const message = MESSAGES[frame.kind];
    const due = message === 'codeRead' || now - this.shownAt >= GUIDANCE_INTERVAL;
    if (message === this.shown || !due) return undefined;
    this.shown = message;
    this.shownAt = now;
    return message;
  }

  private give(kind: FrameKind, now: number): void {
    if (kind === 'codeRead') {
      this.feedback.tone('codeRead');
      if (this.feedback.canVibrate()) this.feedback.vibrate('codeRead');
    } else if (kind === 'codeInViewNotRead' && now - this.toneAt >= TONE_INTERVAL) {
      this.toneAt = now;
      this.feedback.tone('codeInView');
    }
  }
}
