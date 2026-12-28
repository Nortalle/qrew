import type { Camera, CameraFailure, CameraListener, Frame, PreviewHandle } from '@qrew/core';

/** The camera that faces away from the person, which reads the other device's screen. */
const CONSTRAINTS: MediaStreamConstraints = { audio: false, video: { facingMode: 'environment' } };
/** How often a frame is taken to the reader while none is being read. */
const SCAN_INTERVAL = 150;

interface Running {
  readonly stream: MediaStream;
  readonly video: HTMLVideoElement;
  readonly timer: number;
}

/**
 * Camera port over getUserMedia and zxing-wasm (ADR-0014). The reader decodes
 * on the thread that calls it, so it runs in a Web Worker: one frame at a time
 * goes to it, and frames that come while it reads are skipped.
 */
export class CameraScanner implements Camera {
  private listener: CameraListener | undefined;
  private running: Running | undefined;
  private worker: Worker | undefined;
  private reading = false;
  private readonly canvas = document.createElement('canvas');

  listen(listener: CameraListener): void {
    this.listener = listener;
  }

  async start(): Promise<PreviewHandle | CameraFailure> {
    this.stop();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    } catch (error) {
      return failure(error);
    }
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    this.running = { stream, video, timer: window.setInterval(() => this.scan(), SCAN_INTERVAL) };
    return { source: stream };
  }

  stop(): void {
    if (this.running === undefined) return;
    window.clearInterval(this.running.timer);
    for (const track of this.running.stream.getTracks()) track.stop();
    this.running.video.srcObject = null;
    this.running = undefined;
  }

  private scan(): void {
    const video = this.running?.video;
    if (this.reading || video === undefined || video.videoWidth === 0) return;
    this.canvas.width = video.videoWidth;
    this.canvas.height = video.videoHeight;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (context === null) return;
    context.drawImage(video, 0, 0);
    const image = context.getImageData(0, 0, this.canvas.width, this.canvas.height);
    this.reading = true;
    this.reader().postMessage(image, [image.data.buffer]);
  }

  private reader(): Worker {
    if (this.worker !== undefined) return this.worker;
    const worker = new Worker(new URL('camera-scanner.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.addEventListener('message', ({ data }: MessageEvent<Frame>) => {
      this.reading = false;
      // A frame read after stop() belongs to a camera that no longer runs.
      if (this.running !== undefined) this.listener?.frame(data);
    });
    this.worker = worker;
    return worker;
  }
}

/**
 * The user agent tokens of the in-app browsers that DR-11 recognises (design
 * README, DR-11's list, after inapp-spy), each at a word boundary, case
 * ignored: Facebook and Messenger, Instagram, Threads, TikTok and other
 * ByteDance apps, LINE, WeChat, Snapchat, LinkedIn, X, WhatsApp, Reddit.
 */
const IN_APP_BROWSER =
  /\b(?:FBAN\/|FBAV\/|FB_IAB|FB4A|FBIOS|Instagram|Barcelona|musical_ly|Bytedance|Line\/|MicroMessenger\/|Snapchat|LinkedInApp|Twitter|WAiOS\/|WA4A\/|Reddit\/)/iu;

/**
 * Why getUserMedia refused: a known in-app browser blocks it (DR-11, checked
 * only after a failure, so that a match never blocks a camera that works),
 * the person or the browser denied it, or there is no camera.
 */
function failure(error: unknown): CameraFailure {
  if (IN_APP_BROWSER.test(navigator.userAgent)) return 'inAppBrowser';
  const denied = ['NotAllowedError', 'SecurityError'];
  return error instanceof DOMException && denied.includes(error.name) ? 'denied' : 'missing';
}
