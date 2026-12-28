# Camera video

Chromium's fake camera plays `code.mjpeg` in place of a camera in the
shipped build's tests (K2 while the camera scans, ADR-0014): one 320 × 240
JPEG frame, which Chromium plays in a loop, picturing the QR code of an
answer encoded at version 2: the Chromium answer recorded in
`packages/core/src/protocol/fixtures/playwright-descriptions.ts`, as
`encodeConnectionData(CHROMIUM_ANSWER, 'answer', '')` gives it,
`AgIGBFZVNzAYU1lPZHhwa1hvWGdPR3RJMEZmT2JBMWxt__0Hg85T90sr9Gspj1AZLbG0sc31dPat7wuapXblNbsBAvZpY7oKi07-ruG5UZiymsmr6A`.
lean-qr's `generate` drew the code with a quiet zone of 4 modules, as a
PBM of 49 × 49 modules, and ImageMagick made the frame:

```sh
magick code.pbm -filter point -scale 400% -background white -gravity center \
  -extent 320x240 -colorspace sRGB -type TrueColor -sampling-factor 4:2:0 \
  -quality 95 -strip jpeg:tests/e2e/shipped/fixtures/code.mjpeg
```

The QR handshake takes the answer: the participant's device accepts it and
shows `sc-07-linking`, which K2 waits for; the link never opens, since no
device made that answer (SC-13: an answer at version 1 would be refused).
