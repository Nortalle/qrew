import { useEffect, useRef } from 'react';

export interface CameraViewProps {
  /** The camera's live image, a MediaStream in the browser; anything else draws an empty view. */
  readonly source: unknown;
}

/** The four corners of a 180-unit square, 24 units long (mockup sc-07-scanning). */
const CORNERS = 'M0 24V0h24M156 0h24v24M180 156v24h-24M24 180H0v-24';

/**
 * Whether a preview shows the person facing the screen, as a mirror does: a
 * camera that faces the user, or one that does not say (a computer's webcam;
 * mockup sc-07-scanning-desktop). The code is read from the frame as filmed.
 */
export function isMirrored(stream: MediaStream): boolean {
  const facing = stream.getVideoTracks()[0]?.getSettings().facingMode;
  return facing !== 'environment';
}

/**
 * The camera view of the mockups: the live image with corners that show where
 * to aim, 328 × 300 on a phone and 4:3 on a wider window. On a phone it takes
 * at most 40 % of the window's height, so that the screen's action stays in
 * view at 360 × 640. Hidden from assistive technologies; the scan guidance
 * speaks instead.
 */
export function CameraView({ source }: CameraViewProps) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = source instanceof MediaStream ? source : undefined;
  useEffect(() => {
    if (video.current === null) return;
    video.current.srcObject = stream ?? null;
  }, [stream]);
  return (
    <div
      aria-hidden="true"
      data-camera-view
      className="relative aspect-[328/300] w-full overflow-hidden border border-line bg-surface portrait:max-h-[40dvh] landscape:aspect-[4/3]"
    >
      {stream === undefined ? null : (
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          className={`size-full object-cover ${isMirrored(stream) ? '-scale-x-100' : ''}`}
        />
      )}
      {/* The corners of the square to aim at: dark, edged in white so that they show on any image. */}
      <svg
        viewBox="-4 -4 188 188"
        className="absolute top-1/2 left-1/2 aspect-square h-3/5 -translate-1/2 landscape:h-[65%]"
      >
        <path d={CORNERS} fill="none" stroke="#fff" strokeWidth="8" />
        <path d={CORNERS} fill="none" stroke="#1A1A1A" strokeWidth="4" />
      </svg>
    </div>
  );
}
