import type {
  Camera,
  CameraFailure,
  CameraListener,
  Frame,
  PreviewHandle,
} from '../ports/camera.ts';
import type { FakeClock } from './fake-clock.ts';

/** Fake of the Camera port: plays the frames that a test scripts, when the FakeClock moves. */
export class FakeCamera implements Camera {
  private listener: CameraListener | undefined;
  private running = false;
  private failure: CameraFailure | undefined;
  private scripted: readonly Frame[] = [];

  constructor(private readonly clock: FakeClock) {}

  get isRunning(): boolean {
    return this.running;
  }

  listen(listener: CameraListener): void {
    this.listener = listener;
  }

  start(): Promise<PreviewHandle | CameraFailure> {
    if (this.failure !== undefined) return Promise.resolve(this.failure);
    this.running = true;
    this.playLater(this.scripted);
    return Promise.resolve({ source: 'fake camera' });
  }

  stop(): void {
    this.running = false;
  }

  /** The frames played each time the camera starts. */
  script(frames: readonly Frame[]): void {
    this.scripted = frames;
  }

  /** Plays frames now, as if the camera saw them; a stopped camera sees nothing. */
  play(frames: readonly Frame[]): void {
    this.playLater(frames);
  }

  /** The next starts fail with this reason. */
  fail(reason: CameraFailure): void {
    this.failure = reason;
  }

  private playLater(frames: readonly Frame[]): void {
    this.clock.setTimer(0, () => {
      for (const frame of frames) {
        if (this.running) this.listener?.frame(frame);
      }
    });
  }
}
