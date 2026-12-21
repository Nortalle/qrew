import type { Frame, FrameKind } from '../ports/camera.ts';
import type { Clock } from '../ports/clock.ts';
import type { Feedback } from '../ports/feedback.ts';

/** What the camera view tells about the code it aims at (DR-05). */
export type GuidanceMessage =
  | 'noCodeInView'
  | 'codeInViewHoldStill'
  /** A code in view but not read for CODE_NOT_READ_HINT: move the devices closer and hold still (SC-14). */
  | 'codeInViewMoveCloser'
  | 'codeRead';

/** At most one new message in this time, in milliseconds (DR-05). */
const GUIDANCE_INTERVAL = 2000;

/**
 * A code in view but not read for this long, in milliseconds, three
 * guidance intervals: the guidance advises moving the devices closer
 * (SC-14, DR-05). Scanning itself has no time limit (DR-04).
 */
export const CODE_NOT_READ_HINT = 3 * GUIDANCE_INTERVAL;

/** At most one tone in this time while a code is in view, in milliseconds. */
const TONE_INTERVAL = 500;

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
  /** The first frame with a code in view but not read, since the count last restarted. */
  private notReadSince: number | undefined;
  /** The last frame with a code in view but not read. */
  private inViewAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly feedback: Feedback,
    private readonly clock: Clock,
  ) {}

  /** A new scan: its first frame gives its message at once. */
  restart(): void {
    this.shown = undefined;
    this.shownAt = Number.NEGATIVE_INFINITY;
    this.toneAt = Number.NEGATIVE_INFINITY;
    this.notReadSince = undefined;
  }

  /**
   * The message to show for this frame, if any: a message other than the one
   * shown, at most every GUIDANCE_INTERVAL; a code read at once. Gives the tone
   * and vibration unless sound and vibration are switched off.
   */
  frame(frame: Frame, feedbackOn: boolean): GuidanceMessage | undefined {
    const now = this.clock.now();
    if (feedbackOn) this.give(frame.kind, now);
    const message = this.messageOf(frame.kind, now);
    const due = message === 'codeRead' || now - this.shownAt >= GUIDANCE_INTERVAL;
    if (message === this.shown || !due) return undefined;
    this.shown = message;
    this.shownAt = now;
    return message;
  }

  /**
   * The frame's message: a code in view but not read for CODE_NOT_READ_HINT,
   * counted from its first frame, advises moving closer; the count restarts
   * after a code read, a scan restart, or no code in view for one
   * GUIDANCE_INTERVAL, so that a flickering detection still gets it (DR-05).
   */
  private messageOf(kind: FrameKind, now: number): GuidanceMessage {
    if (kind === 'codeRead') {
      this.notReadSince = undefined;
    } else if (kind === 'noCode') {
      if (now - this.inViewAt >= GUIDANCE_INTERVAL) this.notReadSince = undefined;
    } else {
      this.notReadSince ??= now;
      this.inViewAt = now;
      if (now - this.notReadSince >= CODE_NOT_READ_HINT) return 'codeInViewMoveCloser';
    }
    return MESSAGES[kind];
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
