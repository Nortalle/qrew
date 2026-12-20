# Recorded camera frames

The camera scanner's adapter test plays these frames through a canvas stream
in place of the camera (strategy, Browser adapters; ADR-0014). Each is
320 × 240 px: a grey scene with two darker shapes and, in two of them, a QR
code of the text `AQECb2ZmZXIx` (`SCENE_CODE` in the Camera contract), drawn
with lean-qr at level M at least with a 4-module quiet zone, 140 px wide at
(90, 50), on Chromium's canvas.

| Frame              | The code                 | What zxing-wasm 3.1.9 reports        |
| ------------------ | ------------------------ | ------------------------------------ |
| `sharp-code.png`   | Drawn as is              | Read, with its text                  |
| `blurred-code.png` | Drawn with `blur(2.6px)` | Located, not read (a checksum error) |
| `no-code.png`      | None                     | Nothing                              |

Drawn with Chromium's canvas `filter`, the same code is still read at
`blur(2.2px)`, located but not read from `blur(2.4px)` to `blur(2.9px)`, and
not located at all from `blur(3px)`: a blurred code comes back "in view" only
within a narrow band (ADR-0014, DR-05). The manual test M-05 measures it on
real phones.
