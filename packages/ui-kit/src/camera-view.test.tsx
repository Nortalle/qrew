import { afterEach, describe, expect, it } from 'vitest';
import { CameraView, isMirrored } from './camera-view.tsx';
import { cleanUp, render } from './test-render.tsx';

/** A stream from a canvas: a video track that tells no facing mode, as a computer's webcam. */
function canvasStream(): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
  return canvas.captureStream();
}

afterEach(cleanUp);

describe('CameraView', () => {
  it('shows a camera stream, hidden from assistive technologies', () => {
    const stream = canvasStream();
    const into = render(<CameraView source={stream} />);
    expect(into.querySelector('[data-camera-view]')?.getAttribute('aria-hidden')).toBe('true');
    expect(into.querySelector('video')?.srcObject).toBe(stream);
  });

  it('draws an empty view for anything that is no stream', () => {
    const into = render(<CameraView source="fake camera" />);
    expect(into.querySelector('video')).toBeNull();
    expect(into.querySelector('[data-camera-view] svg')).not.toBeNull();
  });

  it('mirrors a camera that does not face away from the person (sc-07-scanning-desktop)', () => {
    expect(isMirrored(canvasStream())).toBe(true);
  });
});
