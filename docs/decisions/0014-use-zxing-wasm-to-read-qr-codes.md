---
status: accepted
date: 2026-12-20
---

# Use zxing-wasm to read QR codes

## Context and problem statement

Every QR handshake reads a code with the device's camera (goal
[G1](../platform/00-framing/README.md#goals)). The scan guidance needs, for each camera frame, to
know whether a code is in view before it can be read, so that a blind person
can aim ([D-13](../platform/00-framing/scope.md#decisions-taken-during-framing), SC-36, design
rules DR-05 and DR-12 in the [platform design](../platform/04-design/README.md#design-rules)). The scanner
must work offline from Qrew's own files ([G5](../platform/00-framing/README.md#goals), K2, K6) on
every browser of [C5](../platform/00-framing/README.md#constraints). `CLAUDE.md` proposes
qr-scanner; the spike used qr-scanner 1.4.2 ([spike](../platform/00-framing/spike.md)). Risk
[R-08](../platform/00-framing/risks.md) asks for this decision before Step 6.

## Decision drivers

- Reports, for each frame, a code in view before it is decoded (DR-05).
- Robust reading of codes shown on a screen, at a distance and at an angle.
- Works on every browser of C5, including those without a native barcode
  detector.
- All its files, WebAssembly included, ship with Qrew: no request to a CDN
  (K2, K6).
- Maintained, by more than one release a year.
- Keeps the main thread free while it decodes, so the screens stay responsive.
- Size, cached once by the offline cache.

## Considered options

- zxing-wasm, used directly (its reader build)
- qr-scanner (the status quo of `CLAUDE.md` and the spike)
- barcode-detector, the BarcodeDetector polyfill built on zxing-wasm
- @zxing/browser, the JavaScript port of ZXing for browsers
- html5-qrcode
- The native `BarcodeDetector` only
- jsQR

## Decision outcome

Chosen option: "zxing-wasm, used directly", because, of the two candidates
that tell a code in view from no code (zxing-wasm and @zxing/browser), it is
the one whose engine is actively released and runs the same C++ reader
(ZXing-C++) on every browser. Its `returnErrors` option returns "the barcodes
with errors as well", each result carrying `isValid`, `error` and a
`position` (zxing-wasm 3.1.9, published 2026-12-11). @zxing/browser tells a
code found but not read (`ChecksumException`, `FormatException`) from no code
(`NotFoundException`), without a position, but it is a JavaScript port whose
browser layer is at 0.2.1 (2026-07-06) on @zxing/library 0.23.0
(2026-04-29). zxing-wasm's `.wasm` file can be served from Qrew's origin with
`prepareZXingModule` and a `locateFile` override.

### Consequences

- Good, because the scan guidance can say "Code in view, hold still" when a
  code is located but not yet readable, and the position stays available if
  the guidance needs it later.
- Good, because the same engine runs everywhere, so a read failure seen on one
  browser is reproducible on another.
- Bad, because the reader's `.wasm` file weighs 959 kB (416 kB gzipped);
  the offline cache stores it once, and it is loaded only when the camera
  starts.
- Bad, because zxing-wasm decodes on the thread that calls it: the camera
  scanner adapter runs it in a Web Worker, which it writes itself.
- Bad, because one person publishes zxing-wasm; ZXing-C++, the engine, has
  its own maintainers, and the reader stays replaceable behind the Camera
  port.
- Bad, because zxing-wasm fetches its `.wasm` file from jsDelivr by default:
  the camera scanner adapter must override `locateFile`, or K2 fails.
- Bad, because "barcodes with errors" is documented with checksum errors as
  the example: how often a blurred or distant QR code comes back located but
  not decoded is not known. The Step 6 tests measure it; if it is rare, the
  guidance falls back as DR-05 states.
- Neutral: this replaces the qr-scanner choice that `CLAUDE.md` proposes;
  `CLAUDE.md` is updated with the maintainer's go once this ADR is accepted.

### Confirmation

- The end-to-end test of K2 fails if any request leaves Qrew's origin while
  the camera scans.
- The camera scanner adapter has an integration test that reads recorded
  frames: a sharp code (read), a blurred code (located), no code.
- The Step 6 manual tests record, per phone, the share of frames reported as
  "in view" before the code is read.

## Pros and cons of the options

### zxing-wasm, used directly

- Good, because `returnErrors` and `position` serve DR-05; MIT; actively
  released.
- Bad, because of its size and its default CDN path.

### qr-scanner

- Good, because it worked in every spike attempt, runs in a Web Worker, and
  uses the native detector where present (about 16 kB gzipped).
- Bad, because its last release, 1.4.2, dates from 2022-11-23, and it reports
  a failure for each frame without telling "no code" from "a code not read"
  (R-08).

### @zxing/browser

- Good, because it tells "no code" from "a code found but not read" on each
  frame, in pure JavaScript with no WebAssembly file to serve.
- Bad, because it gives no position for an unread code, runs on the main
  thread, and its releases are infrequent (0.2.1 on 2026-07-06, library
  0.23.0 on 2026-04-29).

### html5-qrcode

- Good, because it bundles a camera user interface and was released on
  2026-12-06 (2.3.9).
- Bad, because its own camera interface would duplicate the mockups' camera
  view, and it reports only decoded codes to the page.

### barcode-detector polyfill

- Good, because it offers the standard `BarcodeDetector` API on every
  browser, on the same zxing-wasm engine (3.2.6, 2026-12-11).
- Bad, because that API returns only decoded codes: the located-but-not-read
  case that zxing-wasm offers is hidden.

### Native `BarcodeDetector` only

- Good, because it costs no download.
- Bad, because Firefox lacks it and Safari disables it by default (R-08), and
  it returns only decoded codes.

### jsQR

- Good, because it is small and pure JavaScript (Apache-2.0, 1.4.0).
- Bad, because it returns only decoded codes; like zxing-wasm, it needs a
  worker to keep the main thread free.

## More information

- zxing-wasm 3.1.9, `dist/es/bindings/readerOptions.d.ts` (`returnErrors`)
  and `readResult.d.ts` (`isValid`, `error`, `position`), README section
  on serving the `.wasm` file; npm registry, checked 2026-12-20.
- qr-scanner 1.4.2 README and npm publish date; barcode-detector 3.2.6 README;
  @zxing/browser 0.2.1 and @zxing/library 0.23.0; html5-qrcode 2.3.9;
  jsQR 1.4.0; npm registry, checked 2026-12-20.
