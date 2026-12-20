import type { Visibility, VisibilityListener } from '@qrew/core';

/** Visibility port over the Page Visibility API. */
export class PageVisibility implements Visibility {
  isHidden(): boolean {
    return document.visibilityState === 'hidden';
  }

  listen(listener: VisibilityListener): void {
    document.addEventListener('visibilitychange', () => {
      if (this.isHidden()) listener.hidden();
      else listener.visible();
    });
  }
}
