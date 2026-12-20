export interface VisibilityListener {
  hidden(): void;
  visible(): void;
}

/** Port: whether the page is hidden, and when that changes (DR-06). */
export interface Visibility {
  isHidden(): boolean;
  listen(listener: VisibilityListener): void;
}
