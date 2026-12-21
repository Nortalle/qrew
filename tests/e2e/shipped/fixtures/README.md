# Camera video

Chromium's fake camera plays `code.mjpeg` in place of a camera in the
shipped build's tests (K2 while the camera scans, ADR-0014): one 320 × 240
frame, the adapter fixture `apps/shell/src/adapters/fixtures/sharp-code.png`
(a QR code of `AQECb2ZmZXIx`), which Chromium plays in a loop. Made with
FFmpeg:

```sh
ffmpeg -i apps/shell/src/adapters/fixtures/sharp-code.png -frames:v 1 -q:v 2 \
  -pix_fmt yuvj420p -f mjpeg -fflags +bitexact -flags +bitexact \
  tests/e2e/shipped/fixtures/code.mjpeg
```

The code is no answer that a QR handshake takes: the camera view reads it,
announces it and goes on scanning.
