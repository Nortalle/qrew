import type { Frame } from '@qrew/core';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

// The reader's .wasm file comes from Qrew's own origin, never from a CDN (K2, ADR-0014).
prepareZXingModule({
  overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) },
});

/** Reads one camera frame: a code read, a code located but not read (returnErrors), or none. */
async function read(image: ImageData): Promise<Frame> {
  const results = await readBarcodes(image, {
    formats: ['QRCode'],
    returnErrors: true,
    maxNumberOfSymbols: 1,
  });
  const found = results.find(({ isValid }) => isValid);
  if (found !== undefined) return { kind: 'codeRead', text: found.text };
  return { kind: results.length > 0 ? 'codeInViewNotRead' : 'noCode' };
}

self.addEventListener('message', ({ data }: MessageEvent<ImageData>) => {
  // A worker's postMessage goes to the page that created it and takes no target origin.
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  void read(data).then((frame) => self.postMessage(frame));
});
