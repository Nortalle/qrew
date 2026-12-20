/** Port: keeps the screen on while a code is shown (DR-06). */
export interface WakeLock {
  keepScreenOn(): Promise<void>;
  release(): void;
}
