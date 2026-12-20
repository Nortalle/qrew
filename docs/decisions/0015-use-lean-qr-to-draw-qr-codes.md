---
status: accepted
date: 2026-12-20
---

# Use lean-qr to draw QR codes

## Context and problem statement

Every QR handshake shows a code on a screen: the offer, as a URL that the
phone's camera app can open, and the answer (goal [G1](../platform/00-framing/README.md#goals)).
The QR code image is a UI component of `packages/ui-kit`
([platform design](../platform/04-design/README.md#components)). An offer code is a URL of 168 to 201
characters that carries 95 to 121 bytes of connection data, at most QR version
10 ([spike](../platform/00-framing/spike.md), R-02).

## Decision drivers

- Draws a code at a chosen error correction level and a large quiet zone,
  sharp at any size (SVG or canvas), so that it reads from a screen (R-02).
- Small, with no dependency, and no network access: the connection data never
  leave the device (K2, G5).
- Maintained; worked in the spike.

## Considered options

- lean-qr
- qrcode (node-qrcode)
- qrcode-generator
- qrcode.react
- zxing-wasm's writer build (the library of ADR-0014)
- An online QR code service, such as QuickChart
- A QR encoder written in house

## Decision outcome

Chosen option: "lean-qr", because it met every need in the spike (2.7.4), is
under 4 kB compressed with no dependency, draws to SVG or canvas, chooses the
smallest encoding automatically, lets us set the minimum error correction level
(`minCorrectionLevel`) and the quiet zone (padding), and was last released on 2026-09-07.

### Consequences

- Good, because the QR code component stays small and needs no network.
- Good, because SVG output scales with zoom and high-density screens.
- Bad, because a single maintainer publishes it; the encoder is replaceable
  behind the QR code component if it stops being maintained.

### Confirmation

- A unit test of the QR code component encodes a recorded offer and decodes
  the image with the scanner of ADR-0014.
- The dependency is pinned in the lockfile and updated by Dependabot
  (ADR-0008).

## Pros and cons of the options

### lean-qr

- Good, because it is small, MIT, dependency-free, and proven in the spike.
- Bad, because it has one maintainer.

### qrcode

- Good, because it is the most widely used encoder.
- Bad, because it pulls dependencies for its command line and Node.js
  targets (`pngjs`, `yargs`, `dijkstrajs`); last release 1.5.4.

### qrcode-generator

- Good, because it is small and dependency-free (2.0.4, 2025-08-07).
- Bad, because it offers no SVG renderer of its own and fewer encoding
  choices than lean-qr; no gain over lean-qr, already proven in the spike.

### qrcode.react

- Good, because it is a ready React component.
- Bad, because its last release, 4.2.0, dates from 2024-12-11, and it would
  put a third party's component inside the UI kit instead of our own.

### zxing-wasm's writer build

- Good, because it would share one library with the reader.
- Bad, because it adds another WebAssembly file to load before a code can be
  shown, where lean-qr needs 4 kB of JavaScript.

### An online QR code service

- Good, because nothing is installed.
- Bad, because every code would be a request to a third party (K2 fails), no
  code would show without Internet (G5, K6), and the connection data, which
  hold the device's local addresses and connection credentials, would leave
  the device.

### In-house encoder

- Good, because it would have no external dependency.
- Bad, because Reed-Solomon coding and masking are easy to get subtly wrong,
  for no gain over lean-qr.

## More information

- lean-qr 2.7.4 README (size, SVG and canvas output, correction level and
  padding options), published 2026-09-07; qrcode 1.5.4, qrcode-generator
  2.0.4, qrcode.react 4.2.0; npm registry, checked 2026-12-20.
- QuickChart QR code API, <https://quickchart.io/qr>, checked 2026-12-20.
