#!/bin/sh
# render.sh [l|h] [Scene ...]
#   MODULE=topology (default) or MODULE=recap selects the scene file.
#   Renders the videos in the pinned Manim image, with the font
#   versioned in fonts/, then encodes them for the web (H.264, yuv420p, no
#   sound, faststart) and extracts a poster per video.
#   l = 480p (drafts), h = 1080p (final). 30 frames per second.
#   Adapted from the ProgIM1 course video tooling.
set -eu
cd "$(dirname "$0")"
IMAGE=manimcommunity/manim@sha256:af29da8765a26ab1f9f1d61d401e95d50520753634ed8e343fd5c05283a459e7
Q=${1:-l}
[ $# -gt 0 ] && shift
MODULE=${MODULE:-topology}
case $MODULE in
  topology) DEFAULT="Mesh Leader OrderedLog Crdt" ;;
  recap) DEFAULT="Framing Decisions Spike Next" ;;
  *) echo "Unknown module: $MODULE (topology or recap)"; exit 1 ;;
esac
SCENES=${*:-$DEFAULT}
case $Q in
  l) RES=854,480; H=480 ;;
  h) RES=1920,1080; H=1080 ;;
  *) echo "Unknown quality: $Q (l or h)"; exit 1 ;;
esac
for tool in docker ffmpeg; do
  command -v $tool >/dev/null || { echo "$tool is required."; exit 1; }
done
mkdir -p "out-$H"
for sc in $SCENES; do
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/manim \
    -v "$PWD/fonts":/usr/share/fonts/truetype/atkinson:ro "$IMAGE" \
    manim -r $RES --fps 30 --disable_caching -o "$sc" "$MODULE.py" "$sc" \
    > "log-$sc.txt" 2>&1 \
    || { echo "Render failed: $sc (see log-$sc.txt)"; exit 1; }
  if grep -q "not in" "log-$sc.txt"; then
    echo "Font replaced in $sc (see log-$sc.txt)"; exit 1
  fi
  name=$(echo "$sc" | sed 's/\([a-z]\)\([A-Z]\)/\1-\2/g' | tr 'A-Z' 'a-z')
  ffmpeg -v error -y -i "media/videos/$MODULE/${H}p30/$sc.mp4" \
    -c:v libx264 -preset veryslow -tune animation -crf 26 -g 300 \
    -pix_fmt yuv420p -an -movflags +faststart "out-$H/$MODULE-$name.mp4"
  ffmpeg -v error -y -ss 1.5 -i "out-$H/$MODULE-$name.mp4" -frames:v 1 -q:v 3 "out-$H/$MODULE-$name.jpg"
  echo "$sc rendered: out-$H/$MODULE-$name.mp4"
done
