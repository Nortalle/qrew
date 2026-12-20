/** What the camera saw in one frame (DR-05, ADR-0014). */
export type FrameKind = 'noCode' | 'codeInViewNotRead' | 'codeRead';

export interface Frame {
  readonly kind: FrameKind;
  /** The code's text, when it was read. */
  readonly text?: string;
}

/** Why the camera did not start (SC-14). */
export type CameraFailure = 'denied' | 'missing' | 'inAppBrowser';

/** The camera's live image, for the camera view to show: opaque to the core. */
export interface PreviewHandle {
  readonly source: unknown;
}

export interface CameraListener {
  frame(frame: Frame): void;
}

/** Port: the camera and the QR code reader (getUserMedia and zxing-wasm in the browser). */
export interface Camera {
  listen(listener: CameraListener): void;
  /** Resolves once the camera runs, or with why it cannot. */
  start(): Promise<PreviewHandle | CameraFailure>;
  stop(): void;
}
