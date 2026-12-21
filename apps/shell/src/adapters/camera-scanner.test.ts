import { cameraContract, type Scene } from '@qrew/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraScanner } from './camera-scanner.ts';
import blurredCode from './fixtures/blurred-code.png';
import noCode from './fixtures/no-code.png';
import sharpCode from './fixtures/sharp-code.png';

const FRAMES = { sharpCode, blurredCode, noCode } as const;
const FAILURES = { denied: 'NotAllowedError', missing: 'NotFoundError' } as const;

/** Replaces getUserMedia with a canvas stream that keeps drawing a recorded frame, or a refusal. */
function pointCameraAt(scene: Scene) {
  let drawing: number | undefined;
  const getUserMedia = vi.spyOn(navigator.mediaDevices, 'getUserMedia');
  getUserMedia.mockImplementation(async () => {
    if (scene === 'denied' || scene === 'missing') {
      throw new DOMException('The camera cannot start', FAILURES[scene]);
    }
    const image = new Image();
    image.src = FRAMES[scene];
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    const draw = () => context?.drawImage(image, 0, 0);
    draw();
    drawing = window.setInterval(draw, 50);
    return canvas.captureStream(20);
  });
  return { getUserMedia, stopDrawing: () => window.clearInterval(drawing) };
}

let scanner: CameraScanner | undefined;

describe('SC-36, DR-12, ADR-0014: reads, locates or sees no code on recorded frames', () => {
  cameraContract('CameraScanner', (scene) => {
    const { stopDrawing } = pointCameraAt(scene);
    scanner = new CameraScanner();
    const camera = scanner;
    return {
      camera,
      settle: (until) => until,
      pause: () =>
        new Promise((resolve) => {
          setTimeout(resolve, 600);
        }),
      dispose: () => {
        camera.stop();
        stopDrawing();
        vi.restoreAllMocks();
      },
    };
  });
});

describe('CameraScanner', () => {
  afterEach(() => {
    scanner?.stop();
    vi.restoreAllMocks();
  });

  it('asks for the camera that faces away from the person, without sound', async () => {
    const { getUserMedia, stopDrawing } = pointCameraAt('noCode');
    scanner = new CameraScanner();
    await scanner.start();
    stopDrawing();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: 'environment' },
    });
  });

  it('gives the camera stream as its preview, and stops its tracks when stopped', async () => {
    const { stopDrawing } = pointCameraAt('noCode');
    scanner = new CameraScanner();
    const preview = await scanner.start();
    stopDrawing();
    if (typeof preview === 'string' || !(preview.source instanceof MediaStream)) {
      throw new Error('expected the camera stream as the preview');
    }
    scanner.stop();
    expect(preview.source.getTracks().map(({ readyState }) => readyState)).toEqual(['ended']);
  });
});
