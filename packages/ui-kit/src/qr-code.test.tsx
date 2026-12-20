import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { QrCode } from './qr-code.tsx';
import { cleanUp, render } from './test-render.tsx';

// The largest offer that the protocol lets through: 118 bytes of connection
// data after a 30-character origin (message protocol, Size against the QR capacity).
const OFFER = `https://qrew.example.org:8443/qrew/#o=${btoa(
  String.fromCharCode(...Array.from({ length: 118 }, (_, at) => (at * 37 + 11) % 256)),
)
  .replaceAll('+', '-')
  .replaceAll('/', '_')
  .replace(/=+$/u, '')}`;

/** The code as the screen shows it, drawn on a canvas at its size on the page. */
async function drawn(svg: SVGSVGElement): Promise<ImageData> {
  const { width, height } = svg.getBoundingClientRect();
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('expected a 2D context');
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

beforeAll(() => {
  // Served by the test server from the hoisted node_modules, never from a CDN (K2).
  const wasm = new URL(
    '../../../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm',
    import.meta.url,
  ).href;
  prepareZXingModule({ overrides: { locateFile: () => wasm } });
});

afterEach(cleanUp);

describe('QrCode', () => {
  it('ADR-0015: draws an offer that the reader of ADR-0014 reads back', async () => {
    const into = render(<QrCode text={OFFER} label="QR code to join the session" />);
    const svg = into.querySelector('svg');
    if (svg === null) throw new Error('expected the code as an SVG image');
    const [result] = await readBarcodes(await drawn(svg), { formats: ['QRCode'] });
    expect(result?.text).toBe(OFFER);
  });

  it('is an image named by its label, 232 px with its quiet zone (mockups, sc-06-offer-shown)', () => {
    const into = render(<QrCode text={OFFER} label="QR code to join the session" />);
    const svg = into.querySelector('svg');
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('QR code to join the session');
    expect(svg?.getBoundingClientRect().width).toBe(232);
  });
});
