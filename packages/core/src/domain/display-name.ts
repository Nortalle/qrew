/** The name under which the others see a participant (IN-12). */
export class DisplayName {
  static readonly MAX_LENGTH = 32;

  private constructor(readonly text: string) {}

  /** The trimmed name, or nothing when it is empty or longer than MAX_LENGTH code points. */
  static of(text: string): DisplayName | undefined {
    const trimmed = text.trim();
    // Code points, not UTF-16 units: an emoji outside the BMP counts once.
    const codePoints = Array.from(trimmed).length;
    return codePoints === 0 || codePoints > DisplayName.MAX_LENGTH
      ? undefined
      : new DisplayName(trimmed);
  }
}
