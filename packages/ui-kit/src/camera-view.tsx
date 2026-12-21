import { useEffect, useRef } from 'react';

export interface CameraViewProps {
  /** The camera's live image, a MediaStream in the browser; anything else draws an empty view. */
  readonly source: unknown;
}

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
 * to aim. Hidden from assistive technologies; the scan guidance speaks instead.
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
      className="relative aspect-[328/300] w-full overflow-hidden border border-line bg-surface"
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
      {/* The corners of the area to aim at. */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-[12%] size-[76%]"
      >
        <path
          d="M0 20V0h20M80 0h20v20M100 80v20H80M20 100H0V80"
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
          className="drop-shadow-[0_0_1px_#000]"
        />
      </svg>
    </div>
  );
}
