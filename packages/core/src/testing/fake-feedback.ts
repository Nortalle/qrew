import type { Feedback, FeedbackKind } from '../ports/feedback.ts';

/** Fake of the Feedback port: records the tones and vibrations given. */
export class FakeFeedback implements Feedback {
  readonly given: string[] = [];

  constructor(private readonly vibrates = true) {}

  tone(kind: FeedbackKind): void {
    this.given.push(`tone ${kind}`);
  }

  vibrate(kind: FeedbackKind): void {
    this.given.push(`vibrate ${kind}`);
  }

  canVibrate(): boolean {
    return this.vibrates;
  }
}
