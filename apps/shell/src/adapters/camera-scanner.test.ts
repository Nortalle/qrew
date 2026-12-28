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

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

/** Each token of DR-11's list, in the user agent of the app that sends it. */
const IN_APP_BROWSERS = [
  ['FBAN/', `${IPHONE} [FBAN/FBIOS;FBAV/440.0.0.33.112]`],
  ['FBAV/', `${ANDROID} [FBAV/440.0.0.33.112;]`],
  ['FB_IAB', `${ANDROID} [FB_IAB/FB4A;]`],
  ['FB4A', `${ANDROID} [FB4A]`],
  ['FBIOS', `${IPHONE} [FBIOS]`],
  ['Instagram', `${IPHONE} Instagram 320.0.0.0.0 (iPhone15,2; iOS 17_5; en_US)`],
  ['Barcelona', `${IPHONE} Barcelona 330.0.0.0.0`],
  ['musical_ly', `${IPHONE} musical_ly_35.0.0 JsSdk/2.0`],
  ['Bytedance', `${ANDROID} BytedanceWebview/d8a21c6`],
  ['Line/', `${IPHONE} Safari Line/14.10.0`],
  ['MicroMessenger/', `${IPHONE} MicroMessenger/8.0.50(0x18003237) NetType/WIFI`],
  ['Snapchat', `${IPHONE} Snapchat/13.20.0.40 (like Safari/8618.1.15)`],
  ['LinkedInApp', `${IPHONE} [LinkedInApp]/9.30.1000`],
  ['Twitter', `${IPHONE} Twitter for iPhone/10.50`],
  ['WAiOS/', `${IPHONE} WAiOS/24.10.1`],
  ['WA4A/', `${ANDROID} WA4A/2.24.10`],
  ['Reddit/', `${IPHONE} Reddit/Version 2024.20.0/Build 123`],
] as const;

/** Browsers whose own user agent must not read as an in-app browser. */
const ORDINARY_BROWSERS = [
  ['Chrome on a phone', ANDROID],
  [
    'Chrome on a computer',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ],
  ['Firefox on a phone', 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0'],
  [
    'Firefox on a computer',
    'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  ],
  ['Safari on a phone', IPHONE.replace('Mobile/15E148', 'Version/17.5 Mobile/15E148 Safari/604.1')],
  [
    'Safari on a computer',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  ],
  [
    'Samsung Internet',
    'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  ],
  [
    'Edge on a computer',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  ],
  ['a word that ends with a token', `${ANDROID} Pipeline/1.0 Mytwitterless`],
] as const;

describe('DR-11, R-07: CameraScanner, in-app browsers', () => {
  afterEach(() => {
    scanner?.stop();
    vi.restoreAllMocks();
  });

  it.each(IN_APP_BROWSERS)(
    'reports a camera that fails in a user agent with %s as blocked by an in-app browser',
    async (_, userAgent) => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
      pointCameraAt('denied');
      scanner = new CameraScanner();
      expect(await scanner.start()).toBe('inAppBrowser');
    },
  );

  it.each(ORDINARY_BROWSERS)(
    'keeps a refused or missing camera as such in %s',
    async (_, userAgent) => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
      pointCameraAt('denied');
      expect(await new CameraScanner().start()).toBe('denied');
      vi.restoreAllMocks();
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
      pointCameraAt('missing');
      expect(await new CameraScanner().start()).toBe('missing');
    },
  );

  it('never blocks a camera that works in an in-app browser', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(`${IPHONE} Instagram 320.0`);
    const { stopDrawing } = pointCameraAt('noCode');
    scanner = new CameraScanner();
    const preview = await scanner.start();
    stopDrawing();
    expect(typeof preview).toBe('object');
  });
});
