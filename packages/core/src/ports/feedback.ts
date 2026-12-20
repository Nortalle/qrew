/** What the scan guidance tells without words (DR-05). */
export type FeedbackKind = 'codeInView' | 'codeRead';

/** Port: tones and vibrations, which the person can switch off ("Sound and vibration"). */
export interface Feedback {
  tone(kind: FeedbackKind): void;
  vibrate(kind: FeedbackKind): void;
  canVibrate(): boolean;
}
