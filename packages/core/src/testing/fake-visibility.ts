import type { Visibility, VisibilityListener } from '../ports/visibility.ts';

/** Fake of the Visibility port: hidden or visible on demand. */
export class FakeVisibility implements Visibility {
  private hiddenNow = false;
  private listener: VisibilityListener | undefined;

  isHidden(): boolean {
    return this.hiddenNow;
  }

  listen(listener: VisibilityListener): void {
    this.listener = listener;
  }

  hide(): void {
    this.hiddenNow = true;
    this.listener?.hidden();
  }

  show(): void {
    this.hiddenNow = false;
    this.listener?.visible();
  }
}
