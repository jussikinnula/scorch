#!/usr/bin/env bash
# Makes the PNGs of the icon and of the preview picture from their SVG sources:
#
#   client/public/favicon.svg   -> client/public/favicon.png (32x32), apple-touch-icon.png (180x180), and
#                                  icon-192.png and icon-512.png of the web app manifest
#   tools/pictures/preview.svg  -> client/public/preview.png (1200x630)
#
# It needs ImageMagick 7 (magick). Run it again after either SVG has changed, and commit the PNGs:
#
#   bash tools/pictures/make.sh
#
# The SVGs have plain shapes only, so the SVG renderer of ImageMagick itself is enough.
set -euo pipefail
cd "$(dirname "$0")/../.."

public=client/public

# The picture is drawn in its own size
magick tools/pictures/preview.svg -strip -depth 8 "PNG24:$public/preview.png"

# The icon is 16 by 16 pixels. ImageMagick draws a rectangle a pixel too wide and too high, so the icon is
# drawn 16 times as large (a density of 16 times 96), where that does not show, and the middle of each of its
# pixels is taken. From there it is made larger pixel by pixel, so that the pixels stay sharp.
icon=(-density 1536 "$public/favicon.svg" -sample 16x16 -filter point)
magick "${icon[@]}" -resize 32x32 -strip -depth 8 "PNG24:$public/favicon.png"
# 176 is 11 times 16: the two pixels that are left on each side are filled with what is at the edge
magick "${icon[@]}" -resize 176x176 \
  -define distort:viewport=180x180-2-2 -virtual-pixel edge -distort SRT 0 +repage \
  -strip -depth 8 "PNG24:$public/apple-touch-icon.png"

# The icons of the web app manifest: 12 and 32 times 16, so whole pixels without a border
magick "${icon[@]}" -resize 192x192 -strip -depth 8 "PNG24:$public/icon-192.png"
magick "${icon[@]}" -resize 512x512 -strip -depth 8 "PNG24:$public/icon-512.png"

magick identify "$public/preview.png" "$public/favicon.png" "$public/apple-touch-icon.png" \
  "$public/icon-192.png" "$public/icon-512.png"
